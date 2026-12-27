# Handoff — start every new session here

## 0.1.9 released — honesty + hardening package (2026-12-28)

- `node scripts/release.mjs --version 0.1.9 --publish --desktop --tag`
  completed (with `/tmp/opencode/bin/pnpm` wrapper on `PATH`): all
  package/server/Android versions 0.1.9, Android versionCode 10,
  `bundleVersion` 3 (`minAppVersion` 0.1.9, `minSupportedVersion` 0.1.8),
  tag `v0.1.9` at `5f4f85d`. Checks (typecheck, all tests, web build, smoke,
  canary) passed.
- Artifacts in `release-artifacts/`: signed `murakebe.apk` (61,383,766 B,
  sha256 `f2bdec42…d20df17f`, APK v2 signature valid, embedded
  `bundle-version.json` = 3), `Murakebe.AppImage` (198,467,995 B, sha256
  `f91028cb…0fa42a6`), `Murakebe.deb` (167,794,360 B, sha256 `31d90eb3…12b5b1c2`),
  `Murakebe.exe` (166,462,753 B, sha256 `dad34383…9274a2b6`),
  `SHA256SUMS.txt` (sha256 `706be90c…71060b1`).
- Signed `docs/updates/{latest.json,latest.json.sig,bundle.json,bundle.json.sig,bundle.zip}`
  written; `publish-update.mjs verify docs/updates` passes and `unzip -t` is
  clean.
- Pushed `main` + tag `v0.1.9` explicitly, published GitHub release `v0.1.9`
  (`https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.9`) with the
  five permanent assets; GitHub digests match local SHA-256 values. Verified
  live: all five `docs/updates/` URLs byte-identical,
  `releases/latest/download/murakebe.apk` redirects to the v0.1.9 asset
  (HTTP 200), and release notes are in TR + EN (`docs/release-notes/0.1.9.*`).
- The usage counter stays on by default; a default-off counter is reserved
  for a future anonymous edition (decision on 2026-12-28). Docs/payload copy
  says display-name handling changes starting with 0.1.9.

Package contents (from the pre-release work):

- Web telemetry/name truth:
  - `apps/web/src/lib/telemetry.ts`: counter stays on by default (fresh
    installs store `enabled: true`; only an explicit stored `false` turns it
    off), payload is only `install/platform/version/locale`, no username
    import or field, and `resetInstallId()` no longer clears the local display
    name.
  - `username.ts` stays local-only (unused `clearUsernameName` removed);
    `UsernameOnboarding.tsx` always offers a clear `Not now / Şimdi değil`
    path (empty field shows it as the primary button); `App.tsx` sends the
    ping on mount without waiting for onboarding and never in Kids.
  - TR/EN onboarding and telemetry copy updated (optional local display name,
    on-by-default counter, payload note, reset note); unused
    `onboarding.continue` removed.
- Android hardening:
  - `AndroidManifest.xml`: `allowBackup="false"`,
    `usesCleartextTraffic="false"`, `networkSecurityConfig`,
    `dataExtractionRules`, `fullBackupContent`; added
    `res/xml/{backup_rules,data_extraction_rules,network_security_config}.xml`
    (all backup/transfer domains excluded; cleartext only for
    `127.0.0.1`/`localhost`).
  - `MurakebeServer.kt`: CORS origin narrowed from `*` to
    `https://localhost` (Capacitor `androidScheme: https`) with `Vary: Origin`;
    request-failure logs use `redactedUri()` (query string stripped).
- Server hardening (`apps/server/src/index.ts`):
  - Fastify request serializer strips query strings from logged URLs.
  - CORS allowlist is explicit loopback dev origins
    (`http://127.0.0.1:5173`, `http://localhost:5173`) plus optional
    `MURAKABE_CORS_ORIGINS`; allowed headers list includes the filter headers.
  - Search fallback and external/link failure logs no longer include `q` or
    `link.url` (platform/kind only).
- NISBET corner cleanup:
  - `KidsGate.tsx`: replaced rounded classes with layered
    `.kids-panel`/`.kids-panel-inner`, chamfered icon and error banner, custom
    `.kids-code-field` input wrapper, and replaced the previously undefined
    legacy `.btn-gold` buttons with `nisbet-btn` secondary/primary.
  - `AdPlayer.tsx`: rounded frame/pill replaced with layered
    `.ad-player-frame`/`.ad-player-surface` and chamfered `.ad-resume-pill` /
    `.ad-resume-restart` (styles appended to `apps/web/src/index.css`; these
    are local one-offs and candidates to move into NISBET later).
- Docs/site truth + screenshots:
  - `PRIVACY.md` and `docs/privacy.html` rewritten to match reality: queries
    and links go from the device directly to YouTube/TikTok/Instagram (not a
    Murakebe proxy), display name is local-only and never sent, counter is on
    by default with a Settings off switch (default-off reserved for a future
    anonymous edition), payload example has no username, legacy 0.1.8 note +
    90-day retention; privacy page eyebrow version removed.
  - `README.md`, `README.tr.md`, `docs/index.html`: Kids described as a
    blocklist-only edition in preparation (no themes, no allowlist yet); themes
    corrected to two (Mürekkep/Aharî, no gallery or JSON packages); privacy
    sections corrected; `packages/shared` theme-schema claim removed;
    `docs/index.html` audience grid lost an unsupported `aria-label`.
  - `docs/kids-privacy.md`: added current blocklist/allowlist status and
    release requirement; `AGENTS.md`: corrected permissions/telemetry/version
    facts; `docs/decisions.md`: appended entries for the new rules.
  - `docs/screenshots/{search,watch,channel,settings}.{png,webp}` regenerated
    against the current build at 1600×1075 PNG / 1200×806 WebP; channel
    screenshot now uses the Hayalhanem channel (`UCaDpCyQiDfjLJ5jTmzZz7ZA`)
    instead of MrBeast.
- Verified:
  - `pnpm typecheck` pass; `pnpm test` pass (web 61, scripts 11 + other
    package suites); `biome check .` no errors (one existing-style
    descending-specificity warning on `.kids-code-field input`);
    `pnpm --filter @murakebe/web build` pass; `bash scripts/smoke.sh` pass
    (health, search `lofi` 200, `/`, static asset).
  - Android `./gradlew testStandardDebugUnitTest` pass (standard debug
    manifest/resources/Kotlin compiled, unit tests pass).
  - Manual server checks: evil-origin preflight gets no
    `Access-Control-Allow-Origin`; loopback dev origin gets it with filter
    headers; request logs show `/api/search` and `/api/nope` with zero query
    strings (`topsecret123`/`q=` absent).
  - Fresh-profile headless browser check (telemetry fetch intercepted): fresh
    install stores `enabled: true` and sends one ping with payload keys
    `install,platform,version,locale`; language `tr`; onboarding dialog offers
    `Şimdi değil`; after saving local name `Deniz`, payload still has only
    those keys and no name; switching the counter off stores `enabled: false`,
    and after reload no ping is sent.
- Still pending/blockers: no Android device attached (real-device check of
  manifest/network behavior pending); owner-only items unchanged (back up
  `~/.android-keys/murakebe-update.ed25519`, set `CANARY_WEBHOOK_URL`, push
  `docs/ci/*.yml` with a `workflow`-scoped token, set `GOOGLE_CLIENT_ID` and
  publish Kids APK after phone test + allowlist). Screenshots show live
  YouTube data at capture time.
- Next single task: start 0.2.0 (filter fail-closed, media/subtitle
  enforcement, export/import, Android search health); keep Kids allowlist +
  real-device tests before 1.0.0.

## 0.1.8 released — update feedback, player gestures, Turkish default (2026-12-27)

- `node scripts/release.mjs --version 0.1.8 --publish --desktop --tag`
  completed: all package/server/Android versions 0.1.8, Android versionCode
  9, live `bundleVersion` 2 (`minAppVersion` 0.1.8), `minSupportedVersion`
  0.1.7. Checks (typecheck, all tests, web build, smoke, canary) passed.
- Artifacts in `release-artifacts/`: signed `murakebe.apk` (61,381,906 B,
  sha256 `d892aec8…518a55`, APK v2 signature valid, embedded
  `bundle-version.json` = 2), `Murakebe.AppImage` (198,467,953 B),
  `Murakebe.deb` (167,794,432 B), `Murakebe.exe` (166,463,132 B),
  `SHA256SUMS.txt`.
- Signed `docs/updates/{latest.json,latest.json.sig,bundle.json,bundle.json.sig,bundle.zip}`
  written; `publish-update.mjs verify docs/updates` passes and `unzip -t`
  is clean.
- Pushed `main` + tag `v0.1.8`, published GitHub release `v0.1.8`
  (`https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.8`) with
  the five permanent assets; GitHub digests match local SHA-256 values.
- Verified live: `https://subhan-mammadli.github.io/murakebe/updates/`
  `latest.json`, `latest.json.sig`, `bundle.json` and `bundle.zip` are
  byte-identical to the signed files, and
  `releases/latest/download/murakebe.apk` resolves to the 0.1.8 APK.
- Environment note: `/usr/bin/pnpm` here is a shebang-less shim, so
  `scripts/release.mjs` needs a Node-shebang `pnpm` wrapper earlier on
  `PATH` (e.g. `/tmp/opencode/bin/pnpm` delegating to
  `/usr/lib/node_modules/pnpm/bin/pnpm.mjs`). Lightweight tags are not sent
  by `git push --follow-tags`; push `v0.1.8` explicitly.
- Still owner-only: back up `~/.android-keys/murakebe-update.ed25519`; set
  `CANARY_WEBHOOK_URL`; push `docs/ci/*.yml` with a `workflow`-scoped token;
  set `GOOGLE_CLIENT_ID` for Kids Worker + publish Kids APK after phone test;
  test 0.1.8 one-tap update/progress UI on a real Android phone.

## Responsive update UI + APK cache reuse (2026-12-27)

- The in-app updater no longer looks dead after a tap:
  - `apps/web/src/lib/update-progress.ts` (tested by
    `update-progress.test.ts`) is a pure state machine for the Android update
    download: `idle → starting → downloading → verifying → ready`, with
    `error` (start/download) releasing the button again. Progress/ready events
    for another version are ignored and late progress cannot pull a ready
    download back.
  - `UpdateRow.tsx` subscribes to both `updateProgress` and `updateReady`
    (listener failures caught), disables the install button with a spinner
    and phase label (`Başlatılıyor…`, `İndiriliyor…`, `Doğrulanıyor…`),
    renders a full-width `role="progressbar"` meter (indeterminate slide while
    starting/checking, determinate width + percent + `formatBytes` received /
    total while downloading, 100% during SHA-256 verification), shows a
    success line with an enabled `Kurulum ekranını yeniden aç` button, and
    shows a visible alert + `Tekrar dene` on start rejection or native
    `received = -1`. Button/channel controls are disabled while busy.
  - Update check and web-bundle check show a `Güncellemeler kontrol
    ediliyor…` heading, animated indeterminate bar and spinner while in
    flight (`apps/web/src/index.css`: flat `.update-meter`, no rounded
    corners, reduced-motion still bar).
  - Android `UpdaterPlugin.kt` reuses a cached `cacheDir/updates/
    murakebe-<version>.apk` when its size and SHA-256 already match, so
    reopening the installer or returning to Settings does not re-download.
    Cache hit emits `updateReady` directly.
- TR/EN keys added under `update.*`; no other routes/state/player/filter/
  telemetry behavior changed.
- Verified: web typecheck, 61 web tests + 11 script tests, Biome, web build,
  Kotlin `compileStandardDebugKotlin`/`compileKidsDebugKotlin`, Playwright
  smoke for web check/bundle spinners and a mocked Android bridge covering
  start → 17% determinate → failure/retry → 100% verifying → ready → rejected
  start (retry enabled). Real-device install still needs an Android phone.
- Next: bump to 0.1.8 and publish signed `docs/updates` + APK/desktop assets
  so installed apps receive this fix through the updater.

## Default Turkish + player gestures (2026-12-27)

- Fresh installs now start in Turkish: `DEFAULT_LANGUAGE = 'tr'` in
  `apps/web/src/i18n/registry.ts`, browser-locale sniffing removed from
  `detectLanguage()` (a stored choice still wins), `apps/web/index.html` uses
  `lang="tr"`, and the API client starts at `tr` before i18n applies. README
  (EN/TR) notes the default; public site switcher is unchanged.
- Player additions (`apps/web/src/components/Player.tsx`,
  `apps/web/src/lib/player-gestures.ts`):
  - Center play/pause button is available whenever paused or chrome is
    visible (previously paused-only and buried under mobile chrome). Chrome
    gradient no longer intercepts taps; on narrow portrait players the button
    is 60px at 38% top so it clears the seek line.
  - Long-press (420 ms, 12 px tolerance) on a playing picture holds 2x with a
    `2x hız` badge; release/cancel/pause restores the chosen speed and suppresses
    the trailing click.
  - Double-click/tap left half seeks −10s, right half +10s with feedback
    (mouse 250 ms window, touch/pen 320 ms). Double-click no longer toggles
    fullscreen; the button and `F` key still do.
  - Touch single tap still toggles chrome; mouse single click still toggles
    play/pause after the double-click window.
- Tests: `player-gestures.test.ts` and `i18n/registry.test.ts` added; web suite
  53 pass, typecheck + build pass. Playwright desktop and touch smoke checks
  verified Turkish default on an `en-US` browser, center play/pause, ±10s
  double-click/tap, long-press 2x and restore.

## Telemetry stats cleaned + test pollution guard (2026-12-27)

- The owner panel numbers (93 install IDs / 118 rows) were not an aggregation
  bug: automated Electron/Playwright UI audits and Wine probes had pinged the
  production counter with fresh profiles (67 Linux rows including 46 on
  Dec 25–26, plus 12 anonymous Windows 0.1.1/0.1.5 Wine rows). The app pings
  once per install ID per UTC day, so every fresh test profile looked like a
  new install.
- Cleaned production D1: backed up all 118 rows to
  `/tmp/opencode/telemetry-backup-2026-12-27.json` (local only), then deleted
  rows matching `platform = 'linux' OR (platform = 'windows' AND username IS
  NULL)` (79 rows). Kept all Android rows and the 3 named Windows rows.
  Remaining: 39 rows, 21 install IDs, 2 active today, 13 active in 7 days,
  21 active in 30 days, 5 named installs (30 days).
- Admin panel copy fixed in `apps/telemetry/src/index.js`: cards now read
  `active installs · today / 7 days / 30 days`, `install ids · retained
  window`, `named installs · 30 days`, `daily reports · retained window`.
  Removed the misleading `installs (all time)` and `stored rows` labels; the
  subtext/footer now explain that the 90-day retention window bounds all
  counts and that clearing app data or choosing "New install id" creates a
  new install ID. Worker redeployed (`5b020bbe-da8c-4785-80da-f203939aa2cc`);
  live `/admin` login verified with the new labels/numbers.
- Future test pollution guard:
  - `apps/web/src/lib/telemetry.ts` skips pings when `navigator.webdriver`
    is true (headless/automation browsers).
  - `apps/desktop/src/main.cjs` cancels requests to the telemetry Worker
    whenever the app is unpackaged (`electron .`) or
    `MURAKABE_DISABLE_TELEMETRY=1` is set in the environment. Packaged
    desktop audits must set that env var.
  - Dev mode already skipped pings (`import.meta.env.DEV`).
- `pnpm --filter @murakebe/telemetry test` (7 pass), web typecheck, Biome and
  `node --check apps/desktop/src/main.cjs` pass.

## Public site rebuilt to mirror README + NISBET v1.1 (2026-12-26)

- `docs/index.html` rewritten in NISBET v1.1 (four-corner symmetric chamfers,
  no rounded corners, no clip-path+inset border tricks, `:focus-visible`
  outlines, 44px touch targets, tabular numbers, reduced-motion support) and
  now reflects README content: boycotting / GApps-free / old-computer (Lite)
  / parents-and-children (Kids) audiences in the hero and Why section,
  search & discovery, watching, channels/playlists/posts, TikTok/Instagram,
  downloads, parental filter & Kids, themes, Today/Notes/Words/Spiritual,
  updates & platform, playback choice, bot-check, in-app links, download
  tools, download table (latest-release URLs, SHA256SUMS), privacy,
  developer folds (requirements, desktop, Android/Kids, architecture &
  languages, GPL-3.0 notice).
- `docs/privacy.html` now has a **Murakebe Kids is a separate service**
  section (separate APK/applicationId, Worker/D1 data, fail-closed pairing,
  main app stays local-only) linking `docs/kids-privacy.md`; footer gains
  Kids link. This satisfies the public-site Kids disclosure prerequisite.
- `docs/nisbet.css` extended with header/nav, hero audience grid, benefits,
  feature ticks, split prose, download row, developer folds, skip link,
  focus and 320px responsive rules; `min-width: 0` guards and
  `overflow-wrap: anywhere` on inline code fix narrow-width overflow.
- Verified in Playwright (Chromium) at 320/390/768/1024/1440 px, both
  themes, TR/EN: zero horizontal overflow, zero rounded corners, zero
  border+clip conflicts, all interactive targets ≥44px, theme/lang toggles
  persist in localStorage, folds open, screenshots load, no console errors.
  Contrast ratios in both themes are ≥5.2:1 (most ≥6.2:1). `xmllint` clean;
  `bumpVersions` still rewrites `vX.Y.Z` labels and the payload `"version"`.
- Polish + cache fix (same day): stylesheet is referenced as
  `./nisbet.css?v=2` on both pages to avoid stale-CSS mismatches under
  GitHub Pages' 10-minute cache; mobile header is a single compact row down
  to 320px (theme toggle icon-only, GitHub link hidden ≤680px, present in
  footer); benefit cards center the last two; feature cards use a balanced
  two-column flow instead of stretched equal-height rows; download rows use
  `.dl-note` (no longer inheriting the `.note` callout box); four screenshots
  are now eager-loaded 1200px WebP copies (`docs/screenshots/*.webp`,
  ~156 KB total) while PNGs stay for the README.
- Still owner-only before publishing `murakebe-kids.apk`: set Google OAuth
  Web Client ID (`GOOGLE_CLIENT_ID`) in `apps/kids/wrangler.toml`, redeploy
  Kids Worker, test pairing on a phone.

## Infra deployed — telemetry + Kids Worker (2026-12-26)

- **Telemetry Worker** redeployed from current `apps/telemetry` to
  `https://murakebe-telemetry.murakebe.workers.dev`; D1 `murakebe-telemetry`
  migrated with `migrations/0002-username.sql` (`username` column + index).
  Existing `PING_SECRET`/`STATS_TOKEN` kept; generated and set
  `ADMIN_PASSWORD` + `SESSION_SECRET` (saved outside the repo in
  `~/.android-keys/murakebe-telemetry.env`, mode 0600). Verified
  `/v1/health`, `/admin` login page, POST `/admin/login` (303 + HttpOnly
  Secure SameSite=Strict `murakebe_admin` cookie), `/admin` dashboard 200,
  and `/v1/stats`.
- **Kids Worker** deployed to `https://murakebe-kids.murakebe.workers.dev`:
  created D1 `murakebe-kids` (`9d5e2a20-841e-47af-90b5-7032098d1a42`, written
  to `apps/kids/wrangler.toml`), applied `schema.sql` (5 tables), set
  `PAIRING_SECRET` (saved in `~/.android-keys/murakebe-kids.env`, mode 0600).
  `/api/health` currently returns `configured:false, database:true` because
  `GOOGLE_CLIENT_ID` is still empty; parent page, `/api/client`, `/api/pair`
  (invalid-code path) and `/vendor/qrcode.js` respond.
- Built signed Kids release APK with
  `MURAKABE_KIDS_API_URL=https://murakebe-kids.murakebe.workers.dev`:
  `apps/android/android/app/build/outputs/apk/kids/release/murakebe-kids.apk`
  (0.1.7, versionCode 8, `io.github.subhanmammadli.murakebe.kids`, embedded
  worker URL verified, sha256
  `84530c8f5d80a8533ff4d4da964c25e3738e5e3b2eca4e1b7c18a2657ea30289`).
  Not released yet.
- **Remaining for live Kids pairing**: create a Google Cloud OAuth Web client
  with Authorized JavaScript origin
  `https://murakebe-kids.murakebe.workers.dev`, put `GOOGLE_CLIENT_ID` in
  `apps/kids/wrangler.toml`, run `npx wrangler deploy` in `apps/kids`, and
  test pairing on a phone. Kids privacy disclosure is now on the public site
  (`docs/privacy.html`, 2026-12-26) before publishing `murakebe-kids.apk`.
- **CI**: set repo secrets `MURAKABE_KEYSTORE_BASE64`,
  `MURAKABE_KEYSTORE_PASSWORD`, `MURAKABE_KEY_ALIAS`,
  `MURAKABE_KEY_PASSWORD`, `MURAKABE_UPDATE_KEY_BASE64`, and variable
  `MURAKEBE_UPDATE_BASE_URL=https://subhan-mammadli.github.io/murakebe/updates`.
  Fixed staged `docs/ci/android.yml`: keystore decode no longer uses
  `secrets` in a step `if`, collects
  `apk/standard/release/app-release.apk`, and downloads `web-dist` in the
  release job. `.github/workflows/*` still cannot be pushed with the current
  token (lacks `workflow` scope). `CANARY_WEBHOOK_URL` not set yet (owner
  must provide the webhook).

## 0.1.7 release cut — signed artifacts + manifests (2026-12-26)

- `node scripts/release.mjs --version 0.1.7 --publish --desktop` ran clean:
  all package/server/Android versions bumped to 0.1.7 (versionCode 8);
  typecheck, all tests, web build (`bundleVersion` 1), smoke and canary
  passed; signed release APK and desktop artifacts collected under
  `release-artifacts/` with `SHA256SUMS.txt`; signed
  `docs/updates/{bundle.json,bundle.zip,latest.json}` written (stable,
  bundleVersion 1, minAppVersion 0.1.7, minSupportedVersion 0.1.6).
- Fixed `scripts/release.mjs` to collect only
  `apk/standard/release/app-release.apk` — a stale unflavored
  `apk/release/app-release.apk` (0.1.3, versionCode 4) was being copied as
  `murakebe.apk` on the first run. `findAndroidReleaseApk` is exported and
  covered by `scripts/release.test.mjs` (4 tests).
- Verified `release-artifacts/murakebe.apk` (61,379,206 B): versionName
  0.1.7, versionCode 8, APK v2 signature valid, embedded
  `assets/public/bundle-version.json` = 1; `node scripts/publish-update.mjs
  verify docs/updates` passes; `unzip -t docs/updates/bundle.zip` clean.
- Published on GitHub: pushed `main` + tag `v0.1.7`, created release
  `v0.1.7` with permanent assets `murakebe.apk`, `Murakebe.AppImage`,
  `Murakebe.deb`, `Murakebe.exe`, `SHA256SUMS.txt`.
- Still owner-only: back up `~/.android-keys/murakebe-update.ed25519`; add
  `CANARY_WEBHOOK_URL`; push `docs/ci/*.yml` to `.github/workflows/` with a
  `workflow`-scoped token (keystore/update secrets and
  `MURAKEBE_UPDATE_BASE_URL` are already set); install/test the APK on a real
  phone (live bundle apply/fallback, signed `latest.json` one-tap APK
  install, PiP handoff, music mode, in-app browser, first-run name prompt).

## 0.1.7 in progress — signed live web bundle, update manifest, canary + release automation (2026-12-26)

- Landed on `main` (version still 0.1.6 / versionCode 7; release cut is a
  later session). Implements the approved signed-bundle/update-manifest/canary
  design.
- **Shared schemas** (`packages/shared/src/update.ts`): zod
  `LatestManifestSchema` (`schema:1`, version, channel, minSupportedVersion,
  publishedAt, notes.tr/en, platforms.android/windows/linux with https url +
  size + sha256), `BundleManifestSchema` (`bundleVersion` monotonic int,
  `minAppVersion`, relative/https url), `compareSemver`,
  `isAllowedBundleUrl`, `UPDATE_PUBLIC_KEY_BASE64 =
  slBSxnTxzWextwqDEnK9N8SKrmwQodIlU8ph9SGvFiA=`, `UPDATE_MANIFEST_BASE_URL`.
  6 shared tests (27 total).
- **Web** (`apps/web/src/lib/update.ts`, `UpdateRow.tsx`, `App.tsx`): fetches
  `updates/latest.json` + `.sig` (beta under `updates/beta/`), verifies
  Ed25519 with `@noble/ed25519@3.3.0` before parsing, caches per channel for
  24h, shows localized TR/EN notes, required-update notice, releases-page link
  on error, stable/beta toggle (also syncs the native channel). Daily silent
  launch check is skipped for Kids. `UpdateRow` shows live web bundle status
  and a manual check; native APK install passes sha256 + size. TR/EN i18n keys
  added. Web tests 48 (incl. signature/status tests).
- **Android** (`WebBundleManager.kt`, `MainActivity.kt`,
  `MurakebeApplication.kt`, `UpdaterPlugin.kt`, `build.gradle`): Ed25519 via
  `net.i2p.crypto:eddsa:0.3.0`; daily check 12s after launch (or Settings),
  verifies signature, downloads with size/SHA-256 checks, safely extracts zip
  (rejects traversal/absolute/backslash/duplicates/too many/zip bomb),
  validates `index.html`, `bundle-version.json`, referenced `/assets/*`;
  blocks downgrades and `minAppVersion` mismatches; atomic pointer
  `active.json`; applies on the next launch via
  `bridgeBuilder.setServerPath(ServerPath(BASE_PATH, dir))` with fallback to
  APK assets; status/check/channel bridge methods. `UpdaterPlugin` verifies
  APK size/SHA-256 and downloads on an application-context thread.
  `vite.config.ts` emits `bundle-version.json` from
  `MURAKEBE_BUNDLE_VERSION` (default 0). 12 Android unit tests for the bundle
  manager (49 total Android unit tests pass).
- **Publishing** (`scripts/publish-update.mjs`): `keygen`/`pubkey`/`publish`/
  `verify`; deterministic zip (sorted entries, fixed 1980 timestamp, fixed
  mode); generates signed `bundle.json` + `bundle.zip` and `latest.json` from
  `release-artifacts/` (`murakebe.apk`, `Murakebe.exe`, `Murakebe.AppImage`);
  refuses downgrades and key mismatches against both embedded public keys;
  `--dry-run`. 7 tests in `scripts/publish-update.test.mjs`.
- **Canary** (`scripts/canary.mjs`): boots the local server or uses
  `CANARY_BASE_URL`; checks health, web shell, search (`lofi`), metadata,
  stream info, DASH manifest (or progressive), and video/audio Range probes
  for fixed video `jNQXAC9IVRw`; optional `CANARY_UPDATE_BASE_URL` verifies
  both signed manifests + bundle zip size/SHA-256; nonzero exit + JSON summary
  - optional `CANARY_WEBHOOK_URL` alert. Verified locally 9/9 checks.
- **Release** (`scripts/release.mjs`): one command — version bump across all
  package.json files, server VERSION, Android versionName/versionCode, docs
  labels, desktop README; runs typecheck/tests/web build (bundle version)/
  smoke/canary; builds the signed release APK (+ optional `--desktop`
  Linux/Windows with pnpm wrapper + compression level 5); collects permanent
  asset names + `SHA256SUMS.txt`; `--publish` writes signed `docs/updates`;
  `--tag` commits + tags; never pushes. 3 tests in `scripts/release.test.mjs`.
  Root scripts: `canary`, `publish:update`, `release`; `pnpm test` now also
  runs script tests.
- **CI staged** (`docs/ci/android.yml`, `docs/ci/canary.yml`): test → canary
  → signed APK → (tags) signed manifests + GitHub release + commit to main;
  scheduled canary every 2h. Still not pushed under `.github/workflows/*`
  (token lacks `workflow` scope). Required secrets:
  `MURAKABE_KEYSTORE_BASE64`, `MURAKABE_KEYSTORE_PASSWORD`,
  `MURAKABE_KEY_ALIAS`, `MURAKABE_KEY_PASSWORD`,
  `MURAKABE_UPDATE_KEY_BASE64` (base64 of the Ed25519 PEM),
  `CANARY_WEBHOOK_URL`; vars: `MURAKEBE_CANARY_BASE_URL`,
  `MURAKEBE_UPDATE_BASE_URL`.
- **Signing key**: private Ed25519 key at
  `~/.android-keys/murakebe-update.ed25519` (PKCS#8 PEM, 0600; outside the
  repo, never commit). Public key `slBSxnTxzWextwqDEnK9N8SKrmwQodIlU8ph9SGvFiA=`
  is embedded in `packages/shared/src/update.ts` and
  `WebBundleManager.UPDATE_PUBLIC_KEY_BASE64`; `publish-update.mjs pubkey`
  verifies they match. **Owner must back up the key and add it as a CI
  secret.**
- **Release notes** for the upcoming 0.1.7 cut:
  `docs/release-notes/0.1.7.{tr,en}.md`.
- **Verified here**: `pnpm typecheck`; `pnpm test` (shared 27, web 48, scripts
  10, plus other packages); web build with `MURAKEBE_BUNDLE_VERSION=1` emits
  `dist/bundle-version.json`; `bash scripts/smoke.sh`; `node scripts/canary.mjs`
  (9/9 incl. signed temp manifests); `publish-update.mjs` real-key publish to
  a temp dir + `unzip -t` + `verify`; `./gradlew
  :app:testStandardDebugUnitTest :app:assembleStandardDebug
  -Dorg.gradle.jvmargs=-Xmx1024m` (BUILD SUCCESSFUL; debug APK 66 MB at
  `apps/android/android/app/build/outputs/apk/standard/debug/app-debug.apk`);
  YAML parse of both staged workflows. No real device attached; live bundle
  download/apply and APK update install still need phone verification after
  the first signed publication. No real manifests were published into
  `docs/updates/` yet (the release cut does that).

## 0.1.7 in progress — restore native audio session after PiP close (2026-12-26)

- Landed on `main` (version still 0.1.6 / versionCode 7; release cut is a
  later session). Follow-up to the PiP-close handoff (`b56fea7` / `4c471cb`).
- **Problem**: PiP X removes the Android task, so reopening the app loaded `/`
  (Home) as if no video had been opened, while native audio kept playing in
  `PlaybackService`. Opening another video then took over and stopped the old
  audio without ever showing the old player again.
- **Native session bridge**: `PlaybackState` now stores `videoId`/`audioId`
  (also in `PlayingSnapshot` and copied by `preparePipHandoff`, so the pause
  race fallback keeps them). `MurakebePlugin.setPlaybackState` stores them;
  new `playbackSession` returns `{active, playing, videoId, audioId, title,
  channel, positionSeconds, durationSeconds}` from the live native player
  (`PlaybackService.nativePositionMs/nativeDurationMs/nativeIsPlaying`).
  New `takeoverNativePlayback` returns `{active, playing, positionSeconds}`,
  clears native ownership and releases the native `MediaPlayer` immediately on
  the main thread (`PlaybackService.releaseNativeImmediately`, which schedules
  a 3s idle-stop fallback) without stopping the service itself. The existing
  stale-guard path still uses `releaseNativeForTakeover`. `MainActivity`
  now starts `PlaybackService.handoff` before sending the JS pause to shorten
  the audible gap.
- **Web restore/takeover**: new pure `lib/playback-session.ts`
  (`parseNativePlaybackSession`, `restoreWatchPath`; 3 tests in
  `playback-session.test.ts`, added to the web test script). `bootstrapNative`
  calls `playbackSession()` after `start()`; an active session redirects only
  a root/`index.html` launch to `/watch/<videoId>` and is kept in memory for
  the matching page (deep links/shared links still win). `WatchPage` starts in
  clean mode with the restored `audioId`. `Player` reports `videoId` and
  `audioId`, hides the history-resume notice, skips history resume for the
  restored load, and on `canplay` calls `takeoverNativePlayback()` once, seeks
  the video to the returned native position and resumes only if native was
  playing (paused native audio restores paused). If native is already inactive
  or takeover fails, it falls back to the last session position paused. The
  restored session is cleared after takeover.
- **Verified here**: `pnpm typecheck`; `pnpm test` (web 43 incl. 3
  playback-session, shared 21, kids 10, telemetry 7); `biome check apps/web/src
  apps/server/src packages/shared/src apps/web/package.json` (110 files clean);
  web build + `scripts/smoke.sh`; `cap sync android`; `./gradlew
  :app:testStandardDebugUnitTest :app:assembleStandardDebug
  -Dorg.gradle.jvmargs=-Xmx1024m` (38 Android unit tests, PlaybackStateTest 9;
  APK at `apps/android/android/app/build/outputs/apk/standard/debug/app-debug.apk`
  embeds `assets/public/assets/index-CdQXtGmo.js`). No device was attached;
  real-device test still needed.
- **Phone test steps (restore slice)**: (1) play a video → Home (PiP) → X
  while playing → audio continues; reopen app from launcher (or notification):
  it should open the same video player in clean mode with the same audio track
  at the current position, audio continuing without restarting (a short gap is
  expected while the WebView buffers); play/pause/seek and notification work;
  (2) pause from notification after PiP X, then reopen app: same video paused
  at the same position, tapping play resumes from there; (3) from the restored
  player open another video and play it: old background audio stops and the new
  video plays; (4) Stop from notification, then open app: normal Home, no
  restore; (5) re-check paused PiP X stops with no notification, music mode
  unchanged and stops when swiped from recents, and in-app links still open
  in-app.
- **Not yet done for 0.1.7**: signed live web bundle + update manifest/canary
  automation, Today/Words/site redesigns, release cut (bump 0.1.7 /
  versionCode 8, build/publish, update version strings in privacy page),
  worker deploy + D1 migration. `.github/workflows/*` still cannot be pushed;
  staged copy at `docs/ci/android.yml`.

## 0.1.7 in progress — PiP-close audio handoff + in-app links/browser (2026-12-26)

- Landed on `main` (version still 0.1.6 / versionCode 7; release cut is a
  later session). Fourth 0.1.7 slice, after username onboarding/admin panel
  (`be9dfec`).
- **PiP X close → native audio-only background playback**: `PlaybackState`
  now tracks `audioUrl`, `reportedAtMs`, `pipExitPending`, `handoffPending`,
  `inPip`, a recent `PlayingSnapshot`, native player fields and
  `handoffTaskRemovalGraceUntilMs`; pure helpers `estimateAudioPositionMs`,
  `isLocalStreamUrl`, `recordPlayingSnapshot`, `preparePipHandoff` and
  `canDeferIdleStop` are unit-tested in `PlaybackStateTest.kt` (9 tests).
  **Race hardening (real-device fix)**: on PiP X the WebView pause can land
  before MainActivity's PiP-exit callback / task removal; previously that
  cleared `playing` and stopped `PlaybackService`, so no handoff happened.
  Now `pipExitPending` is set as soon as PiP exit is detected and JS pause
  reports are ignored until resume/handoff; if a pause still wins, the recent
  playing snapshot (≤400ms) supplies title/track/position for the handoff.
  `PlaybackService.sync` delays idle shutdown while PiP playback is still
  fresh/exit grace is active instead of stopping the foreground service, and
  `onTaskRemoved` starts the native handoff itself when a PiP task is removed
  while playing (or stops when paused/music mode). `PlaybackService.handoff`
  starts the native player immediately on the main thread when the service is
  already alive (startForegroundService fallback only when needed), before
  `finishAndRemoveTask`. `StreamInfoSchema` adds nullable
  `audioUrl`; server `getStreamInfo` and Android `Extractors.streamInfoJson`
  emit it, Android manifest representations carry `&amp;audio=...`, and both
  `MurakebeServer.media` and server `proxyMedia` resolve/refresh with the
  chosen `audio` itag so the handed-off track keeps the selected dubbing.
  Server `proxyMedia`/`getManifest` gained the `audio` parameter too.
- **MainActivity** detects PiP dismissal via `onPictureInPictureModeChanged`,
  `onStop` (180ms check) and `onDestroy` (also handles system-removed PiP tasks
  where `isFinishing` stays false). While `PlaybackState.playing &&
  !musicMode && !nativeActive` it calls `triggerHandoff()`: sets handoff state
  - grace, sends JS `pause`, starts `PlaybackService.handoff`, then finishes
    and removes the hidden task. Expanding PiP resumes before the check and
    cancels it; paused PiP dismissal simply stops and closes; music mode never
    enters PiP and keeps its old path.
- **PlaybackService** now owns an optional native `MediaPlayer` (USAGE_MEDIA /
  CONTENT_TYPE_MUSIC, prepareAsync, estimates JS position at handoff, seeks
  once prepared, keeps native state pause/play/seek, completion/error ends the
  session). Native audio streams only from the loopback URL
  (`http://127.0.0.1|localhost:<port>/api/stream/<id>/media...`, enforced by
  `isLocalStreamUrl`). `refresh()` builds the notification/media-session from
  state; notification has Pause/Play + **Stop** (compact indices 0,1), media
  session supports play/pause/stop/seek and headset keys, noisy receiver
  pauses. `onTaskRemoved` keeps the service only inside the handoff grace
  window; otherwise stops everything. New EN/TR strings in `values/strings.xml`
  and `values-tr/strings.xml` (`playback_*`, `browser_*`).
- **Shared loopback server**: `MurakebePlugin` companion now owns one
  process-wide `sharedServer`/`sharedKidsStore` (kids store shared across
  recreated activities); `stop()`/`handleOnDestroy()` stop it only when no
  native handoff is active, and `PlaybackService.stopPlayback()` +
  `releaseServerIfDetached()` tear it down once playback ends and the plugin
  is detached. `setPlaybackState` ignores JS updates while native playback
  owns audio (except an intentional new JS play after 1.5s, which clears
  native state and takes over), and `Player.tsx` reports exact PiP position +
  `audioUrl` so the handoff seeks to the same spot.
- **In-app links**: new `AppLink.tsx` sends http(s) anchors through
  `inAppTarget` on Android: YouTube watch/shorts/youtu.be → `/watch/:id`,
  playlists → `/playlist/:id`, single TikTok/Instagram posts → `/external`,
  everything else → `/browser?url=...`; web keeps a new-tab anchor. Used in
  WatchPage description links, ExternalPage "open original" (native opens
  `/browser?url=...` overlay, not the same page), Settings source link,
  WhyClean sources, Spiritual source links. Settings link/background copy
  updated TR+EN (`settings.backgroundPlayDescription`,
  `settings.linkHandlerDescription`, `settings.linkHandlerNote`).
- **`/browser` + `InAppBrowserActivity`**: `BrowserPage.tsx` launches the
  non-exported overlay via `openInAppBrowser` with current NISBET palette CSS
  vars and localized labels, returns to the previous page on close, and has
  invalid / web-only / launch-failure states (retry + system-browser fallback).
  The Activity is a programmatic NISBET-themed WebView overlay (48dp back and
  close, title, 2dp progress, retry error view, safe insets incl. cutout/IME),
  allows only http/https loads, forwards mailto/tel/sms/geo to external apps,
  blocks file/content/intent/javascript schemes, cancels SSL errors, pauses
  media on pause, destroys WebView cleanly. `AndroidManifest.xml` registers it
  and adds `m.instagram.com` to the intent-filter hosts. New `links.test.ts`
  (6 tests) covers contentTarget/inAppTarget; registered in web `test` script.
  **Note**: links tapped inside other apps still depend on Android verified
  App Links and the other app/browser's "Open links in apps" — no
  AccessibilityService interception.
- **Verified here**: `pnpm typecheck`; `pnpm test` (web 40 incl. links,
  shared 21, kids 10, telemetry 7); `biome check apps/web/src apps/server/src
  packages/shared/src` (107 files); web build + `scripts/smoke.sh`; `cap sync
  android`; `./gradlew :app:testStandardDebugUnitTest
  :app:assembleStandardDebug -Dorg.gradle.jvmargs=-Xmx1024m` (29+ Android unit
  tests incl. PlaybackStateTest; APK at
  `apps/android/android/app/build/outputs/apk/standard/debug/app-debug.apk`,
  verified to embed `assets/public/assets/index-CvFFkxMJ.js`). Local preview
  `http://127.0.0.1:8787/` serves the rebuilt web bundle. Race-hardened APK
  rebuilt 2026-12-26 (38 Android unit tests, no device attached that day;
  logcat markers `MainActivity` "handing off to native audio" and
  `PlaybackService` "native audio preparing/started" if a phone trace is
  needed).
- **Phone test steps**: (1) play a video → Home (PiP appears) → tap PiP X while
  playing: audio should continue, notification shows Pause + Durdur (Stop),
  lock-screen/headset controls work, Stop ends audio and removes notification;
  screen off/reopen via notification works; (2) repeat but pause first then X:
  playback stops and app closes, no lingering notification; (3) open a video
  description with links, Settings source link, WhyClean/Spiritual sources:
  YouTube/playlist links open in-app screens, TikTok/Instagram single posts
  open the clean post page ("Orijinal gönderiyi aç" opens the overlay), other
  sites open the in-app browser with back/close/retry; (4) links tapped in
  Firefox/Instagram/TikTok are OS-controlled; check Settings → Link settings.
- **Not yet done for 0.1.7**: signed live web bundle + update manifest/canary
  automation, Today/Words/site redesigns, release cut (bump 0.1.7 /
  versionCode 8, build/publish, update version strings in privacy page),
  worker deploy + D1 migration. `.github/workflows/*` still cannot be pushed;
  staged copy at `docs/ci/android.yml`.

## 0.1.7 in progress — first-run username onboarding + private admin panel (2026-12-26)

- Landed on `main` (version still 0.1.6 / versionCode 7; release cut is a
  later session). Third 0.1.7 slice, after hybrid extraction (`d92d71e`) and
  Android runtime fixes (`684891d`).
- **First-run username onboarding**: new `lib/username.ts` stores
  `murakebe-username` `{ version, asked, name }` (normalised: controls removed,
  whitespace collapsed, max 32 code points) and `UsernameOnboarding.tsx` is a
  one-time `<dialog class="username-dialog">` mounted in `App` (hidden in Kids
  edition). It has no "optional" label and never blocks: empty field shows
  "Continue" (or "Devam et"), typing shows "Skip" + "Save and continue",
  Escape/backdrop/close all mark `asked: true` forever. TR/EN copy in
  `onboarding.*`; NISBET chamfered `.nisbet-modal`, safe-area-fit, 44px touch
  buttons/input. First-launch telemetry ping is delayed in `App` until
  `username.asked`, so the chosen name travels with the first ping.
- **Telemetry payload**: `telemetryPayload()` adds `username` only when the
  counter is enabled AND a non-empty name is stored; `sendPingIfDue` is
  unchanged otherwise. Settings Privacy preview shows the username only while
  it would be sent; copy updated (`settings.telemetryDescription`,
  `telemetryPayloadNote`, `telemetryResetNote/Done`). `resetInstallId()` now
  also clears the saved name (keeps `asked: true`) so a "new install" does not
  keep sending the old display name. Privacy docs updated in `PRIVACY.md`,
  `README.md`, `README.tr.md`, `docs/privacy.html` (TR/EN).
- **Private owner panel** (`apps/telemetry/src/index.js`): `POST /v1/ping`
  accepts optional `username` (validated server-side: string, no C0/C1
  controls, max 32 code points, trimmed/collapsed; rejects bad types/length
  with `bad_username`), stored in new nullable `pings.username`; same-day
  upsert fills the name once known (`COALESCE(username, excluded.username)`)
  while preserving the day's first row. New aggregates: `totals.named`
  (distinct named installs, 30d) and `usernames` (name + distinct installs,
  30d, max 100). `/admin` is a server-rendered NISBET-style panel (no JS,
  restrictive CSP, inline CSS only): login with `ADMIN_PASSWORD` (min 12
  chars) verified in constant time over SHA-256 hashes, signed session cookie
  `murakebe_admin=<exp>.<hmac>` (HMAC-SHA256 via `SESSION_SECRET` min 16
  chars; `HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`, `Secure` on
  https), 12h expiry, `POST /admin/logout` clears it, fail-closed 503 page
  when secrets are missing. `/admin` shows cards, daily bars, Countries,
  Usernames, Platforms, Versions, Languages tables (all HTML-escaped) and a
  JSON link. **Query tokens removed everywhere**: `/v1/stats` accepts only
  the admin cookie or `Authorization: Bearer STATS_TOKEN` (header only);
  legacy `/stats` redirects 302 to `/admin`; `GET /admin/login` redirects to
  `/admin`. New tests `apps/telemetry/src/worker.test.js` (7 pass) plus
  `apps/telemetry/package.json` (`pnpm test` now runs it).
- **Schema/migration**: `schema.sql` adds nullable `username TEXT` + index
  `idx_pings_username (day, username)`; existing D1 databases need
  `apps/telemetry/migrations/0002-username.sql` (`ALTER TABLE ...` + index)
  before deploying this Worker. `wrangler.toml` secret comments updated.
  Deployment (not done here; no wrangler/Credentials in this environment):
  run migration, `wrangler secret put ADMIN_PASSWORD` and `SESSION_SECRET`
  (optional `STATS_TOKEN`), then `wrangler deploy`; panel at `/admin`. Old
  0.1.6 worker + new client is compatible (unknown JSON field ignored, body
  stays under 512 bytes).
- **Verified here**: `pnpm typecheck`; `pnpm test` (web 34 + kids + telemetry
  7); `biome check apps/web/src apps/web/package.json apps/telemetry` (92
  files clean); web build; `scripts/smoke.sh`. Electron probes (fresh session,
  telemetry network stubbed in preload to capture the body): first-launch
  dialog open, no "optional/opsiyonel" word, 44px buttons; empty Continue
  stores `{asked:true,name:''}`, first ping body has no `username`, reload
  never prompts and sends no second ping; typing shows Skip + Save, save
  stores `Deniz` and first ping carries `"username":"Deniz"`, reload never
  prompts; Settings preview shows username only with counter On, hides it
  Off, reset clears name and keeps asked; TR 320px (safe insets 32/20/8/8)
  dialog within viewport, no overflow, Escape dismisses once.
- **Not yet done for 0.1.7**: signed live web bundle + update manifest/canary
  automation, Today/Words/site redesigns, release cut (bump 0.1.7 /
  versionCode 8, build/publish, update version strings in privacy page),
  worker deploy + D1 migration, Cloudflare Access optional later if a custom
  domain exists (current password+cookie gate stands alone). Real Android
  device test still pending for both earlier slices and the new onboarding.
  `.github/workflows/*` still cannot be pushed; staged copy at
  `docs/ci/android.yml`.

## 0.1.7 in progress — Android runtime fixes slice (2026-12-26)

- Landed on `main` (version still 0.1.6 / versionCode 7; release cut is a
  later session). This is the second 0.1.7 slice, after hybrid extraction
  (`d92d71e`).
- **Safe areas / layout**: removed `@capacitor/status-bar` (package + lockfile
  - generated Gradle/JSON) and switched to Capacitor 9 `SystemBars`
    (`style: 'DARK'`, `hidden: false`, `insetsHandling: 'css'`,
    `initialViewportFitValueHint: 'cover'`); `syncStatusBar` uses
    `SystemBars.setStyle` and still follows Mürekkep/Aharî. `index.css` derives
    `--safe-top/right/bottom/left` from the injected `--safe-area-inset-*` with
    `env()` fallback; body pads side cutouts and (mobile) `64px + safe-bottom`;
    header is `60px + safe-top`, bottom nav `56px + safe-bottom` with safe side
    padding; touch chips grow (`height:auto; min-height:44px`). `PageShell`
    content grid is `minmax(0, 1fr)`; Settings/ParentPanel/UpdateRow grids use
    `minmax(0, 1fr)`; `.nisbet-field`/`.nisbet-input` have `min-width:0`;
    desktop Settings rows wrap; long settings labels/descriptions wrap. Fixes
    the clipped Settings/ParentPanel forms on 320px phones (previously 304px
    wide inside a 220px column).
- **Native fullscreen**: `MainActivity.setFullscreen(active, orientation)`
  via `WindowInsetsControllerCompat` (hide/show system bars, transient swipe,
  `SENSOR_LANDSCAPE` default, `SENSOR_PORTRAIT` on rotate; `UNSPECIFIED` on
  exit). Player root becomes a fixed `100dvh` full-viewport layer with clip
  removed; back button exits fullscreen first; leaving the player restores
  bars/orientation; JS mirrors `nativeFs`. Touch tap on the video toggles
  controls only (never pauses); mouse single click still play/pause, double
  click fullscreen; `.player-ctl-btn` and seek bar are 44px on touch; mobile
  `.player-settings` is a bottom sheet (fixed, full width, chamfer top, safe
  padding, 52px rows/15px text, scrollable submenu, 44px back) with a
  viewport backdrop that closes it; body scroll is locked under the sheet.
- **Description links/timestamps**: new pure tokenizer `lib/description.ts`
  (+ `description.test.ts` added to the web test script): plain text, only
  `http(s)` URLs as links, `m:ss`/`h:mm:ss` timestamps (not inside URLs or
  glued to words), trailing punctuation/bracket trimming. `WatchPage` renders
  text-only tokens (no HTML), anchors open externally via the new
  `openExternal(uint)` plugin call on Android (fallback `window.open`) with
  `target=_blank rel=noopener noreferrer` on web; timestamps send a
  `seekRequest` to `Player` (waits for metadata) and to `AdPlayer` (seeks the
  YouTube embed when ready); 44px touch hit area via `::after`.
- **PiP**: `MainActivity.onUserLeaveHint` enters PiP when video playback is
  active, using the reported video aspect (`PlaybackState.videoWidth/Height`,
  ratio clamped 0.42–2.38, 16:9 fallback); never in music mode. Native
  `pipChanged` events drive `inPip` in `WatchPage` + `Player`; `html.pip-active`
  zeros body padding/overflow/background, WatchPage hides header, pattern,
  metadata/description/end matter, and a clean Player fills the viewport with
  no chrome or overlays (only the video). Background playback defaults ON on
  Android; if the user turns it OFF, leaving the app now pauses video via
  `appStateChange` (no ghost audio).
- **Music mode**: optional Settings/player-menu toggle (`settings.musicMode`).
  `PlaybackService` is a foreground `mediaPlayback` service with a MediaStyle
  notification on channel `playback` (id 4101) and a platform `MediaSession`
  (play/pause/toggle/seek/stop callbacks + media-button keys); JS receives
  `mediaCommand` events. Unplugging headphones pauses; wake lock is held only
  while playing; video keeps screen on only outside music mode. Paused
  music-mode sessions stay resumable from lock screen/notification; ending,
  leaving the player, or swiping the task from recents (`onTaskRemoved` plus
  `MainActivity.onDestroy` when finishing) stops playback and clears the
  session/notification/wakelock. Android 13+ `POST_NOTIFICATIONS` is requested
  once when playback starts (already declared in the manifest).
- **Verified here**: `pnpm typecheck`, web tests 30 pass, `biome check` on
  `apps/web/src` + `capacitor.config.ts` (85 files clean), web build,
  `cap sync android` (only `@capacitor/app` remains), Gradle
  `testStandardDebugUnitTest` + `assembleStandardDebug` (debug APK 62 MB),
  `scripts/smoke.sh` (health/search/index/asset OK). Electron probes (390 and
  320 CSS px, injected safe-area vars, TR/EN, all routes): no overflow on any
  route including Settings/ParentPanel at 320px; header/nav clear safe areas;
  touch tap hides/shows chrome without pausing while mouse click still
  toggles play; timestamp seek lands at 1:23 (paused player unchanged after
  tap); fullscreen/PiP CSS layers fill the viewport; bottom sheet fits with
  52px rows/44px back and closes from backdrop; description renders one URL
  anchor and one timestamp, strips injected HTML (`xss` undefined).
- **Not verified on real Android hardware** (no working emulator here):
  SystemBars inset injection on WebView ≥140 vs older, native fullscreen
  orientation/bars, PiP transition (including PiP from fullscreen), media
  session/notification/lockscreen/headset controls, POST_NOTIFICATIONS
  dialog, screen-off playback, recents-swipe stop, and yt-dlp runtime. Device
  test checklist: rotate/enter fullscreen, press Home (PiP should show only
  video), toggle Music mode + screen off + notification/lockscreen/headset
  buttons, swipe from recents (must stop), Settings/Forms at narrow width and
  large system font.
- **Next 0.1.7 sessions**: signed live web bundle + update manifest/canary
  automation (design approved, not implemented), first-launch username
  onboarding, private admin panel (owner-only; auth design chosen: Cloudflare
  Access if domain, otherwise worker strong-password + HttpOnly session),
  Today/Words/site redesigns, bump to 0.1.7 (versionCode 8), release cut.
  `.github/workflows/*` still cannot be pushed with the current token; staged
  copy stays at `docs/ci/android.yml`. Panel deploy also needs domain/auth
  decision; Today/Words data source undecided; Windows `.exe` not runtime
  tested by design.

## 0.1.7 in progress — hybrid fallback extraction slice (2026-12-26)

- Android side of the approved resilience architecture has landed on `main`
  (uncommitted at time of writing, version still 0.1.6; release cut is a later
  session):
  - **NewPipeExtractor stays primary**, **yt-dlp is the automatic fallback**
    (`Extractors.withFallback` in `Extractors.kt`). A circuit breaker records
    non-"video is gone" primary failures; after 2 it skips NewPipe for 10
    minutes (probing it again only if yt-dlp also fails), and `onEngineUpdated`
    resets it. Metadata (`video()`), streams (`resolve`/`video`/manifest/
    downloads all route through `extract`) and subtitles now all fall back.
  - **yt-dlp fallback engine** (`YtDlpEngine.kt` + `MurakebeApplication.kt`):
    `io.github.junkfood02.youtubedl-android:library:0.18.1` bundles Python +
    QuickJS inside the APK (GPL-3.0, Maven Central; no ffmpeg/aria2c modules —
    ffmpeg-kit-audio stays). `install()` warms the runtime on a background
    thread at process start; `info(id)` runs `--dump-single-json --no-playlist
    --socket-timeout 20 --retries 2` against `youtube.com/watch?v=<id>` with a
    75 s watchdog and a 10-minute cache; errors are classified into the
    existing `not_found` / `stream_blocked` / 502 codes. Only the yt-dlp zipapp
    (with its `yt_dlp_ejs` scripts) updates: a delayed daily `updateYoutubeDL`
    (STABLE) plus manual update, with the bundled version read via
    `--version` (the library only records versions in prefs after updating).
    `-J` is run without a `-f` selector so "Requested format not available"
    cannot be misreported. Format/audio/subtitle selection ports
    `apps/server/src/stream.ts` (mp4 avc1 ≤1080p, m4a mp4a audio by language
    with original first, progressive 22/18, vtt→json3 captions excluding
    `live_chat`/`*-orig`/HLS).
  - **Loopback API** (`MurakebeServer.kt`): `GET /api/tools` returns
    `{ytDlp, ffmpeg}` (Android version read via `BuildConfig.VERSION_NAME` in
    health, `ytDlp` non-blocking on first-run unpack), `POST
    /api/tools/ytdlp/update` returns `{before, after, updated, message}` and
    `Access-Control-Allow-Methods` includes POST. Web Settings now shows the
    Tools section (version + Update button + ffmpeg ready) on Android too.
  - **ID-only ad fallback** (`AdPlayer.tsx`, `WatchPage.tsx`): `AdPlayer` now
    only needs `videoId` (+ optional duration), so "Reklamlı izle" works when
    metadata extraction fails. On metadata error (`mode === 'ask'`) the error
    screen offers Try again + "Reklamlı izle" (hint text); the `notFound`
    screen adds "Reklamlı izle" next to "back to niche"; an ad-embed failure
    without metadata returns to the error offer instead of a dead end. The
    filtered branch still blocks ads (a blocked video never gets an ad path).
  - Manifest: `android:name=".MurakebeApplication"`,
    `android:extractNativeLibs="true"`; Gradle: `abiFilters 'arm64-v8a',
    'x86_64'` and `packaging.jniLibs.useLegacyPackaging = true` (same two ABIs
    as 0.1.6; `libpython.zip.so` ppc size 14.3 MB per ABI). Debug APK measured
    62 MB (version 0.1.6 debug had ~50 MB); release size not yet measured.
  - Verified: `./gradlew :app:compileStandardDebugKotlin`, Android unit tests
    (`testStandardDebugUnitTest` passed), `:app:assembleStandardDebug` (debug
    APK: only arm64-v8a + x86_64 libs, `res/raw/ytdlp` 3.17 MB, `libqjs.so`
    896 KB, `libpython.zip.so` 14.3 MB each), `pnpm typecheck`, web tests (23
    pass), `biome check` on changed files, `pnpm --filter @murakebe/web build`,
    `bash scripts/smoke.sh` (server health shows yt-dlp version).
  - **Not verified on real Android hardware** (no emulator here): yt-dlp
    `--version` parsing, first-run unpack, background download of the update
    asset, and network extraction all need a phone test. Quick check on device:
    open Settings → Tools (version non-empty, Update reports already current),
    then play a video (NewPipe path), and force a failure only if needed by
    reading logcat tags `YtDlpEngine` / `Extractors`.
- Next single task (0.1.7): the user-reported Android runtime fixes in order —
  layout/safe-area overlap with status/nav bars and clipped Settings cards /
  bottom nav (narrow screens + large font scale); fullscreen (default landscape
  plus portrait option, immersive bars, single tap toggles controls only, never
  pauses; play/pause only button/keyboard; mobile player settings as a large
  touch-friendly sheet); description link/timestamp safety; then PiP mini
  player (video only, no GUI, working ID-only ad fallback) and native/background
  music mode (audio-only, screen-off, lockscreen/headset/notification controls,
  stops when task is swiped). After those: signed live web bundle + app update
  manifest/canary automation, first-launch username onboarding, private admin
  panel (auth TBD), Today/Words/site redesigns, 0.1.7 release + handoff.
- Decisions added to `docs/decisions.md`: hybrid Android extraction stack
  (NewPipe primary + in-APK Python/QuickJS yt-dlp auto-updatable fallback +
  ID-only ad iframe last resort) and accepted APK size growth (~+18–20 MB for
  both ABIs) per the user's explicit approval.

## NISBET rebuild — merged to `main`, 0.1.6 (2026-12-26)

- Rebuilt web/desktop/Android UI and GitHub Pages site in NISBET v1.1
  (Mürekkep dark default + Aharî light) on `feature/nisbet`; merged to `main`
  (`7cb26ae`) and released as 0.1.6 on 2026-12-26. Promo posters remain out
  of scope.
- 0.1.6 built locally on 2026-12-26 (all artifacts versionCode 7 /
  versionName 0.1.6, signed with the `murakebe` release key):
  - `murakebe.apk` `869e5d5798aa499e861cfd8c36deb5aa249bb65e54a486b720d41710f0d0926c`
  - `Murakebe.AppImage` `2fa4cd81a841db549ec56153a44f7fef90cf7dd45da967c05024b63604ea9ee8`
  - `Murakebe.deb` `d963a7c083245e0479d3ff658af381d07a7c47e45d0cfa727dcaa9f8d9580af9`
  - `Murakebe.exe` `7bf4eaa34f4125e88b07af7cce54afd52171123e9d7d29702745af3e1842e3ae`
    Before publishing: AppImage launched and `/api/health` returned 0.1.6,
    `/` returned 200 with theme-color `#090E17`; APK badging shows versionCode
    7 / versionName 0.1.6, signed with the `murakebe` certificate
    (`07776dce…`), bundled `capacitor.config.json` background `#090E17`; deb
    metadata Version 0.1.6. `.exe` not runtime-tested (Wine limitation).
- 0.1.6 published on GitHub as
  <https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.6> (Latest,
  tag `v0.1.6` on `main` `88b4bea`, assets `murakebe.apk`,
  `Murakebe.AppImage`, `Murakebe.deb`, `Murakebe.exe`, `SHA256SUMS.txt`).
  All five `releases/latest/download/...` URLs return HTTP 200; downloaded
  `murakebe.apk`, `Murakebe.AppImage` and `Murakebe.deb` hashes match
  `SHA256SUMS.txt` (`.exe` verified by release asset size/HEAD only — download
  timed out). GitHub Pages (<https://subhan-mammadli.github.io/murakebe/>)
  serves the rebuilt `docs/`: `/`, `/privacy.html`, `/nisbet.css`,
  `/favicon.svg`, `/icon-512.png`, and fonts return HTTP 200; index has
  `data-theme="murekkep"`, `#090E17`, `nisbet.css` and the theme/lang toggles.
- Approved so far: foundation (theme tokens, Inter/Plus Jakarta/JetBrains Mono/
  Amiri/IBM Plex Arabic fonts, official SVG logo, Chamfer/Octagon primitives),
  shell, Home, Search/Results, Settings AppearanceRow, and the first Watch/Player
  pass (`1b750e9`).
- Watch/Player UX fix pass (this commit): two-level YouTube-style settings menu
  (rows with current values → submenu with back header; selection returns to
  main, panel stays open; Escape back/closes; arrows navigate; focus enters menu
  and returns to gear), playback speed 0.5–2x, web PiP button, click/double-click
  fixed (180ms single click, one fullscreen toggle), controls stay visible while
  pointer hovers or menu is open, 20px seek hit area with clamped time tooltip,
  custom 45°-diamond volume slider 88×32 with 4px track, mute memory and
  `localStorage` `murakebe-volume` persistence, unified `.dl-group` download
  control (frame 40px, menu-only start, cancel, up/down placement, selected check
  always visible, status panel bounded, done state no longer restarts download),
  playback choice cards equal height 84px with hover/focus, watch-mode segmented
  switch (`.watch-mode__switch` fieldset, aria-pressed), thin loader bar in
  loading states, ShareButton copied feedback visible on mobile + aria-live,
  resume position/play state preserved across stream/audio/quality switches.
- Audits (Electron, 1440×1000 and 390×844, both themes): horizontal overflow 0,
  non-zero radii 0, choice cards 84px both, settings panel 296px wide inside
  viewport, subtitles submenu scrolls 160 tracks, speed 1.5x applies, seek tip
  works at 20px hit height, volume 88×32 stores 0.75 and mute restores it,
  download menu 224×409 flips up at 390px and is in viewport, `k` toggles play.
  Not verified on real Android hardware (emulator crashes on this machine).
- Search results rebuild (all 18 reported flaws + missing search features):
  - Web/shared/server: duration filter (short <4 min, medium 4–20, long >20)
    on videos only, enforced locally on every page including continuations;
    playlist search mode + `/api/playlists` (continuation pages deduped, 19→36
    unique on "lofi"); date/duration preserved in URL across modes, date chip
    disabled with visible hint on channels/playlists; ARIA tabs with full
    keyboard nav; filter-aware empty state (Clear filters + actionable
    suggestion chips), local recent searches (`murakebe-recent-searches`,
    newest first, case-insensitive dedupe, max 8, clearable); layered result
    cards with warm-gold hover / turquoise `:focus-visible`; header clear and
    empty submit go home; scroll position saved per history entry and restored
    on back/forward, new query resets to top instantly.
  - Android parity: `Extractors.search(..., when, duration)` filters locally
    with `whenCutoff`/`matchesDuration`; `Feed.SEARCH_PLAYLISTS`,
    `searchPlaylists`, `/api/playlists`, `remainingPlaylistSearchIds` +
    `ContentFilterTest` playlist filtering. `./gradlew
    :app:testStandardDebugUnitTest --offline -q` passes.
  - Verified in Electron 1440×1000 (viewport 1440×900) Mürekkep EN, Aharî EN,
    Aharî TR; 390×844 (client width 380) Mürekkep EN and Aharî TR:
    overflowX 0, 3-col video/playlist grid and 2-col channel grid desktop,
    1-col mobile, equal video/playlist card heights (357/354 desktop,
    322/318 mobile), 44px mobile tabs/chips/clear/menu/empty buttons, desktop
    menu aligned to trigger and inside viewport, hover gold / focus turquoise
    outer + tinted inner verified, real Tab `:focus-visible`, enter 0.2s
    kamish, menu 0.22s kamish, tab/chip/menu-item/card hover 0.16s kamish,
    reduced motion disables all of these. Contrast checked at rest both
    themes (all ≥4.5; min 5.14 dark, 5.58 light).
- Privacy pass (`a6eaa62`): recent-search UI/state/storage removed; legacy
  `murakebe-recent-searches` and search result cache keys purged on startup via
  `purgeRetiredSearchHistory()`; search results/queries are never kept in
  memory or storage. Only watch history remains. Search state resets on reload
  and the recent-searches section is gone.
- Pages pass in NISBET (this commit): Tasks/Routines, Notes, Words, Spiritual
  (defects only), Settings, SettingsHero, UpdateRow, ParentPanel and shared
  `PageShell`/`format.ts`/`Ornament.StarDivider`.
  - Tasks: add with optional time, edit title/note/time in place, done toggle
    with undo notice, manual move within untimed groups (carried and plain
    groups keep order), delete with undo, done and past-days accordions with
    counts, routines with daily/weekday chips/interval (clamped 1–60), pause and
    resume, delete with undo; chip hit targets widened to 44px on mobile/coarse.
  - Notes: 1200ms debounce autosave (non-empty only), save on blur, explicit
    save, `beforeunload` dirty guard, char counter, status live region, remove
    with undo, earlier notes expand with persistent `aria-controls` region.
  - Words: add/validate/duplicate (Turkish and Arabic folding in
    `normalizeWordText`), limit notice, search filter with empty state, review
    queue oldest-first with `REVIEW_LIMIT=8` + show all, meaning/example shown,
    mark reviewed with undo, remove with undo, Arabic RTL/Amiri rendering.
  - Spiritual: fixed 3-line clamp measurement/expand, ARIA tablist/tabpanel with
    roving tabindex + arrows/Home/End, localised dates, refresh error/success
    feedback with saved copy kept, repeat badge, source link with safe rel, full
    Arabic RTL display; no new feature scope.
  - Settings: NISBET PageShell + section Panels with fieldset chips for
    language/theme/playback, password show/hide, preview search kept memory-only,
    inline telemetry reset confirm + done notice, update row, Tools hidden on
    Android, ParentPanel setup length/mismatch errors, add/duplicate/remove rules,
    lock/unlock with immediate re-render (lock revision in `lib/blocking.ts`),
    preview without writing search history.
  - Shared: `PageShell`/`Panel`/`SectionTitle`/`StatusBar`/`PageFooterNote`,
    date helpers, inline NISBET StarDivider; fixed dark-theme low contrast for
    gold badges and inactive chips; standalone source link 44px on mobile;
    fixed duplicate bad `aria-controls` references in Notes.
  - Verified in Electron across 320/390/768/1024/1440 widths, both themes,
    TR/EN: horizontal overflow 0, no rounded/clipped-border/inset issues, no
    legacy classes, zero low-contrast text, mobile touch targets >=44px; state
    audits cover Task accordions/weekday/interval, Notes expanded, Words
    expanded/error, Spiritual expanded, Settings details/parent unlocked+locked.
    `biome check .` clean (0 warnings after CSS ordering fix), web tests 23 pass,
    typecheck/build pass; server 8787 rebuilt and returns 200.
- Home pass (this commit, 11 audit fixes + accepted features):
  - Fixes: latest note picked by max `updatedAt` and latest word by max
    `addedAt` (not array order); note date localised with `formatLongDate`;
    Arabic styling detected separately for term and meaning (`isArabicText`),
    so Latin term + Arabic meaning keeps the term LTR/Plus Jakarta and renders
    only the meaning RTL/Amiri; Today card shows the empty-today message when
    only past tasks exist instead of "all done"; percent labels via
    `Intl.NumberFormat`; hero overline/accent moved to TR/EN i18n keys; chips
    `fieldset` group labelled with `home.suggestionEyebrow`; sticky floating
    header transitions to opaque elevated surface + divider on scroll;
    search input fills its 48/56px box (46/54px hit height); header `kbd`
    contrast now 9.66 dark / 10.26 light; language button/brand meet 44px on
    mobile/coarse pointer.
  - Accepted features: each revak card has a stretched `home-card-overlay`
    link (whole-card pointer click; nested quick-add/next-done/review controls
    remain above via `z-index:2` + pointer-events auto; visible CTA stays the
    keyboard link); Words "Tekrar et" shortcut appears when review words exist
    and deep-links to `/words?review=1`, which mounts with the review queue
    expanded and focuses `#words-review-title` (plus `scrollIntoView`); Today
    card quick-add task form (validates/trims, maxLength 160, refocuses input,
    add disabled while empty, state live region); "Mark next done" on the next
    task (timed first, then plain, then carried) with aria-label and undo via
    existing Tasks undo; calm motto footer using existing
    `home.footerLocal/footerFeed/footerNoise`; shortcuts dialog (`?` key
    opens, ignored inside editable fields; native `<dialog>` + `.nisbet-modal`
    double ring; title focused, Escape/backdrop/Close all close and return
    focus to trigger; lists `/`, `Ctrl/⌘ K`, `?`, `Esc`, Space/K, arrows, M, F)
    with footer shortcut button (`aria-keyshortcuts="?"`).
  - Verified in Electron across 320/390/768/1024/1440 widths (plus short
    viewport 390×480 and 320×400 for dialog scroll), both themes, TR/EN and
    empty / oldDone / carried / rich / mixed seeds: overflowX 0, no rounded
    or clipped-border/inset issues, zero low-contrast text, mobile touch
    targets >=44px, equal 3-col desktop revak cards, 1-col mobile; whole-card
    overlay click navigates to `/notes` (and overlay/input hit tests pass);
    quick-add persists a task, updates live count and refocuses; mark-next-done
    marks timed task and advances; review shortcut expands review on Words;
    dialog opens via `?` and footer button, ignores input typing, closes via
    Escape/backdrop/Close with focus restored; header becomes opaque on scroll;
    oldDone/empty show "no tasks yet" message; carried shows carried next task.
    `biome check .` clean, typecheck, 23 web tests, production build and
    `scripts/smoke.sh` all pass; server 8787 serves fresh assets with HTTP 200.
- Remaining screens + shells + docs in NISBET (this commit):
  - Channel/Playlist/External, History/Why-clean rebuilt with canonical
    `.nisbet-*` controls/frames and shared primitives (Channel/Playlist keep
    their custom hero markup; History/Why-clean use `PageShell` with optional
    search slot; External uses local `ExternalShell`; PlaylistCard updated;
    LanguageMenu stale Tailwind classes replaced; spinner/loader use primitive
    tokens). `.dl-btn:focus-visible` background/colour swap; `.dl-group`
    height 46px on touch/mobile for a >=44px target.
  - Verified in Electron 1440×1000 and 390×844, both themes, TR/EN: channel
    tabs (click + ArrowRight) and empty/error states, block flow shows
    parent-password alert + settings link, history remove/cancel/clear/empty,
    why-clean, external caption toggle ARIA/controls, caption fallback and
    no-url empty state; all audits 0 overflow, 0 rounded/clipped-border/inset,
    0 low contrast, no dup IDs/bad ARIA refs, mobile targets >=44px.
  - Final all-route sweep after shell/icon/theme changes: `/`,
    `/results?q=lofi`, `/watch`, `/tasks`, `/notes`, `/words`, `/spiritual`,
    `/settings`, `/history`, `/why-clean`, channel, playlist, external at
    320/390/768/1024/1440 both themes and TR/EN; clean. The
    `.nisbet-chip--active` and `.nisbet-on-media` low-contrast hits were probe
    false positives from `::before { display:none }` layers; direct computed
    check shows #090E17/#EFEBDB on #14B8A6/#086055 teal fills. Watch channel
    link and description toggle raised to 44px.
  - Brand/shell: app-icon/app-icon-foreground/app-icon-maskable redrawn in
    NISBET (octagonal ink field, gold muqarnas mark, turquoise play) with
    `generate-icons.sh` now syncing web public, docs, desktop buildResources
    and Android mipmaps; Android vector launcher/splash/background, colors and
    styles use #090E17/#C5A862/#14B8A6; capacitor config (source + synced),
    desktop BrowserWindow backgroundColor and web manifest/index theme-color
    plus startup theme bootstrap (legacy theme ids mapped, `data-theme` set)
    moved to #090E17.
  - `docs/`: index.html and privacy.html rebuilt in NISBET with shared
    `docs/nisbet.css` (biome-ignored like nisbet.css), self-hosted Inter/Plus
    Jakarta Sans/JetBrains Mono/Amiri/IBM Plex Sans Arabic weights, octagonal
    brand header, TR/EN + theme toggles (persisted as
    `murakebe-site-lang`/`murakebe-site-theme`), early boot script, all
    original copy/links/privacy/telemetry content kept (version labels 0.1.6).
    Verified 1440/390/320 both themes/languages: fonts loaded, no overflow /
    rounding / clipping / inset / low contrast / dup IDs / bad ARIA; theme and
    language toggle flows persist and update meta theme-color.
  - Version bumped to 0.1.6 (all package.json, server VERSION, Android
    versionCode 7 / versionName 0.1.6, PRIVACY sample, desktop README, AGENTS).
    Promo posters (og 1200×630, poster-tall 1080×1350, tagline
    "Reklamsız · Hesapsız · Akış yok") remain out of scope.
- Next: promo posters only (og 1200×630, poster-tall 1080×1350, tagline poster),
  if separately requested.

## Status

- Reverted 2026-12-25 (`55995d9`, `d59d598`): the NISBET rebuild (`d510682`)
  and the site redesign before it (`85f91dd`) were reverted at the user's
  request. The tree is back to `82ae698`; do not re-apply that redesign
  without a new decision.
- README rewritten 2026-12-20 (`d6ae0ed`): "Why murakebe" now covers deep
  focus, boycott-supporting Muslims (reklamsız oynatma: no ad revenue goes to
  YouTube), GApps-free/old phones, weak computers (Lite, external fork) and
  parents (Kids); every feature has its own section; TR kept as a full
  translation.
- Background playback service landed 2026-12-20 (`4e48842`): a media
  foreground service keeps the WebView playing with the screen off or the app
  in the background, with a pause action in the notification; new permissions
  are `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and
  `POST_NOTIFICATIONS`. Swiping the task away still needs the native engine.
- PiP now hides everything but the video; tasks gained optional times, manual
  order and an always-visible home card; Notes and Words pages were added
  (`5ee0f5a`).
- Self-update landed 2026-12-20 (`a3924b6`): GitHub release check, Android APK
  download + system installer (one confirmation), `REQUEST_INSTALL_PACKAGES`.

## Status

- v0.1.5 published 2026-12-20:
  <https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.5> with
  `murakebe.apk`, `Murakebe.AppImage`, `Murakebe.deb`, `Murakebe.exe` +
  `SHA256SUMS.txt`. Latest-download URLs return 200 and the downloaded APK
  hash matches the sums file. The AppImage was launched before publishing
  (`/api/health` = 0.1.5, UI 200). APK hashes:
  `murakebe.apk` `1c24ba13dca5f220a0f1048d7978a6658ee0ec21956ffe9d8ac63580e9e937fb`,
  `Murakebe.AppImage` `75adebfee7e67b46e40bb28bd14c7691835fc28870e471e97b146bc8b9482877`,
  `Murakebe.deb` `1f8e59145d10d199ab6dd11fe3319c9513ea47ca7572696ae891c7f588bcf39e`,
  `Murakebe.exe` `0efd10fa6bdcdc8d46a7d8eca215959afbd17d52226cffba02e270fc6805dbe4`.
  The .exe needed `ELECTRON_BUILDER_COMPRESSION_LEVEL=5` (known 7.6 GB
  machine limit).
- 0.1.5 built locally on 2026-12-20 (committed as `9591686`): PiP/background
  play, the long-media-read fix, the playlist/history ornament pass and the
  Instagram link hint. All artifacts were rebuilt with `versionCode 6` /
  `versionName 0.1.5`.
- Background playback + PiP landed 2026-12-20 (unreleased after v0.1.4):
  `MainActivity.onUserLeaveHint` enters picture-in-picture while the web
  player reports active playback, `supportsPictureInPicture` is in the
  manifest (still one `INTERNET` permission), `FLAG_KEEP_SCREEN_ON` is set
  while playing, and the player hides its chrome in PiP. A new Settings →
  Playback toggle ("Background play") controls it (on by default on Android).
  Verified: web typecheck/tests/build, Android unit tests + both release
  APKs, biome; PiP itself needs a real phone (the emulator crashes here).
  True screen-off audio would need a media foreground service
  (`WAKE_LOCK`/`FOREGROUND_SERVICE` permissions), deferred until a device
  test shows it is necessary.
- Settings → Links now explains that Android 12+ may hand Instagram links to
  the browser first and points at Firefox's "Open links in apps".

- v0.1.4 published 2026-12-19:
  <https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.4> with
  `murakebe.apk`, `Murakebe.AppImage`, `Murakebe.deb`, `Murakebe.exe` +
  `SHA256SUMS.txt` (all five latest-download URLs return 200, and the
  downloaded APK hash matches `SHA256SUMS.txt`). Pushed as
  `5a31f06..8e31a4a` on `main`. The AppImage was launched before publishing:
  `/api/health` = 0.1.4, UI and search worked. The APK and .exe are built but
  not runtime-tested in this round.
- 0.1.4 artifacts (built locally 2026-12-19): `murakebe.apk` (standard
  release, versionCode 5, versionName 0.1.4) SHA-256
  `cd16a62444171613d75485c37124c0bf47d0bb30185c804ce1fbe48d38d36be6`;
  `Murakebe.AppImage` `833c8278171c3088af3adbcc64369895217a067025f745fe3a2340f352951629`;
  `Murakebe.deb` (Version 0.1.4) `00b253c67897cbbdacce39f0babe92198b85b9544bbe15b1b68cc0713860b323`;
  `Murakebe.exe` `dce9f37e2b4d9f7c726759de67872eb55cc0153515ec784b9ae671969e0240bd`.
  Kids: `murakebe-kids-debug.apk` / `murakebe-kids.apk` (needs
  `MURAKABE_KIDS_API_URL` and the deployed Worker).
- Search upload-date filter, description cleanup, TikTok/Instagram watch
  layout and native external downloads landed 2026-12-19:
  - `SearchWhenSchema` (`any|hour|today|week|month|year`) in
    `packages/shared`; `/api/search?...&when=` maps to youtubei.js
    `upload_date` (`hour` uses YouTube's narrowest bucket, Today); the
    yt-dlp fallback never silently ignores a date filter (it returns an empty
    list instead of wrong results). Web: `SearchWhenButton` on Results, `when`
    in the URL, reset on every new search.
  - `cleanDescription` (`packages/shared/src/description.ts`, tested) turns
    `<br>`/block tags into line breaks, strips tags and decodes common
    entities once; used by the server (video/channel/playlist/external) and
    mirrored in `Description.kt` for Android.
  - `ExternalInfoSchema.description` added; the server extracts it with
    yt-dlp, filters on it, and the external download route resolves metadata
    first when rules exist. `ExternalPage` now has the watch-page layout
    (title, uploader, player, share, MP4/MP3 download, collapsible caption,
    original-post link); on Android the download runs through the new
    `downloadExternal` bridge + `AndroidDownloader.runExternal`.
    Verified: `pnpm typecheck`, `pnpm test` (shared 21, web 9, kids 10),
    `npx biome check .`, `pnpm --filter @murakebe/web build`,
    `bash scripts/smoke.sh`, Android `testStandardDebugUnitTest` +
    `testKidsDebugUnitTest` + both debug APKs. Live probe: `/api/video` has no
    `<br>`/entities; `when=week|today` returns filtered dates; continuation
    still pages.
- Today tasks/routines landed 2026-12-19: pure `tasks-core.ts` (local date
  keys, DST-safe day maths, routine schedules, carry-over, prune) with 6
  tests, local store `tasks.ts`, `/tasks` page (add/toggle/remove, routines with
  daily/weekdays/interval, pause/remove, past days), header link and a home
  summary card. Nothing is sent to the server or telemetry.
- Spiritual catalogue panel landed 2026-12-19: repo-managed
  `packages/shared/spiritual/catalog.json` validated by
  `SpiritualCatalogSchema` + tests (unique ids, hadiths must have a source),
  bundled as the offline fallback, refreshed from GitHub after local 04:00 once
  a day (conditional GET, ETag, 10 s timeout, last good copy on failure), and a
  `/spiritual` page (Dua/Zikir/Hadis tabs, Arabic RTL text, TR/EN). Opening an
  item is never reported.
- Audio language selector landed 2026-12-19: the server now groups yt-dlp's
  audio formats per language (original first, DRC excluded when a normal
  rendition exists), exposes `audioTracks`/`selectedAudio` in `StreamInfo`,
  and accepts `audio=<format id>` on `/api/stream/:id`, the DASH manifest,
  the media proxy and `/api/download/:id`. The player defaults to the original
  track and only shows the language row when there are 2+ tracks; the chosen
  track also drives MP4/MP3 downloads. Android's `Extractors` mirrors it with
  NewPipe `AudioTrackType`/`audioLocale`. Verified live on
  https://www.youtube.com/watch?v=plN7JMbadRg (23 languages): selecting
  Turkish gave manifest audio itag `140-10`, `/media?itag=140-10` returned
  206, and an MP3 download with `audio=140-10` produced a 57-minute 128 kbps
  file; `metadataDuration 3479 s` matched `ffprobe 3478.7 s`.
- v0.1.3 published: <https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.3>
  with `murakebe.apk`, `Murakebe.AppImage`, `Murakebe.deb`, `Murakebe.exe` +
  `SHA256SUMS.txt`. This release ships the keyword filter (desktop + Android).
  All latest-download URLs return 200 and the downloaded `murakebe.apk` hash
  matches `SHA256SUMS.txt`; the Pages site and privacy page show v0.1.3.
  APK: 51 MB, `versionCode 4`, `versionName 0.1.3`, `minSdk 26`, signed with
  the `murakebe` release key (cert SHA-256 `07:77:6D:CE:…:B5`). AppImage boot
  check: `/api/health` = 0.1.3, UI + hashed asset 200, normal search 20
  results, blocked search header filtered, blocked video/stream/download
  returned 403 `filtered` before extraction, CORS preflight allows the
  header. `.deb` metadata reports 0.1.3; `.exe` built but not runtime-tested.
- Previous v0.1.2 published: <https://github.com/subhan-mammadli/murakebe/releases/tag/v0.1.2>
  with `murakebe.apk`, `Murakebe.AppImage`, `Murakebe.deb`, `Murakebe.exe` +
  `SHA256SUMS.txt` (permanent names, latest-download URLs). That release
  carries the resilience fallbacks (roadmap #1). Latest URLs returned 200 and
  the downloaded APK hash matched; the Pages site showed v0.1.2.
- Site + README download tables cover 4 platforms. Telemetry counter: 2
  installs (1 windows, 1 android), all AZ. APK verified GMS-free:
  single `INTERNET` permission, `minSdk 26`, `versionCode 3`, signed with the
  `murakebe` release key (cert SHA-256 `07:77:6D:CE:…:B5`).
- This file + `AGENTS.md` + `scripts/smoke.sh` were added so a fresh session
  can continue without re-deriving context. Verify with `bash scripts/smoke.sh`.
- Resilience fallbacks (roadmap #1) done: clean-mode error screen offers
  "watch with ads", and `/api/search` retries through `yt-dlp ytsearch` when
  InnerTube fails. `yt-dlp -U` updates already run independently of releases
  (`/api/tools/ytdlp/update`, daily auto-update), so that optional part needed
  no new code.
- v0.1.2 checks: `pnpm typecheck`, `bash scripts/smoke.sh`, AppImage boot
  (`/api/health`, `/`, hashed asset, `/api/search` all 200), packaged
  `server.mjs` health = 0.1.2, APK signature + `aapt` badging, deb metadata.
  The Windows exe was built but not runtime-tested (same Wine limit as below).

- Keyword filter, first half landed 2026-12-16: `packages/shared/src/blocking.ts`
  (Turkish normalisation, quoted phrases, `-exceptions`, protected check, header
  codec) with 11 `node:test` cases, plus `apps/server/src/filter.ts` wired into
  search, video, stream, download, channel, playlist and external links. Rules
  arrive in `x-murakebe-blocked`; the server stores and logs nothing. Verified
  with curl: blocked video/stream/download return 403 before extraction.
- Keyword filter UI landed 2026-12-16: Settings → Parental filter
  (`components/ParentPanel.tsx`, `lib/blocking.ts`): PBKDF2-SHA256 (210k
  iterations, 16-byte salt, verifier only, no plaintext), 5-minute in-memory
  auto-lock, no recovery, preview via an unfiltered baseline search, protected
  terms refused, reset removes rules + password. `lib/api.ts` sends
  `x-murakebe-blocked` on every request; `DownloadButton` sends it too; history
  hides entries whose title/channel match; Watch shows the neutral filtered
  message without the ads fallback. Browser-verified with headless Chromium
  (setup, protected refusal, add rule, preview "Hides 19 of 20", lock/unlock,
  reload starts locked, history hiding, search request header decoded to
  `["lofi"]`); `pnpm --filter @murakebe/web build` green.
- Channel-level filtering + manual channel blocking landed 2026-12-16 (step 1
  of the parental-filter plan):
  `packages/shared/src/blocking.ts` adds `classifyChannel` (name/handle match,
  sample `matches >= 3 && ratio >= 0.30` or `total >= 2 && matches === total`,
  description match alone scrubs description, description + `matches >= 2 &&
  ratio >= 0.20` blocks channel), and
  `x-murakebe-blocked-channels` (base64url JSON array of channel ids, max 200,
  validated) with tests. `apps/server/src/filter.ts` caches raw channel
  profiles (10 min, concurrency 4, 8 s deadline, fail-open), scrubs matching
  descriptions, and applies channel classification/manual blocks on search,
  channel search, channel page/videos, playlist, video, stream, download.
  Web: Settings → Parental filter lists/removes blocked channels; channel page
  has a parent-password-gated "Block channel" control; history hides manual
  channel entries; `api.ts` and the Android download bridge send both headers.
  Android parity: `Blocking.kt` / `ContentFilter.kt` / `Extractors.kt` /
  `MurakebeServer.kt` / `MurakebePlugin.kt` mirror the rules and profile pool.
  Verified: `pnpm typecheck`, `pnpm test` (14), `pnpm build`,
  `bash scripts/smoke.sh`, `./gradlew testDebugUnitTest` (19),
  `./gradlew --offline assembleDebug`. Live probe with rule `Minecraft` +
  query `BoraLo`: `BoraLo Filmleri` (25/40 sample) blocked whole; matching
  titles removed; `Bora Kontaş` (1/75) stays; manual blocked-channel header
  removed `BoraLo Ailesi` results; `BoraLo` channel page lookup returned
  YouTube's transient 502 ("Bu kanal kullanılamıyor") so that profile failed
  open, as designed.
- Murakebe Kids backend + parent page landed 2026-12-17 (step 2 of the
  parental-filter plan; `apps/kids`): Cloudflare Worker + D1 schema
  (`wrangler.toml`, `schema.sql`), Google Identity Services ID-token
  verification with Web Crypto/JWKS (RS256, issuer, audience, expiry, verified
  email), HttpOnly session cookies (SHA-256 hashes in D1), parent family CRUD
  with protected-term validation shared from `@murakebe/shared`, one-time
  HMAC-hashed pairing codes (10 min, `PAIRING_SECRET`), device pairing with
  device-id + bearer token binding, fail-closed `401 device_unauthorized` for
  invalid/revoked/mismatched devices, and a static EN/TR parent panel
  (Google sign-in, rules editor, manual channels, pairing code + QR, device
  revoke). Privacy disclosure drafted in `docs/kids-privacy.md`.
  Verified: `pnpm --filter @murakebe/kids test` (10 tests incl. protected
  terms, pairing codes, same-origin and signed-JWT valid/invalid cases),
  `npx biome check apps/kids`, `wrangler deploy --dry-run` bundle, and a
  local `wrangler dev` + D1 smoke run (health/client/static, authorized
  family CRUD, protected refusal, same-origin rejection, pairing -> device
  config -> wrong-id/token 401 -> revoke 401, logout). Not yet deployed:
  needs a real D1 id, `PAIRING_SECRET`, Google OAuth client id/origin, and
  the real Google sign-in browser flow checked on the deployed origin.
- Murakebe Kids Android flavor landed 2026-12-19 (step 3 of the parental-filter
  plan): Gradle `standard`/`kids` flavors (`kids` has `applicationId`
  `io.github.subhanmammadli.murakebe.kids`, "Murakebe Kids" label, its own
  shield icon, `android:allowBackup="false"`, `murakebe-kids://pair?code=…`
  deep link); `Kids.kt` stores a random device id + bearer token in
  app-private SharedPreferences, fetches `/api/device/config` on launch
  (fail-closed lock on missing/revoked credentials or an unreachable server),
  pairs with an 8-character code, and feeds rules/channels into the existing
  Kotlin filter; the web layer gained a full-screen pairing/locked `KidsGate`,
  server-synced rules instead of the local parent panel, and hides local
  channel-blocking/telemetry in Kids mode. Verified:
  `./gradlew testStandardDebugUnitTest testKidsDebugUnitTest` (19 tests per
  flavor incl. 5 new `KidsTest`), `assembleStandardDebug` + `assembleKidsDebug`,
  `aapt2` badging (separate package, single `INTERNET` permission, label and
  pairing data scheme), `pnpm --filter @murakebe/web typecheck`, web build and
  `npx biome check apps/web`. Not verified on a device: this machine's
  emulator segfaults (low memory), and live pairing needs the deployed Worker.
- Step 3 output: `apps/android/android/app/build/outputs/apk/kids/debug/murakebe-kids-debug.apk`
  and `.../kids/release/murakebe-kids.apk` (both signed with the debug key
  until the release keystore is set; release also needs `MURAKABE_KIDS_API_URL`).
  The standard APK keeps its old `app-debug.apk` / `app-release.apk` names.
  Latest Kids build (after the audio/description changes) SHA-256
  `c25610d3fb9dcbd57e1f59a43bc41213b25505b37116cec5de523e169c4062cf` (debug)
  and `c62ba5ed4853a4484b6931c5f80b14ebdeeee60166916b302191ec4959fb79a6`
  (release, debug key).
- Device check 2026-12-19: a headless emulator boots with KVM on this machine
  but crashes under its memory load; the Kids APK installed successfully
  (`adb install`), yet the emulator died before the UI could be exercised.
  Device/browser UI verification is still pending on real hardware.
- Keyword filter Android parity landed 2026-12-16: `Blocking.kt` mirrors the
  shared filter engine (Turkish normalisation, phrases, `-exceptions`, header
  decoding) and `ContentFilter.kt` applies rules to the same JSON fields as
  `apps/server/src/filter.ts`. `MurakebeServer.kt` enforces
  `x-murakebe-blocked` on search, channel search, channel page/videos,
  playlist, video, stream (before resolve) and external info, returns 403
  `{"error":"filtered","message":"This content is filtered."}` without
  logging rules, and allows the header in CORS. `Extractors.kt` caches video
  metadata for 5 minutes so the stream gate reuses the video page fetch.
  Native downloads bypass `api.ts`, so `DownloadButton` passes
  `blockHeader` to the `Murakebe` plugin; `MurakebePlugin.kt` checks video
  metadata before `AndroidDownloader.run` and rejects with code `filtered`,
  which the UI maps to the localized `errors.filtered` message (metadata
  lookup failure fails open for downloads, as on desktop). Verified:
  `./gradlew testDebugUnitTest` (14 Kotlin tests: `BlockingTest`,
  `ContentFilterTest`), `./gradlew --offline assembleDebug`, `pnpm typecheck`,
  `pnpm test` (11), web build, `bash scripts/smoke.sh`.

## Next single task

1. **0.1.7 release cut — done** (see top section). Remaining owner-only:
   - Back up `~/.android-keys/murakebe-update.ed25519`, add
     `MURAKABE_UPDATE_KEY_BASE64` and the other CI secrets, and copy
     `docs/ci/*.yml` into `.github/workflows/` when a token with `workflow`
     scope is available.
   - Test the APK on a real phone: live web bundle manual check → next-launch
     apply → fallback on bad bundle; signed `latest.json` check and one-tap
     APK install (size/SHA-256); re-check PiP handoff, music mode, in-app
     browser, and first-run name prompt.
   - `release-artifacts/` holds the uploaded files; `node scripts/release.mjs
     --version 0.1.8 --publish --desktop --tag` is the next release flow.
2. **Kids Worker/APK — infra deployed; live pairing still needs Google
   OAuth client + device test** (see Infra section above): create the OAuth
   Web client with origin `https://murakebe-kids.murakebe.workers.dev`, set
   `GOOGLE_CLIENT_ID` in `apps/kids/wrangler.toml`, redeploy `apps/kids`,
   rebuild the Kids APK if the origin changes, and test on a phone: parent
   Google sign-in, rule save, pairing code/QR, device config, revoke → locked
   screen, app-data clear → locked screen. Add the Kids disclosure to the
   public site before releasing `murakebe-kids.apk`.
3. Lite (#3–#5) stays an external fork; do not implement it here.

## Blockers / known limits

- Kids Android flavor builds, but no device test was possible on this machine:
  the emulator segfaults under low memory. Live pairing also needs the Worker
  deployed (real D1 id, `GOOGLE_CLIENT_ID`, OAuth origin, `PAIRING_SECRET`) and
  the APK rebuilt with `MURAKABE_KIDS_API_URL`.
- Kids Worker is not deployed yet: `apps/kids/wrangler.toml` has a
  `REPLACE_WITH_D1_DATABASE_ID` placeholder and empty `GOOGLE_CLIENT_ID`;
  create D1, apply `schema.sql`, set `PAIRING_SECRET` and a Google OAuth Web
  client origin. The parent page's live Google sign-in flow cannot be
  exercised locally with a fake client id.
- Kids edition blocked keywords leave the device and are stored in D1; this
  is disclosed in `docs/kids-privacy.md` and the parent page, and must be
  added to public release copy before shipping the Kids APK. The main app's
  local-only claims stay valid for the main app only. The Kids APK stores only
  the device id + bearer token on the phone; rules are re-fetched on launch.
- Kids edition does not send the anonymous telemetry ping; its Settings hides
  the telemetry section.
- Kids pairing codes: 8 chars from a 32-char alphabet (40 bits), HMAC-hashed
  at rest, 10-minute TTL, single-use; per-code attempt counter exists but
  failed-code brute force is only bounded by entropy/TTL (no IP storage).
- Android parity for the keyword filter is done; the native download bridge
  forwards the header and maps `filtered` to the localized message. On both
  platforms a metadata lookup failure fails open for stream/download checks.
- Panel password guards the panel only. Rules are stored as plain words in
  localStorage so filtering works before unlock; anyone with devtools can read
  or edit them. Same class of speed bump as metadata-only filtering.
- Filtering is metadata-only. Stylised Unicode titles (for example mathematical
  bold "𝙻𝚘𝚏𝚒") bypass search filtering; the video/stream gate can still catch
  them through channel or description.
- The spec's "contains" rule rejects `Hacı Bektaş` because `hac` is protected.
  Person names are not on the list, but a name that embeds a protected term is
  still refused.
- `/api/download/external`, `/manifest.mpd`, `/media` and `/subtitles` are not
  filtered individually; the external-info and stream gates cover the normal
  paths.
- Fallback search (`yt-dlp ytsearch`) returns one page only, without publish
  dates or channel avatars, and cannot continue paging. It is a safety net,
  not a replacement for InnerTube search.
- `.github/workflows/*` cannot be pushed (token lacks `workflow` scope);
  staged copy at `docs/ci/android.yml`.
- Windows `ytDlp: null` cannot be verified under Wine (PyInstaller one-file
  rejects Wine). Real Windows is expected to work; Wine check = server up,
  UI loads, telemetry ping lands as windows.
- No legal Win7/Vista test machine here. Lite v0.1.0 ships as **beta**.
- Cloudflare token seen in chat logs — rotation recommended (valid to 2027-03-14).

## Decided (do not re-litigate)

- Name **Murakebe**, package `io.github.subhanmammadli.murakebe`.
  EN slogan "Between looking and seeing." / TR "Bakmak ile görmek arasında."
- Lite = C# / .NET Framework 4.8 WinForms + YoutubeExplode + LibVLCSharp,
  itag 18 (360p combined MP4) first, download as first-class.
  Base: Win7 SP1 32/64-bit, 8.1, 10, 11. XP out of scope, Vista experimental.
  Separate release, e.g. `lite-v0.1.0`, `MurakebeLite-…-win32.zip` / `-win64.zip`.
  Do not touch the main app for Lite. See `docs/decisions.md`.
- Keyword filter: one embedded protected list, everything else free text.
  Protected terms cannot be blocked; no built-in terrorism list, no
  ready-made "sect packs", no marketing copy about it. List lives in the
  repo (`packages/shared/blocking/protected.json`) with one README line.
  Person names (Mevlânâ, Yunus Emre, Hacı Bektaş) are NOT protected.
  Password: PBKDF2, auto-lock, no recovery. Blocked words never leave the device.
- Channel-level filter: metadata matching still filters individual content;
  a channel is blocked when its name/handle matches, its first-page sample
  meets `matches >= 3 && ratio >= 0.30` or `total >= 2 && matches === total`, or
  its description matches alongside `matches >= 2 && ratio >= 0.20`. A
  description-only match scrubs the description, never blocks the channel.
  Manual channel blocking covers metadata-invisible cases; the main app stays
  account-free and stateless (rules in
  `x-murakebe-blocked`, channel ids in `x-murakebe-blocked-channels`).
- Murakebe Kids is a separate account-dependent Android APK (separate
  `applicationId`, asset `murakebe-kids.apk`) with a Cloudflare Worker + D1
  backend and a Google-signed parent web page; QR/device pairing + device-ID
  binding + fail-closed after data clear. Kids app is join-only; blocked
  keywords there may leave the device and must be disclosed separately.
  The main app remains local-only/no-account and ad-free philosophy unchanged.
  Rejected: ADB/Device Owner setup, AppLock/Settings-page locking, screen
  pinning (too restrictive).
- Ads mode is a bridge, never the default. Never claim "no requests to
  Google": ads don't load and no profile is built; search/stream requests
  still go to Google. Offline downloaded files make zero requests.

## Measurements (this machine: i5-4200M, ~7.8 GB)

AppImage 189 MB · deb 160 MB · portable exe 159 MB · APK 51 MB ·
idle PSS ~361 MB (9 procs) · server up ~2.3 s · search 0.87 s ·
fallback search ~3.2 s (one `yt-dlp` process, one page) · video resolve ~7.9 s ·
`yt-dlp --version` ~1.1 s.
