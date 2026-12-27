import assert from 'node:assert/strict';
import { test } from 'node:test';

import worker from './index.js';

const PASSWORD = 'correct-horse-battery-staple';
const SESSION_SECRET = 'session-secret-for-tests-0123456789';
const STATS_TOKEN = 'stats-token-for-tests-0123456789';
const INSTALL = '4f0f0b0e-6c3a-4f4a-9a63-2b1f0f5f9b3e';

function fakeDb(batchResults = []) {
  const inserted = [];
  return {
    inserted,
    prepare(sql) {
      const statement = {
        sql,
        params: [],
        bind(...params) {
          statement.params = params;
          return statement;
        },
        async run() {
          inserted.push({ sql, params: statement.params });
          return { success: true };
        },
      };
      return statement;
    },
    async batch() {
      return batchResults;
    },
  };
}

function baseEnv(batchResults = []) {
  return {
    PING_SECRET: 'ping-secret',
    ADMIN_PASSWORD: PASSWORD,
    SESSION_SECRET,
    STATS_TOKEN,
    DB: fakeDb(batchResults),
  };
}

function call(env, path, init) {
  return worker.fetch(new Request(`https://telemetry.test${path}`, init), env, {});
}

function ping(env, extra) {
  return call(env, '/v1/ping', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      install: INSTALL,
      platform: 'android',
      version: '0.1.7',
      locale: 'tr',
      ...extra,
    }),
  });
}

async function signIn(env, password = PASSWORD) {
  return call(env, '/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `password=${encodeURIComponent(password)}`,
  });
}

function cookieFrom(response) {
  const header = response.headers.get('set-cookie') ?? '';
  return header.split(';')[0];
}

test('ping stores an optional normalized username and keeps old rows', async () => {
  const env = baseEnv();
  const response = await ping(env, { username: '  Deniz   Yıldız  ' });
  assert.equal(response.status, 204);
  const insert = env.DB.inserted[0];
  assert.match(insert.sql, /INSERT INTO pings/);
  assert.match(insert.sql, /ON CONFLICT\(install_hash, day\) DO UPDATE/);
  assert.equal(insert.params.at(-1), 'Deniz Yıldız');

  const anonymous = baseEnv();
  assert.equal((await ping(anonymous)).status, 204);
  assert.equal(anonymous.DB.inserted[0].params.at(-1), null);

  const empty = baseEnv();
  assert.equal((await ping(empty, { username: '   ' })).status, 204);
  assert.equal(empty.DB.inserted[0].params.at(-1), null);
});

test('ping rejects malformed usernames and oversized bodies', async () => {
  for (const username of [42, 'a'.repeat(33), 'den\u0000iz', 'den\u001fiz']) {
    const response = await ping(baseEnv(), { username });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'bad_username' });
  }

  const long = 'a'.repeat(600);
  const response = await ping(baseEnv(), { username: long });
  assert.equal(response.status, 400);
});

test('admin requires a session; query tokens are never accepted', async () => {
  const env = baseEnv();
  const login = await call(env, `/admin?token=${STATS_TOKEN}&access_token=${STATS_TOKEN}`, {
    headers: { authorization: `Bearer ${STATS_TOKEN}` },
  });
  assert.equal(login.status, 200);
  const body = await login.text();
  assert.match(body, /Owner sign in/);
  assert.doesNotMatch(body, /Daily active installs/);

  const stats = await call(env, `/v1/stats?token=${STATS_TOKEN}`);
  assert.equal(stats.status, 401);
  assert.deepEqual(await stats.json(), { error: 'unauthorized' });

  const legacy = await call(env, `/stats?token=${STATS_TOKEN}`);
  assert.equal(legacy.status, 302);
  assert.equal(legacy.headers.get('location'), '/admin');
  assert.doesNotMatch(await legacy.text(), /Daily active installs/);
});

test('login sets an HttpOnly strict cookie and wrong passwords fail', async () => {
  const env = baseEnv();
  const wrong = await signIn(env, 'definitely-not-the-password');
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers.get('set-cookie'), null);
  assert.match(await wrong.text(), /Wrong password/);

  const ok = await signIn(env);
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/admin');
  const header = ok.headers.get('set-cookie') ?? '';
  assert.match(header, /^murakebe_admin=\d+\.[0-9a-f]{64};/);
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Strict/);
  assert.match(header, /Secure/);
  assert.match(header, /Max-Age=43200/);

  const cookie = cookieFrom(ok);
  const dashboard = await call(env, '/admin', { headers: { cookie } });
  assert.equal(dashboard.status, 200);
  const body = await dashboard.text();
  assert.match(body, /Daily active installs/);
  assert.match(body, /Usernames · 30 days/);
  assert.match(body, /Sign out/);
});

test('tampered or empty cookies do not open the dashboard', async () => {
  const env = baseEnv();
  const ok = await signIn(env);
  const cookie = cookieFrom(ok);
  const tampered = `${cookie.slice(0, -1)}${cookie.endsWith('0') ? '1' : '0'}`;
  const response = await call(env, '/admin', { headers: { cookie: tampered } });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Owner sign in/);

  const fake = await call(env, '/admin', {
    headers: { cookie: `murakebe_admin=9999999999.${'0'.repeat(64)}` },
  });
  assert.match(await fake.text(), /Owner sign in/);
});

test('dashboard shows escaped usernames and counts from aggregate', async () => {
  const results = Array.from({ length: 12 }, () => ({ results: [] }));
  results[0] = { results: [{ n: 5 }] };
  results[10] = { results: [{ n: 2 }] };
  results[11] = { results: [{ username: '<script>ali</script>', n: 2 }] };
  const env = baseEnv(results);
  const ok = await signIn(env);
  const cookie = cookieFrom(ok);

  const response = await call(env, '/admin', { headers: { cookie } });
  const body = await response.text();
  assert.match(body, /&lt;script&gt;ali&lt;\/script&gt;/);
  assert.doesNotMatch(body, /<script>ali<\/script>/);
  assert.match(body, /named installs · 30 days<\/span><strong>2<\/strong>/);
  assert.doesNotMatch(body, /installs \(all time\)|stored rows/);

  const api = await call(env, '/v1/stats', { headers: { authorization: `Bearer ${STATS_TOKEN}` } });
  assert.equal(api.status, 200);
  const data = await api.json();
  assert.equal(data.totals.installs, 5);
  assert.equal(data.totals.named, 2);
  assert.deepEqual(data.usernames, [{ username: '<script>ali</script>', n: 2 }]);

  // A signed-in browser session also works for the JSON endpoint.
  const cookieApi = await call(env, '/v1/stats', { headers: { cookie } });
  assert.equal(cookieApi.status, 200);
});

test('logout clears the cookie and missing config fails closed', async () => {
  const env = baseEnv();
  const logout = await call(env, '/admin/logout', {
    method: 'POST',
    headers: { cookie: cookieFrom(await signIn(env)) },
  });
  assert.equal(logout.status, 303);
  assert.match(logout.headers.get('set-cookie') ?? '', /Max-Age=0/);

  const unconfigured = { DB: fakeDb() };
  const page = await call(unconfigured, '/admin');
  assert.equal(page.status, 503);
  assert.match(await page.text(), /Admin is not configured/);
  const login = await signIn(unconfigured);
  assert.equal(login.status, 503);
});
