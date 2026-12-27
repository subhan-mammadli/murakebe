# murakebe and your data

murakebe has no account, no feed, no recommendations, and no Murakebe server
that knows who you are. Search terms, watched videos, channels, downloads,
notes and watch history are stored only on your device. To do what you ask,
the app sends your query or link from your connection to the platform you
chose (YouTube, TikTok or Instagram), as any client must; Murakebe does not
proxy or keep that activity. The optional display name you can set on first
launch is stored only on your device and is never sent to any server.

There is one exception, and this document describes it completely.

## The anonymous usage counter

The anonymous usage counter is **off by default on fresh installs** starting
with version 0.1.9. If you turn it on, the app sends **at most one request per
day** so the project can answer two questions: how many people use it, and
which countries they are in.

That request contains exactly this, and nothing else:

```json
{
  "install": "4f0f0b0e-6c3a-4f4a-9a63-2b1f0f5f9b3e",
  "platform": "android",
  "version": "0.1.9",
  "locale": "tr"
}
```

- **install** — a random identifier generated on first launch. It is not tied to
  you, your device, or any account.
- **platform** — `android`, `linux`, `windows`, `macos` or `web`.
- **version** — the app version, so old versions can be noticed.
- **locale** — the interface language.

The server adds one field of its own: the **country** (a two-letter code such as
`TR`). It is read from Cloudflare's edge, which resolves the connection to a
country before the request reaches the application. The IP address is never
read by our code, never stored, never logged, and never written to a database.
The install identifier is hashed with a secret key before storage, so even a
full database leak cannot be used to identify a device.

Versions up to and including 0.1.8 had the counter on by default and could
include an optional display name that the user typed at first launch. Version
0.1.9 stops sending the display name entirely (it now stays on the device) and
starts fresh installs with the counter off. Any legacy rows containing a
display name are deleted with the normal 90-day retention.

## What is never collected

Search queries, video titles or IDs, channels, playlists, watch history, watch
positions, downloads, file names, device model, advertising identifiers, e-mail,
precise or coarse location, the display name, and the IP address.

## Turning it on and off

Settings → Privacy → **Anonymous usage counter**. Fresh installs start _Off_.
When you turn it on, the choice is stored on the device, survives updates, and
can be turned off again at any time; after that no request is sent. You can
also reset the identifier at any time so future requests look like a brand new
install; the local display name is not touched. Settings also shows a live
preview of the exact payload that would be sent.

## Retention

Raw daily rows are deleted automatically after 90 days. Only the daily count,
the country code, the platform, the version and the language are kept for that
long; nothing older survives. Legacy rows from versions up to 0.1.8 may also
contain the optional display name they sent, and are deleted on the same
schedule.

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
