# Handoff — start every new session here

## Status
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
1. **YouTube description cleanup + TikTok/Instagram watch-page redesign**
   (first item of the approved feature plan at
   `/home/sancakdar/.opencode/plan/murakebe-fikirler.md` after releasing
   v0.1.3): full descriptions with `<br>`/entities cleaned, and the external
   page redesigned like the YouTube watch page with MP4/MP3 download. Then,
   one per session: audio language selector, search time filter,
   task/routine manager, repo-backed Dua/Zikir panel.
2. Lite (#3–#5) stays an external fork; do not implement it here.

## Blockers / known limits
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
- Ads mode is a bridge, never the default. Never claim "no requests to
  Google": ads don't load and no profile is built; search/stream requests
  still go to Google. Offline downloaded files make zero requests.

## Measurements (this machine: i5-4200M, ~7.8 GB)
AppImage 189 MB · deb 160 MB · portable exe 159 MB · APK 51 MB ·
idle PSS ~361 MB (9 procs) · server up ~2.3 s · search 0.87 s ·
fallback search ~3.2 s (one `yt-dlp` process, one page) · video resolve ~7.9 s ·
`yt-dlp --version` ~1.1 s.
