/**
 * murakebe telemetry Worker.
 *
 * Deliberately small and dependency-free. It counts a daily active install,
 * buckets it by country, and (when the user chose one) remembers the display
 * name entered at first launch. It never stores or logs an IP address: the
 * country is read from Cloudflare's edge (`request.cf.country`) and the
 * request body never leaves the request scope.
 *
 * Routes
 *   POST /v1/ping       one ping per install per UTC day (optional username)
 *   GET  /v1/health     liveness
 *   GET  /v1/stats      aggregates as JSON (admin cookie or Bearer STATS_TOKEN header)
 *   GET  /admin         owner-only dashboard (password login, HttpOnly cookie)
 *   POST /admin/login   password sign-in, sets the session cookie
 *   POST /admin/logout  clears the session cookie
 *   GET  /stats         legacy path, redirects to /admin
 *
 * Tokens are never accepted in a query string. The HTML panel is protected by
 * ADMIN_PASSWORD and signed with SESSION_SECRET; STATS_TOKEN (header only) is
 * an optional machine access token for GET /v1/stats.
 */

const RETENTION_DAYS = 90;
const MAX_BODY_BYTES = 512;
const PLATFORMS = new Set(['android', 'linux', 'windows', 'macos', 'ios', 'web']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEMVER = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:[-+][0-9a-z.-]{1,20})?$/i;
const LOCALE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i;
const USERNAME_MAX_CODE_POINTS = 32;

const ADMIN_SESSION_COOKIE = 'murakebe_admin';
const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_MIN_PASSWORD = 12;
const ADMIN_MIN_SECRET = 16;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
  'access-control-max-age': '86400',
};

const ADMIN_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...CORS,
    },
  });
}

function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...ADMIN_HEADERS,
      ...extraHeaders,
    },
  });
}

function redirect(location, status = 303, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: { location, 'cache-control': 'no-store', ...extraHeaders },
  });
}

function utcDay(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

const encoder = new TextEncoder();

async function digest(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256Bytes(value) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(hash);
}

function constantTimeEqualBytes(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left[index] ^ right[index];
  }
  return diff === 0;
}

/** Hash both sides first so length itself never leaks, then compare in constant time. */
async function sameSecret(supplied, expected) {
  if (typeof expected !== 'string' || expected.length === 0) return false;
  const [left, right] = await Promise.all([sha256Bytes(String(supplied)), sha256Bytes(expected)]);
  return constantTimeEqualBytes(left, right);
}

function readCookie(request, name) {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

function adminConfigError(env) {
  if (typeof env.ADMIN_PASSWORD !== 'string' || env.ADMIN_PASSWORD.length < ADMIN_MIN_PASSWORD) {
    return `ADMIN_PASSWORD must be set to at least ${ADMIN_MIN_PASSWORD} characters.`;
  }
  if (typeof env.SESSION_SECRET !== 'string' || env.SESSION_SECRET.length < ADMIN_MIN_SECRET) {
    return `SESSION_SECRET must be set to at least ${ADMIN_MIN_SECRET} characters.`;
  }
  return null;
}

async function issueSession(env, nowSeconds = Math.floor(Date.now() / 1000)) {
  const expires = nowSeconds + ADMIN_SESSION_TTL_SECONDS;
  const signature = await digest(env.SESSION_SECRET, `admin:${expires}`);
  return { expires, token: `${expires}.${signature}` };
}

async function hasAdminSession(request, env) {
  if (typeof env.SESSION_SECRET !== 'string' || env.SESSION_SECRET.length < ADMIN_MIN_SECRET) {
    return false;
  }
  const raw = readCookie(request, ADMIN_SESSION_COOKIE);
  if (!raw) return false;
  const dot = raw.indexOf('.');
  if (dot <= 0) return false;
  const expiresPart = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  if (!/^\d{9,12}$/.test(expiresPart)) return false;
  const expires = Number(expiresPart);
  const now = Math.floor(Date.now() / 1000);
  if (expires <= now || expires > now + ADMIN_SESSION_TTL_SECONDS + 60) return false;
  const expected = await digest(env.SESSION_SECRET, `admin:${expiresPart}`);
  return sameSecret(signature, expected);
}

function sessionCookie(url, token, maxAge) {
  const parts = [
    `${ADMIN_SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAge}`,
  ];
  if (url.protocol === 'https:') parts.push('Secure');
  return parts.join('; ');
}

async function authorizedForStats(request, env) {
  const header = request.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (bearer && (await sameSecret(bearer, env.STATS_TOKEN))) return true;
  return hasAdminSession(request, env);
}

/**
 * Empty/absent names are stored as NULL. Anything non-string, too long or
 * containing control characters is rejected so the panel shows clean text.
 */
function parseUsername(value) {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  let cleaned = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return { ok: false };
    cleaned += char;
  }
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return { ok: true, value: null };
  if (Array.from(cleaned).length > USERNAME_MAX_CODE_POINTS) return { ok: false };
  return { ok: true, value: cleaned };
}

async function ping(request, env) {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const raw = await request.text();
  if (raw.length === 0 || raw.length > MAX_BODY_BYTES) return json({ error: 'bad_body' }, 400);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  if (body === null || typeof body !== 'object') return json({ error: 'bad_body' }, 400);

  const install = String(body.install ?? '');
  const platform = String(body.platform ?? '');
  const version = String(body.version ?? '');
  const locale = String(body.locale ?? '');
  const username = parseUsername(body.username);

  if (!UUID.test(install)) return json({ error: 'bad_install' }, 400);
  if (!PLATFORMS.has(platform)) return json({ error: 'bad_platform' }, 400);
  if (!SEMVER.test(version)) return json({ error: 'bad_version' }, 400);
  if (!LOCALE.test(locale)) return json({ error: 'bad_locale' }, 400);
  if (!username.ok) return json({ error: 'bad_username' }, 400);

  // Country comes from the edge. The IP address is never read, stored or logged.
  const incoming = request.cf?.country;
  const country = typeof incoming === 'string' && /^[A-Z]{2}$/.test(incoming) ? incoming : 'XX';
  const installHash = await digest(env.PING_SECRET, install);
  const day = utcDay();

  // A user can enter a name after the day's first ping (or upgrade mid-day);
  // keep the first row for the day and fill in the name once it is known.
  await env.DB.prepare(
    `INSERT INTO pings (install_hash, day, country, platform, version, locale, username)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(install_hash, day) DO UPDATE SET
       username = COALESCE(username, excluded.username)`,
  )
    .bind(installHash, day, country, platform, version, locale, username.value)
    .run();

  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store', ...CORS } });
}

async function aggregate(env) {
  const statements = [
    env.DB.prepare('SELECT COUNT(DISTINCT install_hash) AS n FROM pings'),
    env.DB.prepare('SELECT COUNT(DISTINCT install_hash) AS n FROM pings WHERE day = ?').bind(
      utcDay(),
    ),
    env.DB.prepare(
      "SELECT COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-6 days')",
    ),
    env.DB.prepare(
      "SELECT COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days')",
    ),
    env.DB.prepare('SELECT COUNT(*) AS n FROM pings'),
    env.DB.prepare(
      "SELECT country, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') GROUP BY country ORDER BY n DESC LIMIT 40",
    ),
    env.DB.prepare(
      "SELECT platform, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') GROUP BY platform ORDER BY n DESC",
    ),
    env.DB.prepare(
      "SELECT version, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') GROUP BY version ORDER BY n DESC LIMIT 20",
    ),
    env.DB.prepare(
      "SELECT locale, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') GROUP BY locale ORDER BY n DESC LIMIT 20",
    ),
    env.DB.prepare(
      "SELECT day, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') GROUP BY day ORDER BY day",
    ),
    env.DB.prepare(
      "SELECT COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') AND username IS NOT NULL AND username != ''",
    ),
    env.DB.prepare(
      "SELECT username, COUNT(DISTINCT install_hash) AS n FROM pings WHERE day >= date('now','-29 days') AND username IS NOT NULL AND username != '' GROUP BY username ORDER BY n DESC, username COLLATE NOCASE LIMIT 100",
    ),
  ];

  const results = await env.DB.batch(statements);
  const value = (index) => results[index]?.results?.[0]?.n ?? 0;

  return {
    generatedAt: new Date().toISOString(),
    retentionDays: RETENTION_DAYS,
    totals: {
      installs: value(0),
      today: value(1),
      week: value(2),
      month: value(3),
      pings: value(4),
      named: value(10),
    },
    daily: results[9]?.results ?? [],
    countries: results[5]?.results ?? [],
    platforms: results[6]?.results ?? [],
    versions: results[7]?.results ?? [],
    locales: results[8]?.results ?? [],
    usernames: results[11]?.results ?? [],
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function table(title, rows, key) {
  if (rows.length === 0)
    return `<section><h2>${escapeHtml(title)}</h2><p class="empty">no data yet</p></section>`;
  const body = rows
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row[key] ?? '—')}</td><td class="n">${Number(row.n).toLocaleString('en-US')}</td></tr>`,
    )
    .join('');
  return `<section><h2>${escapeHtml(title)}</h2><table><tbody>${body}</tbody></table></section>`;
}

const ADMIN_CSS = `
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;background:#090E17;color:#EFEBDB;font:14px/1.6 ui-sans-serif,system-ui,sans-serif}
  .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
  .frame{position:relative;background:rgba(197,168,98,.35);padding:1px;clip-path:polygon(14px 0,calc(100% - 14px) 0,100% 14px,100% calc(100% - 14px),calc(100% - 14px) 100%,14px 100%,0 calc(100% - 14px),0 14px)}
  .frame-inner{position:relative;background:#0F192B;padding:26px;clip-path:polygon(13.41px 0,calc(100% - 13.41px) 0,100% 13.41px,100% calc(100% - 13.41px),calc(100% - 13.41px) 100%,13.41px 100%,0 calc(100% - 13.41px),0 13.41px)}
  .card{position:relative;background:#15294A;padding:14px 16px;clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 10px,100% calc(100% - 10px),calc(100% - 10px) 100%,10px 100%,0 calc(100% - 10px),0 10px)}
  h1{font:600 26px/1.15 ui-sans-serif,system-ui,sans-serif;letter-spacing:-.02em;margin:0 0 8px}
  .sub{color:#8B9BB4;margin:0}
  .error{color:#F2B8A0;background:rgba(200,90,50,.18);padding:8px 12px;margin:14px 0 0}
  a{color:#2DD4BF}
  label{display:block;font:600 11px/1.4 ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8B9BB4;margin:18px 0 6px}
  input{display:block;width:100%;height:44px;padding:0 12px;border:0;background:#101E36;color:#EFEBDB;font:15px/1.2 ui-sans-serif,system-ui,sans-serif;clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)}
  input:focus{outline:none;background:#15294A;box-shadow:inset 0 0 0 1px #2DD4BF}
  button{height:44px;margin-top:14px;padding:0 18px;border:0;background:#14B8A6;color:#090E17;font:600 13px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)}
  button:hover{background:#2DD4BF}
  button:focus-visible{outline:none;background:#2DD4BF}
  .note{color:#8B9BB4;font-size:11.5px;line-height:1.6;margin:14px 0 0}
  .shell{max-width:960px;margin:0 auto;padding:32px 20px 64px}
  .top{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:24px}
  .overline{font:600 11px/1.4 ui-monospace,monospace;letter-spacing:.18em;text-transform:uppercase;color:#C5A862;margin:0 0 6px}
  .logout{margin:0}
  .logout button{background:transparent;color:#8B9BB4;height:40px;margin:0;padding:0 14px;box-shadow:inset 0 0 0 1px rgba(197,168,98,.35);background:rgba(197,168,98,.08)}
  .logout button:hover{background:rgba(197,168,98,.18);color:#EFEBDB}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
  .card span{display:block;color:#8B9BB4;font:600 10px/1.4 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.12em}
  .card strong{display:block;margin-top:6px;font-size:24px;font-weight:600;color:#C5A862;font-variant-numeric:tabular-nums}
  section{margin-top:26px}
  h2{font:600 11px/1.4 ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8B9BB4;margin:0 0 8px}
  table{width:100%;border-collapse:collapse}
  td{padding:7px 0;border-bottom:1px solid rgba(139,155,180,.16);overflow-wrap:anywhere;vertical-align:top}
  td.n{text-align:right;font-variant-numeric:tabular-nums;color:#C5A862;white-space:nowrap;padding-left:16px}
  .empty{color:#8B9BB4;margin:0}
  .bar{display:grid;grid-template-columns:44px 1fr 40px;gap:10px;align-items:center;margin:5px 0}
  .bar .d{color:#8B9BB4;font:11.5px/1.4 ui-monospace,monospace;font-variant-numeric:tabular-nums}
  .bar .track{height:6px;background:#101E36;clip-path:polygon(3px 0,calc(100% - 3px) 0,100% 3px,100% calc(100% - 3px),calc(100% - 3px) 100%,3px 100%,0 calc(100% - 3px),0 3px);overflow:hidden}
  .bar .track i{display:block;height:100%;background:linear-gradient(90deg,#14B8A6,#C5A862)}
  .bar b{text-align:right;font-weight:500;color:#EFEBDB;font-variant-numeric:tabular-nums}
  footer{margin-top:34px;color:#8B9BB4;font-size:12px}
  .center{min-height:100svh;display:grid;place-items:center;padding:24px}
  .center .frame{width:min(430px,100%)}
  form{margin:0}
`;

function loginPage(error) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>murakebe · owner sign in</title>
<style>${ADMIN_CSS}</style></head>
<body><main class="center"><div class="frame"><div class="frame-inner">
  <p class="overline">murakebe · counter</p>
  <h1>Owner sign in</h1>
  <p class="sub">This panel is private. Sign in to see installs, countries, usernames, platforms and versions.</p>
  ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
  <form method="post" action="/admin/login">
    <label for="admin-password">Password</label>
    <input id="admin-password" name="password" type="password" autocomplete="current-password" required autofocus>
    <button type="submit">Sign in</button>
  </form>
  <p class="note">The session lives in an HttpOnly, SameSite=Strict cookie for 12 hours. No access token is ever placed in the URL.</p>
</div></div></main></body></html>`;
}

function configPage(message) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>murakebe · admin not configured</title>
<style>${ADMIN_CSS}</style></head>
<body><main class="center"><div class="frame"><div class="frame-inner">
  <p class="overline">murakebe · counter</p>
  <h1>Admin is not configured</h1>
  <p class="sub">${escapeHtml(message)}</p>
  <p class="note">Set the secrets from the project root, then reload this page:</p>
  <p class="mono note">wrangler secret put ADMIN_PASSWORD<br>wrangler secret put SESSION_SECRET</p>
  <p class="note">Use a long random password (12+ characters) and a long random signing secret (16+ characters).</p>
</div></div></main></body></html>`;
}

function dashboard(stats) {
  const cards = [
    ['active installs · today', stats.totals.today],
    ['active installs · 7 days', stats.totals.week],
    ['active installs · 30 days', stats.totals.month],
    ['install ids · retained window', stats.totals.installs],
    ['named installs · 30 days', stats.totals.named],
    ['daily reports · retained window', stats.totals.pings],
  ]
    .map(
      ([label, value]) =>
        `<div class="card"><span>${escapeHtml(label)}</span><strong>${Number(value).toLocaleString('en-US')}</strong></div>`,
    )
    .join('');

  const bars = (() => {
    const days = stats.daily;
    if (days.length === 0) return '<p class="empty">no data yet</p>';
    const max = Math.max(...days.map((day) => Number(day.n))) || 1;
    return days
      .map(
        (day) =>
          `<div class="bar"><span class="d">${escapeHtml(day.day.slice(5))}</span><span class="track"><i style="width:${Math.round((Number(day.n) / max) * 100)}%"></i></span><b>${Number(day.n)}</b></div>`,
      )
      .join('');
  })();

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>murakebe · counter</title>
<style>${ADMIN_CSS}</style></head>
<body><main class="shell">
  <header class="top">
    <div>
      <p class="overline">murakebe · owner panel</p>
      <h1>Counter</h1>
      <p class="sub">Daily active installs, self-reported by the app. An install id is one app profile: clearing app data or choosing "New install id" creates a new one, so the install count is the retained 90-day window, not all time. Local development and automated test runs never ping the counter. No IP addresses, no search terms, no watch history. Country comes from Cloudflare's edge and is stored as a two-letter code. Usernames appear only when the user entered one and the counter was on.</p>
    </div>
    <form class="logout" method="post" action="/admin/logout"><button type="submit">Sign out</button></form>
  </header>
  <div class="cards">${cards}</div>
  <section><h2>Daily active installs · 30 days</h2>${bars}</section>
  ${table('Countries · 30 days', stats.countries, 'country')}
  ${table('Usernames · 30 days', stats.usernames, 'username')}
  ${table('Platforms · 30 days', stats.platforms, 'platform')}
  ${table('Versions · 30 days', stats.versions, 'version')}
  ${table('Languages · 30 days', stats.locales, 'locale')}
  <footer>Generated ${escapeHtml(stats.generatedAt)} · raw rows kept ${stats.retentionDays} days · counts cover the retained window · <a href="/v1/stats">JSON</a></footer>
</main></body></html>`;
}

async function adminRoute(request, env, url) {
  if (url.pathname === '/stats') return redirect('/admin', 302);

  if (url.pathname === '/admin/login' && request.method === 'GET') {
    return redirect('/admin', 303);
  }

  if (url.pathname === '/admin/logout') {
    if (request.method !== 'POST') return html('Method Not Allowed', 405);
    return redirect('/admin', 303, {
      'set-cookie': sessionCookie(url, '', 0),
    });
  }

  if (url.pathname === '/admin/login' && request.method === 'POST') {
    const configError = adminConfigError(env);
    if (configError) return html(configPage(configError), 503);
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return html(loginPage('That request was too large.'), 413);
    const password = new URLSearchParams(raw).get('password') ?? '';
    if (!(await sameSecret(password, env.ADMIN_PASSWORD))) {
      return html(loginPage('Wrong password.'), 401);
    }
    const session = await issueSession(env);
    return redirect('/admin', 303, {
      'set-cookie': sessionCookie(url, session.token, ADMIN_SESSION_TTL_SECONDS),
    });
  }

  if (url.pathname !== '/admin') return html('Not Found', 404);
  if (request.method !== 'GET') return html('Method Not Allowed', 405);

  const configError = adminConfigError(env);
  if (configError) return html(configPage(configError), 503);
  if (!(await hasAdminSession(request, env))) return html(loginPage(''), 200);

  const stats = await aggregate(env);
  return html(dashboard(stats), 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname === '/v1/health') return json({ ok: true });
    if (url.pathname === '/v1/ping') return ping(request, env);

    if (url.pathname === '/v1/stats') {
      if (!(await authorizedForStats(request, env))) return json({ error: 'unauthorized' }, 401);
      return json(await aggregate(env));
    }

    if (
      url.pathname === '/stats' ||
      url.pathname === '/admin' ||
      url.pathname === '/admin/login' ||
      url.pathname === '/admin/logout'
    ) {
      return adminRoute(request, env, url);
    }

    return json({ error: 'not_found' }, 404);
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      env.DB.prepare(`DELETE FROM pings WHERE day < date('now','-${RETENTION_DAYS} days')`).run(),
    );
  },
};
