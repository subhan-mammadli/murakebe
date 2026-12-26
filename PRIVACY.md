# murakebe and your data

murakebe has no account, no feed, no recommendations, and no server that knows
who you are. Search terms, watched videos, channels, downloads and watch history
never leave your device: they are stored locally and nowhere else. The only free
text that can ever leave the app is a display name if you choose to type one on
first launch.

There is one exception, and this document describes it completely.

## The anonymous usage counter

The app sends **one request per day** so the project can answer two questions:
how many people use it, and which countries they are in.

That request contains exactly this, and nothing else:

```json
{
  "install": "4f0f0b0e-6c3a-4f4a-9a63-2b1f0f5f9b3e",
  "platform": "android",
  "version": "0.1.6",
  "locale": "tr",
  "username": "deniz"
}
```

The `username` field is optional: it is omitted entirely when you left the
name empty or when the counter is off.

- **install** — a random identifier generated on first launch. It is not tied to
  you, your device, or any account.
- **platform** — `android`, `linux`, `windows`, `macos` or `web`.
- **version** — the app version, so old versions can be noticed.
- **locale** — the interface language.
- **username** — the display name you chose at first launch, only when you
  entered one and the counter is on. It is stored with the daily row for at
  most 90 days and shown only in the owner-only counter panel, which is
  protected by a password and an HttpOnly session cookie (no access token is
  ever placed in a URL). You can type any nickname or leave it empty.

The server adds one field of its own: the **country** (a two-letter code such as
`TR`). It is read from Cloudflare's edge, which resolves the connection to a
country before the request reaches the application. The IP address is never
read by our code, never stored, never logged, and never written to a database.
The install identifier is hashed with a secret key before storage, so even a
full database leak cannot be used to identify a device.

## What is never collected

Search queries, video titles or IDs, channels, playlists, watch history, watch
positions, downloads, file names, device model, advertising identifiers, e-mail,
precise or coarse location, and the IP address. The display name is the only
free-form text the counter can carry, and only because you typed it yourself;
choose a nickname rather than personal details.

## Turning it off

Settings → Privacy → **Anonymous usage counter** → _Off_. The choice is stored
on the device, survives updates, and no request is sent again. You can also
reset the identifier at any time; this also clears the saved display name, so
future requests look like a brand new install. Settings also shows a live
preview of the exact payload, including the username only when it would be sent.

## Retention

Raw daily rows are deleted automatically after 90 days. Only the daily count,
the country code, the platform, the version, the language and the optional
display name are kept for that long; nothing older survives.

## Infrastructure

The counter runs on a Cloudflare Worker with a D1 database, in the free tier.
Cloudflare is the data processor for that request. The owner-only panel at
`/admin` uses a strong password and a signed HttpOnly, SameSite=Strict cookie;
access tokens are never accepted in query strings. The worker source is in
[`apps/telemetry`](./apps/telemetry) and can be self-hosted; the app's endpoint
is configurable with `VITE_TELEMETRY_ENDPOINT` at build time.

## Legal note

An IP address is personal data under the GDPR and under KVKK. We avoid handling
it at all: the country resolution happens at the CDN edge, and the application
never sees or stores the address. If you believe a request reached us in a way
this document does not describe, open an issue and it will be treated as a bug.
