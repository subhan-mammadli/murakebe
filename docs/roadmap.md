# Roadmap — one item per session, in order

## 1. Resilience fallbacks (done 2026-12-15)

- Clean-mode error screen in `apps/web/src/pages/WatchPage.tsx`: add a
  "watch with ads" button next to retry (`streamQuery.isError` branch).
  Ads mode already falls back clean→ads; make it bidirectional _on error
  only_, never automatic.
- `/api/search` in `apps/server/src/index.ts`: when InnerTube fails, fall
  back to `yt-dlp ytsearch`. Search breaking = total breakage; playback
  breaking is recoverable via ads mode, discovery breaking is not.
- Optional: make the bundled `yt-dlp` updatable independently of app releases.
- Acceptance: with extraction broken, user can still search and watch
  (with ads). `bash scripts/smoke.sh` still green.

## 2. Keyword filter (main app) — done 2026-12-16 (incl. Android parity)

Main-app filter landed 2026-12-16: `packages/shared/src/blocking.ts`
(normalisation, parsing, protected check, header codec) with tests,
`apps/server/src/filter.ts` wired into search, video, stream, download, channel,
playlist and external links, and the web side: parent panel in Settings
(PBKDF2, auto-lock, preview, reset), `x-murakebe-blocked` sent by every API and
download request, filtered entries hidden from history, and the neutral child
message. Still missing: Android parity in `MurakebeServer.kt` (including the
native download bridge, which calls the server outside `api.ts`).
Spec locked:

- Server-side filtering at search, video, stream (before resolve),
  playlist, channel, download, history.
- Matching: title + channel + description (the current metadata schema
  exposes no tags; add them when the extractor does); Turkish normalization
  (`İ/i`, `I/ı`, folded accents); quoted phrases; `-word` exceptions;
  min 3 chars. Match if keyword equals / is part of / contains a protected
  term after normalization → reject the _keyword_, never silently allow.
- Protected list (~24 terms + variants, person names excluded):
  `Kur'an/Kuran/Quran, hadis, sünnet, siyer, tefsir, fıkıh, akaid, namaz,
  oruç, hac, zekât, abdest, dua, secde, helal, haram, islam/islâm,
  müslüman, ehl-i sünnet/ehlisünnet/sünni, cami, mescit, ezan, Ramazan,
  bayram, mevlid, hatim, tasavvuf, sufi, zikir, Osmanlı/Ottoman`.
  Stored openly in `packages/shared/blocking/protected.json`; one README line;
  nothing on the marketing site, nothing in onboarding.
- Channel blocking follows the same protection rule (a channel whose name
  contains a protected term cannot be blocked).
- Parent panel: PBKDF2 + salt, in-memory lock, auto-lock after N minutes,
  no recovery (delete settings = reset all blocks). Preview before save
  ("hides 18/20 results"). Child-facing message is neutral:
  "This content is filtered." Blocked words never go to telemetry.
- Honest limit, stated in README: metadata-only filtering; a video whose
  title says nothing about the topic passes.
- Acceptance: blocked keyword never resolves a stream (no wasted yt-dlp
  run); protected keyword cannot be saved; same list used by Lite later,
  guarded by an equality test.
- Android parity landed 2026-12-16: `Blocking.kt` + `ContentFilter.kt` mirror
  the shared engine and server field rules; `MurakebeServer.kt` gates search,
  channels, channel videos, playlist, video, stream and external info with
  403 `filtered`; `MurakebePlugin.kt` checks metadata before native downloads
  (`blockHeader` forwarded from `DownloadButton`). Kotlin unit tests and
  `assembleDebug` green.
- Rules reach the server in the `x-murakebe-blocked` header (base64url JSON).
  The server stays stateless and never stores or logs them.

## 2b. Channel filtering + manual channel blocking — done 2026-12-16

- Shared `classifyChannel` thresholds (name/handle; sample
  `matches >= 3 && ratio >= 0.30` or `total >= 2 && matches === total`;
  description + `matches >= 2 && ratio >= 0.20`), description-only scrub,
  manual channel ids in `x-murakebe-blocked-channels`, server/web/Android
  parity, profile cache (10 min, 4 concurrent, 8 s deadline, fail-open), and
  password-gated "Block channel" on the channel page. Parent panel lists/removes
  manual channels; preview/history account for them.
- Acceptance: blocking a word hides matching videos AND channels substantially
  about it without overblocking incidental mentions; `BoraLo Ailesi` /
  `Bora Kontaş` (metadata-invisible) can be blocked manually.

## 2d. Feature plan follow-ups (2026-12-19)

- Upload-date search filter: done (`SearchWhenSchema`, `when` query, Results
  button; yt-dlp fallback returns nothing rather than unfiltered results).
- Full YouTube descriptions with `<br>`/entity cleanup: done (shared
  `cleanDescription`, server + Android `Description.kt`).
- TikTok/Instagram watch-page redesign + MP4/MP3 download: done (caption in
  the API, filter on caption, Android `downloadExternal` bridge).
- Today tasks/routines: done (local-only `/tasks`, pure core + tests).
- Spiritual (Dua/Zikir/Hadis) panel: done (repo catalogue, 04:00 refresh,
  schema + tests).
- Remaining from the plan: audio language selector (dubbing vs original),
  then a device/browser polish pass.

## 2c. Murakebe Kids — separate APK + parent web page (approved plan)

Delivery order: (1) done above; (2) backend + parent page **done 2026-12-17**;
(3) Kids Android flavor **done 2026-12-19** (APK built); Worker deploy + live
pairing check remain.

- Step 2 landed in `apps/kids`: Cloudflare Worker + D1 schema, Google ID-token
  verification (JWKS/RS256), HttpOnly parent sessions, family/rules/channels
  CRUD with protected-term validation, one-time HMAC pairing codes + QR,
  device id/token pairing, fail-closed device config endpoint, and static
  EN/TR parent panel. Tests: 10 node:test cases; local wrangler dev/D1 smoke
  passed. Deploy still needs D1 id, `GOOGLE_CLIENT_ID`, OAuth origin and
  `PAIRING_SECRET`.
- Step 3 landed in `apps/android`: `standard`/`kids` Gradle flavors; the Kids
  flavor has its own `applicationId`, label/icon, `murakebe-kids://pair` deep
  link, join-only pairing gate, device id + token in app-private storage,
  launch-time config fetch through `GET /api/device/config`, rules fed into
  the existing Kotlin filter, and a fail-closed locked screen. Build:
  `assembleKidsRelease` with `MURAKABE_KIDS_API_URL`. Verified by unit tests
  (19 per flavor) and `aapt2`; no device test (emulator segfaults here).
- Main app stays local-only, no account, GMS-free, one `INTERNET` permission.
  Only Kids edition requires an account; its blocked keywords may leave the
  device and must be disclosed separately (`docs/kids-privacy.md`).
- Parent surface: Google sign-in, family/rule creation and editing, QR/device
  pairing. Kids app is join-only (no family creation in the APK).
- Device binding by device ID; after app-data clearing the app locks
  fail-closed until re-paired. Rejected: ADB/Device Owner, AppLock/Settings
  locking, screen pinning.
- Separate APK: separate `applicationId`, permanent asset `murakebe-kids.apk`,
  new variant name/icon; main `murakebe.apk` unchanged.

## 3. Keyword filter (Lite) — external fork

Owned by an external developer on a fork of this repo; the main repo keeps
`packages/shared/blocking/protected.json` and the contract. The fork must embed
an identical copy of the JSON; a test there should compare it byte for byte.

## 4. Murakebe Lite — spike, go/no-go (2 days) — external fork

`apps/lite`: C# net48 WinForms. YoutubeExplode search + itag 18 resolve +
LibVLCSharp playback. Run under Wine with .NET 4.8.

- Go criteria: 3 different videos, search → first frame < 10 s.
- No-go → stop, document why in `docs/decisions.md`, do not proceed.

## 5. Lite — product (then packaging, test, release) — external fork

- Embed player, minimal controls, download with progress + folder choice,
  TR/EN, compact 1024×600 layout, error states (age/region/members-only).
- `MurakebeLite-<version>-win32.zip` / `-win64.zip`, portable, no admin.
  No .NET 4.8 → clear instructions page. `SHA256SUMS.txt` updated.
- Acceptance: idle ≤ 200 MB, search ≤ 5 s, 360p first frame ≤ 10 s on a
  2 GB / 2-core-limited run; package ≤ 30 MB (32-bit).
- Release as `lite-v0.1.0` **beta**; `docs/lite.html` with the
  works/doesn't-work table; telemetry platform `windows-lite`
  (add to `PLATFORMS` in `apps/telemetry/src/index.js`).

## 6. Distribution (when a build is worth announcing)

- F-Droid / IzzyOnDroid submission; winget manifest; AUR + Flathub.
- 15-second video: old laptop boots → search → plays, no ads, no feed.
- Announce to one community at a time; answer every comment within 48 h.

## 7. Android search fallback (needs a decision)

- Android's search goes through NewPipeExtractor in `MurakebeServer.kt`.
  If that breaks, discovery dies there while desktop keeps working through
  `yt-dlp ytsearch` (yt-dlp does not exist on Android).
- Options: a second NewPipe client / extractor path, parsing YouTube's
  `ytInitialData` directly, or accepting the gap until an app update.
- Do not ship a WebView-based search without checking the contract and the
  no-profile rule. Write the choice one line in `docs/decisions.md`.

## Explicitly out of scope

- Windows XP (no netstandard2.0, no usable TLS/CA stack, no `<video>`).
- Feed, subscriptions-as-feed, recommendations, comments, autoplay.
- "Google receives zero requests" claims (see `docs/handoff.md`).
