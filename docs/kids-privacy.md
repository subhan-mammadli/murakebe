# Murakebe Kids — privacy disclosure

This disclosure is **only for the separate Murakebe Kids edition** (separate
`applicationId`, asset `murakebe-kids.apk`). The main Murakebe app still uses
no account, stores its filter rules only in browser/app local storage, and
sends them only to its own local server in request headers that are never
stored or logged.

## What the Kids edition stores on its server

The Kids parent backend (Cloudflare Worker + D1) stores:

- Parent Google account: account id (`sub`), email, name and profile picture
  URL. Used only for signing in to the parent panel and owning one family.
- Blocked keywords and rule exceptions chosen by the parent.
- Manual channel blocks (channel ids and optional display names).
- Paired devices: random device id, optional device name, a SHA-256 hash of
  the device bearer token, creation time, last-seen time and revocation time.
- Short-lived pairing codes, stored only as HMAC-SHA256 hashes with
  `PAIRING_SECRET`; they expire after 10 minutes and are single-use.
- Parent sessions, stored only as SHA-256 hashes of random cookie tokens.

## What leaves the child device

When a Kids device is paired, it sends its device id and bearer token to the
Worker and receives the family's blocked keywords and manual channel list.
Those keywords therefore **leave the device** in the Kids edition. The Kids
app needs internet access to fetch its current rules and to stream/search.

Blocked keywords are never included in the anonymous telemetry counter used
by the main app, and request bodies, rules, tokens and pairing codes are not
logged by the Worker.

## What does not change

- The main app remains account-free, local-only and GMS-free.
- The Kids edition is join-only on Android; family and rule management lives
  in the Google-signed parent web page.
- Clearing Kids app data deletes the device id and token; the app shows a
  locked screen until a parent generates a new pairing code.

## Release requirement

Before publishing a Kids APK, update the public site and store listing with
this disclosure (account required, rules stored server-side, blocked keywords
leave the device, device pairing and fail-closed lock after data clear).
