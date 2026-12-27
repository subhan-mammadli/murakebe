# murakebe

**English** · [Türkçe](./README.tr.md)

[![Latest release](https://img.shields.io/github/v/release/subhan-mammadli/murakebe?sort=semver&label=release)](https://github.com/subhan-mammadli/murakebe/releases/latest)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue)](./LICENSE)
[![Android 8+](https://img.shields.io/badge/Android-8.0%2B-3DDC84?logo=android&logoColor=white)](#android)

> Between looking and seeing.

murakebe is a quiet YouTube client for people the platform leaves behind: it
searches, plays and downloads without a feed, recommendations, comments,
autoplay or a Google account. It is local-first, works without Google Play
Services, and has a separate Kids edition in preparation that applies a
parent's blocked words and channels.

**Site and downloads: [subhan-mammadli.github.io/murakebe](https://subhan-mammadli.github.io/murakebe/)**

## Why murakebe

- **Deep focus.** Search, watch, leave. No feed, no recommendations, no
  comments, no autoplay, and the next video is never queued.
- **For Muslims who boycott.** Many Muslims boycott Israel and treat YouTube
  as a product to boycott, but are forced to use it anyway. murakebe is
  designed to support them too: clean playback loads no ads at all, so no ad
  revenue reaches YouTube and there is no risk of impermissible ad content.
  If you want to support the platform, "watch with ads" still opens YouTube's
  own player.
- **Without Google services.** The APK has no Play Services or Firebase
  dependency and asks for no account. People who keep GApps-free phones, or
  who are stuck with an old phone that only opens YouTube in a browser, get a
  real app instead.
- **On very old computers.** Murakebe Lite (planned, external fork) targets
  Windows 7 and 8.1, 32 and 64-bit, on weak laptops that cannot run the
  modern YouTube page.
- **For parents and children.** Murakebe Kids is a separate APK in
  preparation where a parent signs in on a web panel, configures blocked words
  and channels, and pairs the child's device. The current build applies that
  blocklist and locks if pairing is lost; an explicit allowlist ("the child
  sees only what the parent allows") is not implemented yet and is planned
  before release.

## Features

### Search and discovery

- Video and channel search, bilingual UI (Turkish and English), metadata
  fetched in the interface language.
- Upload-date filter (all time, last hour, today, this week, this month, this
  year). YouTube's own buckets are used; "last hour" falls back to Today and
  the UI says so.
- Explicit **Load more** pagination for search results, channel search and a
  channel's video tab. No infinite scroll.
- Pasted links (YouTube, Shorts, TikTok, Instagram) open directly; the search
  box never turns a link into a text query.

### Watching

- Every video starts with the **clean / with ads** choice, never remembered.
  Clean playback uses murakebe's own player with no ads; ad-supported playback
  embeds YouTube's player and is never the default.
- Adaptive DASH playback, manual quality selection and a default-quality
  setting.
- Subtitle tracks with language selection.
- **Audio language selection** for multi-language videos: the original is the
  default, and dubbed tracks are only shown when they exist.
- Resume where you left off, local watch history, and an honest "not
  available / bot check" message when YouTube refuses extraction.
- Picture-in-picture on Android: leaving the app keeps the video in a small
  window (only the video), and the screen stays awake while playing.
- Background playback on Android: a media foreground service keeps audio
  going when the app is in the background or the screen is off, with a pause
  action in the notification. Settings → Playback can turn it off.

### Channels, playlists, posts

- Channel pages with videos, Shorts, community posts and playlists.
- Playlist pages with descriptions and the full video list.
- Manual "block channel" action from a channel page (password-gated).

### TikTok and Instagram

- A single public post opens in the same quiet player; profiles, feeds and
  stories are never resolved.
- Title, uploader, duration, caption/description where the platform exposes
  it, and the post's own media.
- MP4 and MP3 download on desktop and Android.

### Downloads

- MP4 up to 1080p and MP3 at 128/192/256/320 kbps, with live progress and
  cancel.
- The chosen audio language applies to downloads too.
- On Android files land in `Downloads/Murakebe`; on desktop they stream
  through the browser.
- Downloads are filtered by the parent rules before any extraction runs.

### Parental filter

- Block words and quoted phrases, with `-word` exceptions.
- Channels are blocked by name/handle, by their first page (a channel that is
  mostly about a blocked topic), and by a description that matches together
  with enough sample items. Description-only matches blank the description
  instead of hiding the channel.
- Manual channel blocking by id for cases metadata cannot see.
- A password-gated parent panel with a preview, and a public list of
  protected religious terms that can never be blocked.

### Murakebe Kids (separate APK)

- A separate `applicationId` (`io.github.subhanmammadli.murakebe.kids`) and a
  separate APK, not published yet. Join-only: no family creation in the app.
- A Google-signed parent web panel (Cloudflare Worker + D1) for family rules,
  manual channels and pairing codes/QR.
- Device pairing with a short-lived one-time code; the app stores only a
  random device id and a bearer token in app-private storage.
- Rules are fetched on every launch and the app fails closed: a revoked
  pairing, cleared app data or an unreachable server shows a locked screen.
- Current rule set: blocked words/phrases plus manual channel blocks (the same
  filter as the main app). It is **not yet an allowlist** — a child can still
  search and watch anything not on the blocklist. An explicit allowlist is
  planned before the Kids APK is released.
- The Kids edition stores rules server-side (they leave the device) and this
  is disclosed separately in [docs/kids-privacy.md](./docs/kids-privacy.md).
  The main app stays account-free and local-only.

### Themes

- Two themes: **Mürekkep** (dark, default) and **Aharî** (light), both drawn
  in the NISBET design language. Older theme-package ids migrate to the nearest
  of the two.
- The header button switches between Mürekkep and Aharî.
- There is no theme gallery, no JSON theme import/export and no custom theme
  packages in the current app.

### Today (tasks and routines) and Notes

- A local todo list with optional times, manual ordering and a Today card on
  the home screen.
- Routines repeat daily, on chosen weekdays or every N days.
- A private daily journal (Notes) and a personal dictionary (Words) for words
  you meet and want to keep, with a small review list.

### Spiritual

- A dua/dhikr/hadith catalogue kept in this repository, refreshed after 04:00
  once a day, with the shipped copy as the offline fallback.
- Every hadith carries its source; the app never writes religious rulings.

### Updates and platform details

- In-app update check against GitHub releases; on Android it downloads the APK
  and opens the installer (the system still asks for confirmation).
- Two themes (Mürekkep dark, Aharî light), keyboard-friendly navigation, and
  a mobile bottom tab bar.

## Download

| Platform       | File                                                                                                          | Notes                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Android 8+     | [`murakebe.apk`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/murakebe.apk)           | ~51 MB, arm64 and x86_64, no Play Store needed |
| Linux x86_64   | [`Murakebe.AppImage`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.AppImage) | ~189 MB, one file, no installation             |
| Linux (Debian) | [`Murakebe.deb`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.deb)           | ~160 MB, installs to `/opt/Murakebe`           |
| Windows x86_64 | [`Murakebe.exe`](https://github.com/subhan-mammadli/murakebe/releases/latest/download/Murakebe.exe)           | ~159 MB, portable, no admin rights             |

All links always point at the newest release. The AppImage is executable after
`chmod +x`; it carries `yt-dlp` and `ffmpeg` inside, so nothing has to be
installed first. The same tools are bundled for Windows. Murakebe Kids is
published separately (`murakebe-kids.apk`) once its Worker is deployed.
macOS is not published yet; see [apps/desktop](./apps/desktop).

## Screenshots

| Search                                           | Watch                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| ![Search results](./docs/screenshots/search.png) | ![The clean / ad-supported choice](./docs/screenshots/watch.png) |
| **Channel: videos, Shorts and posts**            | **Settings**                                                     |
| ![Channel page](./docs/screenshots/channel.png)  | ![Settings](./docs/screenshots/settings.png)                     |

## Opening links

The Android app claims `youtube.com`, `youtu.be`, `tiktok.com` (including
`vm.` and `vt.` short links) and `instagram.com` links, so a tapped link can
open straight in murakebe instead of a browser. Since Android 12 a browser may
still answer first for domains an app cannot verify; the **Link settings**
button on the settings page opens the system "Open by default" screen, and
Firefox has its own "Open links in apps" switch. Sharing a link from any app
with **Share → murakebe** always works.

On desktop the web app accepts the same links through a query string, which is
handy for shortcuts and launchers: `http://127.0.0.1:5173/?url=https://youtu.be/…`.
A pasted link in the search box always works on both platforms.

## Playback choice

Each video asks **clean / with ads** before it plays, and the answer is never
remembered. Clean playback uses murakebe's own player and no ads. Ad-supported
playback embeds YouTube's own player and hides murakebe's quality, subtitle and
download controls; if the embed cannot play, the app falls back to clean
playback and says so.

The clean option states that it may put the creator's rights at risk. The
"Why?" page (`/why-clean`) explains the technical, legal and conscientious
trade-off in plain language. It publishes no fatwa and no religious ruling;
any scholar-provided text must be added with permission and attribution.

## If a video does not start

YouTube sometimes answers extraction with **"Sign in to confirm you're not a
bot"**. This is not a broken link: YouTube treats many VPN, proxy and
datacenter addresses as suspicious. Metadata still loads from the public watch
page, and the player shows a specific message asking you to turn the VPN or
proxy off and try again. Residential connections play normally. `yt-dlp`
cookies are not bundled, so murakebe never needs a YouTube account.

## Downloads and tools

Downloads are rendered on the desktop by `yt-dlp`: MP4 at a chosen height (up
to 1080p) and MP3 at 128, 192, 256 or 320 kbps, in the selected audio language.
The browser streams the file with live progress and can cancel. MP3 needs
`ffmpeg`; without it the MP4 path still works with a single progressive stream.
Settings shows the current `yt-dlp` and `ffmpeg` status and offers a manual
update.

`yt-dlp` also updates itself 20 seconds after launch and then daily, because
YouTube changes break extraction. Set `MURAKABE_AUTO_UPDATE=off` to disable
that.

## TikTok and Instagram

A pasted single-post TikTok or Instagram link opens in the same quiet player
instead of a feed. On desktop, `yt-dlp` resolves the post and murakebe proxies
the media with Range support; the page can share the original link and
download MP4 or MP3 like any video. On Android the app reads the public post
page (TikTok's server-rendered data and Instagram's captioned embed) and
serves the direct MP4 through the same Range proxy, keeping the platform's
feed and chrome out of the player. Short share links are expanded first.

Only single posts are accepted; profiles, feeds and stories stay a search.
Public posts work best. Private or login-gated posts fail with a clear
message, and Instagram is inconsistent about public reels. If on-device
extraction fails, Android falls back to the platform's official single-post
embed so the link still opens.

## Languages

Strings live in `apps/web/src/i18n/locales`. English is the source of truth;
every other locale is typed against it, so a missing key fails
`pnpm typecheck`. Adding a language is two steps:

1. Copy `locales/en.ts`, translate the values, and `satisfies Translation`.
2. Register it in `apps/web/src/i18n/registry.ts` (label, `dir`, font) and in
   `LANGUAGE_CODES` in `packages/shared/src/index.ts` so the server can fetch
   YouTube metadata in that language.

Fresh installs start in Turkish; the language switcher stores the user's
choice on the device. The registry carries `dir` and a font token, so a
right-to-left language can be added without touching layout code.

## Requirements

Only for building from source. The published desktop builds already contain
`yt-dlp` and `ffmpeg`, and the APK contains the on-device extractor and FFmpeg
libraries.

- Node.js 22+
- pnpm 12+
- `yt-dlp` on the PATH (desktop stream resolution and downloads)
- `ffmpeg` (desktop merges and MP3 conversion; MP4 falls back to a single
  stream without it)
- JDK 21 + Android SDK 37 (Android builds only)

## Desktop app

`apps/desktop` is a thin Electron shell around the same Fastify server and
React interface. It listens on a private loopback port, waits for
`/api/health`, and shows the app in a real window rather than a browser tab.
Closing the window stops the server.

```sh
pnpm --filter murakebe-desktop tools     # fetch Linux yt-dlp and ffmpeg into vendor/
pnpm --filter murakebe-desktop tools:win # fetch the Windows binaries into vendor/win32/
pnpm --filter murakebe-desktop runtime   # bundle the server and copy the web build
pnpm --filter murakebe-desktop start     # run it unpackaged
pnpm --filter murakebe-desktop dist:linux # AppImage + .deb in apps/desktop/release/
pnpm --filter murakebe-desktop dist:win   # portable .exe
```

`yt-dlp` updates itself, so the packaged copy is seeded into the writable
user-data directory on first launch instead of being run from the read-only
AppImage.

## Development

```sh
pnpm install
pnpm dev
```

- Web: http://127.0.0.1:5173
- API: http://127.0.0.1:8787

Useful checks: `pnpm typecheck`, `pnpm test`, `pnpm build`,
`bash scripts/smoke.sh`, `npx biome check .`.

## Android

```sh
pnpm --filter @murakebe/web build
cd apps/android
pnpm exec cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `apps/android/android/app/build/outputs/apk/standard/debug/app-debug.apk`.
The Murakebe Kids flavor builds separately (its own `applicationId`,
`io.github.subhanmammadli.murakebe.kids`) to
`apps/android/android/app/build/outputs/apk/kids/debug/murakebe-kids-debug.apk`:

```sh
cd apps/android/android
MURAKABE_KIDS_API_URL=https://murakebe-kids.<subdomain>.workers.dev \
  ./gradlew assembleKidsRelease
```

Set `MURAKABE_KIDS_API_URL` (or `-PmurakebeKidsApiUrl=...`) to the deployed
Kids Worker origin; without it the Kids app builds but stays locked with
"family server not configured". The Kids APK is join-only: a parent pairs it
from the web panel, and the app fetches the family rules on every launch.

Downloads run on device too: NewPipeExtractor yields the streams, OkHttp
fetches them, and FFmpegKit (the `audio` package with libmp3lame) merges video
with audio or converts to MP3. Finished files land in `Downloads/Murakebe` on
Android 10+; older releases use the app's external Downloads folder. The APK is
larger (about 51 MB) because the FFmpeg libraries are bundled.

For a release build, point Gradle at a keystore through environment variables:

```sh
export MURAKABE_KEYSTORE=/absolute/path/to/murakebe.jks
export MURAKABE_KEYSTORE_PASSWORD=...
export MURAKABE_KEY_ALIAS=...
export MURAKABE_KEY_PASSWORD=...
cd apps/android/android && ./gradlew assembleRelease
```

Without these variables the release APK is signed with the debug key so it
stays installable. A GitHub Actions workflow is ready at
[`docs/ci/android.yml`](./docs/ci/android.yml); copy it to
`.github/workflows/android.yml` to build and attach the APK whenever a `v*` tag
is pushed. Creating that file needs a token with the `workflow` scope
(`gh auth refresh -s workflow`). Add the four values as repository secrets
(`MURAKABE_KEYSTORE_BASE64`, `MURAKABE_KEYSTORE_PASSWORD`, `MURAKABE_KEY_ALIAS`,
`MURAKABE_KEY_PASSWORD`) to sign CI builds.

## Architecture

| Path              | What it is                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `apps/web`        | Vite + React UI (shared by web, desktop and Android)                                                               |
| `apps/server`     | Fastify server implementing `/api/*`                                                                               |
| `apps/desktop`    | Electron shell with bundled `yt-dlp`/`ffmpeg`                                                                      |
| `apps/android`    | Capacitor app; native on-device server in `MurakebeServer.kt` (NanoHTTPD + NewPipeExtractor), plus the Kids flavor |
| `apps/kids`       | Murakebe Kids parent panel + Cloudflare Worker/D1 backend                                                          |
| `apps/telemetry`  | Cloudflare Worker for the anonymous counter                                                                        |
| `packages/shared` | Zod schemas, the filter engine and the spiritual catalogue                                                         |

The Android native server speaks the same `/api` contract as `apps/server`.
Filter rules travel in request headers (`x-murakebe-blocked`,
`x-murakebe-blocked-channels`); the server is stateless and never stores or
logs them. In the Kids flavor the native server is the authority: it ignores
those headers and only serves content after the family config was fetched.

## Privacy

murakebe has no account, no feed, and no Murakebe server that knows who you
are. Searches, videos, channels, downloads, notes and watch history are stored
locally on your device. To fetch results or media, your query or link is sent
from your connection directly to the platform you chose (YouTube, TikTok or
Instagram), not to a Murakebe proxy. The optional display name you can set on
first launch stays on the device and is never sent anywhere.

The one exception is the anonymous usage counter: **off by default on fresh
installs from 0.1.9**. When switched on, it sends **at most one request per
day** carrying a random install id, the platform, the version and the
language. The country is resolved at Cloudflare's edge and stored as a
two-letter code; the IP address is never read, stored or logged, and the
install id is hashed before it reaches the database. It has an on/off switch in
Settings → Privacy, next to a live preview of the exact payload. Raw rows are
deleted after 90 days. Versions up to 0.1.8 had it on by default and could
include the optional display name; 0.1.9 stops sending the name and starts
fresh installs with the counter off.

The full text, including the exact request body, is in [PRIVACY.md](./PRIVACY.md),
the worker source is in [`apps/telemetry`](./apps/telemetry), and the endpoint
can be replaced at build time with `VITE_TELEMETRY_ENDPOINT`.

Murakebe Kids is different and says so: a parent Google account and the blocked
keywords are stored in its own Cloudflare D1 database, and the paired child
device receives the rules. See [docs/kids-privacy.md](./docs/kids-privacy.md).
The main app never talks to that Worker.

The keyword filter's protected-term list is public in
[`packages/shared/blocking/protected.json`](./packages/shared/blocking/protected.json);
the words a parent blocks never leave the device. Filtering is metadata-only:
a video whose title, channel and description say nothing about a blocked topic
still passes.

## License

GPL-3.0. Fonts (Geist, Cormorant Garamond, Noto Naskh Arabic) and the vendored
QR library keep their own open licences.
