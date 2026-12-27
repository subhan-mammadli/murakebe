# Decisions — one line each, append only

- Name **Murakebe**; package/appId `io.github.subhanmammadli.murakebe`;
  slogan EN "Between looking and seeing." / TR "Bakmak ile görmek arasında."
- Deep Focus is a product invariant: no feed, recommendations, comments,
  autoplay — in every app, including Lite.
- Ads mode (official IFrame player) is the agreed fallback when extraction
  breaks; user-chosen per video, never silent-default.
- Desktop = Electron 45 shell + local Fastify server; Android = Capacitor +
  NanoHTTPD native server. Both keep one `/api` contract.
- Android ships GMS-free by construction: Google services plugin only
  applies when `google-services.json` exists (it does not). One permission.
- H.264 first (`avc1` + m4a, height ≤ 1080, `apps/server/src/stream.ts`):
  old GPUs decode it in hardware; avoids VP9/AV1 software decode.
- Release assets use permanent names (`murakebe.apk`, `Murakebe.AppImage`,
  `Murakebe.deb`, `Murakebe.exe`) so `releases/latest/download/...` stays stable.
- Telemetry: anonymous ping, IP never stored, country derived at edge,
  off-switch in settings. Blocked keywords never leave the device.
- Platform reach drives the stack: Electron 45 → Win10+ x64;
  yt-dlp (Python 3.9+) → Win8.1+; NewPipeExtractor 0.27.1 jar is Java 17
  bytecode and Zulu 17 drops Win7 → Win8.1+.
- Lite base is therefore C# / .NET Framework 4.8 WinForms + YoutubeExplode
  (netstandard2.0, works on Win7 SP1) + LibVLCSharp embedded player.
  WinForms over WPF: XAML compiler is Windows-bound, WinForms cross-builds.
  itag 18 (360p combined MP4) first; no DASH/ffmpeg in Lite.
- XP is out of scope (.NET 4.0 ceiling, no netstandard2.0, weak TLS/CA,
  no `<video>` in IE8). Vista stays "experimental / untested".
- Lite ships as a separate release (`lite-v0.1.0`, beta) and separate
  assets; it must not destabilize the main app.
- Keyword filter: single embedded protected list (Islamic/Sunni core terms,
  no person names), everything else free text, no preset packs, no
  built-in terrorism list. List is open in the repo; nothing in marketing.
- Parent protection is a speed bump, not a boundary: PBKDF2, auto-lock,
  no recovery; real enforcement belongs to the OS (Family Link etc.).
- Honest-claims rule: "no ads load, no account, no watch profile" — never
  "zero requests to Google". Offline downloads are the zero-request path.
- Search has a second path: when InnerTube search fails, `/api/search` runs
  `yt-dlp ytsearch` (flat, one page, no dates). Slower (~3 s), but discovery
  failing is total breakage while playback has ads mode to fall back on.
- Keyword filter rules travel from the UI to the local server in
  `x-murakebe-blocked` (base64url JSON). The server is stateless, never stores
  or logs the list; rules live in the browser's local settings.
- The protected list is canonical at `packages/shared/blocking/protected.json`
  (not `apps/shared/...`); Lite and Android embed an identical copy.
- Parent panel: PBKDF2-SHA256 (210k iterations) with a random 16-byte salt and
  a 32-byte verifier in localStorage; the password guards the panel only.
  Unlock lasts 5 minutes of panel activity in memory; reload starts locked.
  No recovery: reset (unlocked) or clearing storage removes rules + password.
  Rules stay plain words so filtering works before unlock; documented limit.
  Preview runs one unfiltered search and counts matches locally. Blocked words
  are never part of telemetry.
- Lite is built by an external developer on a fork. The main repo owns the
  shared contract and the protected list, not the Lite code; do not duplicate
  Lite work here.
- Session memory lives in the repo (`AGENTS.md`, `docs/handoff.md`,
  `docs/roadmap.md`, `docs/decisions.md`), not in a chat session.
  One task per session; update the handoff before ending.
- Android native downloads bypass `api.ts`: the web UI passes the encoded
  rules as `blockHeader` to the `Murakebe` Capacitor plugin, which applies
  the same metadata check before `AndroidDownloader.run` and rejects with
  code `filtered`; the UI maps that code to the localized filter message. The
  same bridge now also forwards `blockedChannelsHeader`; the server accepts
  manual channel ids in `x-murakebe-blocked-channels` (base64url JSON, max
  200) and stays stateless.
- Channel classification is server-side, cached raw for 10 minutes with an
  8 s deadline and 4-way limit; lookup/classification failures fail open so a
  transient YouTube error cannot break search. A description match alone only
  scrubs the description; it blocks a channel only with at least 2 matching
  sample items and >= 20% ratio (or name/handle or sample threshold).
- Murakebe Kids is a separate, account-dependent Android app (separate
  `applicationId`, asset `murakebe-kids.apk`) backed by Cloudflare Worker +
  D1, with Google sign-in only on the parent web page and QR/device-ID pairing;
  Kids is join-only and locks fail-closed after data clear. The main app never
  gets account code; only Kids' blocked keywords may leave the device, and that
  is disclosed separately. Rejected: ADB/Device Owner, AppLock/settings
  locking, screen pinning.
- Android extraction is a three-tier stack: NewPipeExtractor (primary) →
  yt-dlp via in-APK Python + QuickJS (`youtubedl-android:library:0.18.1`,
  GPL-3.0, only the yt-dlp zipapp + its EJS scripts auto-update from the
  official GitHub release; NewPipe failures after 2 non-"gone" errors open a
  10-minute circuit breaker) → ID-only "Reklamlı izle" YouTube iframe. The
  iframe fallback needs only the video id, so it works even when metadata
  extraction fails; filtered videos never get an ad path. APK size growth
  (~+18–20 MB for arm64-v8a + x86_64) was explicitly accepted by the owner.
- In the Kids Android flavor the native server is the authority: it ignores
  rule headers from the web layer and serves content only after a successful
  device-config fetch. The web layer shows a pairing/locked gate until then,
  and the Kids APK stores only the random device id + bearer token locally
  (no rules), so a revoked pairing or cleared data locks it. Kids does not send
  the telemetry ping.

- Android safe areas use Capacitor 9 `SystemBars` (`insetsHandling: 'css'`,
  `initialViewportFitValueHint: 'cover'`) instead of the legacy
  `@capacitor/status-bar`: the WebView fills the screen and CSS gets
  `--safe-area-inset-*` (native decor padding + zero vars on older WebViews).
  `index.css` exposes `--safe-*` aliases with `env()` fallback and the header,
  bottom nav, body gutters, sheets and fullscreen chrome consume those.
- Native fullscreen is an Activity-owned immersive layer
  (`WindowInsetsControllerCompat`, transient swipe bars, `SENSOR_LANDSCAPE`
  default with `SENSOR_PORTRAIT` rotation), not the browser Fullscreen API on
  Android; video touch taps only toggle chrome. Mobile player settings are a
  fixed bottom sheet (chamfered top, safe-bottom padding, 52px rows) with a
  viewport backdrop so controls stay touchable.
- Android PiP is entered only from `onUserLeaveHint` while active video
  playback is reported (`PlaybackState.playing`, which already requires
  background playback allowed; default ON on Android). Music mode never enters
  PiP. Turning background playback OFF pauses video on `appStateChange`, so
  leaving the app cannot leak audio without a PiP window.
- Music mode uses platform `MediaSession` + `Notification.MediaStyle` in a
  foreground `PlaybackService` (no androidx.media dependency); JS stays the
  audio source and receives media commands. Wake lock only while playing;
  paused music-mode sessions remain resumable; recents swipe / finishing the
  activity stops and clears everything. POST_NOTIFICATIONS is requested once
  on first playback for Android 13+.
- Description rendering is a pure plain-text tokenizer (`lib/description.ts`):
  only `http(s)` URLs become links (opened via `openExternal` on Android),
  timestamps become seek buttons, everything else is React text — never HTML.
- Narrow layout rule: PageShell/Settings/ParentPanel grids use
  `minmax(0, 1fr)` and `.nisbet-field`/`.nisbet-input` use `min-width: 0`, so
  implicit `auto` grid/flex tracks cannot grow to form min-content and clip
  Settings cards on 320px screens or large font scales.

- First-launch username: stored locally under `murakebe-username` with an
  `asked` flag so the prompt appears once (including once for installs
  upgrading past 0.1.6) and never blocks — empty/Skip/Escape all close it for
  good; Kids edition hides it. Telemetry includes `username` only when the
  counter is enabled and the name is non-empty; the first ping is deferred
  until onboarding is answered. Resetting the counter id also clears the name.
- Telemetry Worker admin: owner-only `/admin` uses a strong password
  (`ADMIN_PASSWORD`, min 12) verified via SHA-256 constant-time comparison and
  a 12h HMAC-signed `HttpOnly; SameSite=Strict; Secure` cookie keyed by
  `SESSION_SECRET`; no access token is accepted in query strings
  (`/v1/stats` takes the cookie or an `Authorization: Bearer STATS_TOKEN`
  header only; legacy `/stats` redirects to `/admin`). Missing secrets fail
  closed with a setup page. The panel is dependency-free, server-rendered HTML
  with a restrictive CSP. Cloudflare Access remains an optional outer layer
  only if a custom domain is added later.
- Usernames are stored on the daily `pings` row (nullable, 90-day retention,
  same-day upsert `COALESCE(username, excluded.username)`), so the panel lists
  usernames with install counts through the same retention rule as everything
  else and HTML-escapes every cell.
- PiP X close while video is playing hands audio off to a native
  `MediaPlayer` in `PlaybackService` streaming only the loopback server's
  audio-only `audioUrl` (resolved with the selected dubbing itag); the WebView
  Activity is finished/removed and JS state updates are ignored while native
  audio owns playback so the final pause cannot cancel the handoff. The loop
  server stays alive only while native audio/handoff is active. Paused PiP
  dismissal and ordinary Back exits still stop playback; music mode is
  unchanged and still stops when swiped from recents. Handoff is order-
  independent: PiP-exit flags block the WebView pause, a 400ms playing snapshot
  covers a pause that wins the race, idle service shutdown is deferred while
  PiP playback/exit grace is live, and service task removal starts the native
  handoff before the Activity teardown or `finishAndRemoveTask`.
- Links embedded inside murakebe always stay in the app on Android: known
  YouTube/playlist links use their router screens, single TikTok/Instagram
  posts use `/external`, and every other http(s) link or description link uses
  the non-exported `InAppBrowserActivity` WebView overlay (`/browser?url=`).
  Links tapped in other apps remain OS-controlled (verified App Links /
  default-link settings); no AccessibilityService link hijacking is used.
- After a PiP-close handoff the native audio session is restorable: the
  reopened app asks the plugin for `playbackSession`, redirects only a root
  launch to `/watch/<videoId>` in clean mode with the same `audioId`, and the
  player explicitly calls `takeoverNativePlayback` on `canplay` to release the
  native `MediaPlayer` and continue at its position (paused native audio
  restores paused). `videoId`/`audioId` are part of the playing snapshot used
  when a WebView pause races the PiP close. Deep links/shared links keep
  priority over restore; the native player is released without stopping the
  service and the next JS state report refreshes or stops it.
- Live web updates ship as an Ed25519-signed `bundle.json` + deterministic
  `bundle.zip` under GitHub Pages `updates/` (beta under `updates/beta/`); the
  APK embeds the raw public key, checks at most once a day after launch,
  verifies signature + size + SHA-256, extracts safely, blocks downgrades and
  `minAppVersion` mismatches, activates via an atomic pointer on the next
  launch, and falls back to APK-bundled assets on any error. The native Kotlin
  `/api` server stays in the APK and is not part of the bundle.
- App updates read the signed `latest.json` manifest (version, TR/EN notes,
  per-platform https URL, size, SHA-256, channel, minSupportedVersion) instead
  of the unauthenticated GitHub releases API; stable and beta are separate
  signed documents; Android verifies the downloaded APK's size and SHA-256
  before opening the system installer. The private signing key stays outside
  the repo (owner/CI only); publishing refuses downgrades or key mismatches.
- Canary automation runs a fixed search (`lofi`) and fixed video
  (`jNQXAC9IVRw`) through health, search, metadata, stream, DASH manifest and
  video/audio Range probes (plus signed update manifests when configured),
  exits nonzero and optionally alerts a webhook; release publishing is one
  command (`scripts/release.mjs`) and CI order is test → canary → build/sign →
  release.
- Telemetry stays on by default with an opt-out switch in Settings; a
  default-off counter is reserved for a future anonymous edition. The optional
  display name is local-only and never sent, and resetting the install id
  leaves it untouched. Legacy stored choices are respected.
- Local API servers log only redacted request URLs (query strings stripped);
  Fastify CORS is limited to explicit loopback dev origins plus
  `MURAKABE_CORS_ORIGINS`; Android manifest disables backups and allows
  cleartext only for `127.0.0.1`/`localhost`, with the WebView CORS origin set
  to `https://localhost`.
- NISBET corner rule applies everywhere: chamfered clip-path surfaces only,
  no rounded corners (including the Kids pairing gate and ad player).
- Public copy lists only shipped features: two themes (no gallery or JSON
  theme packages) and Kids as a blocklist (no allowlist until implemented).
