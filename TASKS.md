# Tasks

Working list for the current session. One task in progress at a time.

## Now

- [x] Background playback + picture-in-picture (Android) — PiP and keep-screen-on
  - [x] MainActivity: `onUserLeaveHint` enters PiP while media is playing
  - [x] Manifest: `supportsPictureInPicture`, PiP config changes
  - [x] Plugin bridge: `setPlaybackState` + `pipChanged` events
  - [x] Web: Player reports playback state, hides chrome in PiP
  - [x] Keep the screen awake while playing, release on pause
  - [ ] True screen-off audio needs a media foreground service
        (`WAKE_LOCK`/`FOREGROUND_SERVICE` permissions); decide after a real
        device test
- [x] Deep links: add the in-app hint for Instagram opening in a browser
      (Android 12+ only auto-opens verified domains; share sheet / paste works)

## Next

- [ ] Device test of PiP + background audio on a real phone
- [ ] Kids Worker deploy (needs D1 + Google OAuth + PAIRING_SECRET)
