# Murakebe Kids parent backend

Separate account-dependent edition of Murakebe. The main app (`murakebe.apk`,
`Murakebe.exe`, `Murakebe.AppImage`, `Murakebe.deb`) never talks to this
Worker and stays account-free and local-only.

This Worker serves two things from one origin:

- the static parent panel (`public/`) for managing family rules, manual
  channel blocks and device pairing;
- `/api/*` for the parent panel and the Kids Android app.

Data lives in Cloudflare D1 (`schema.sql`). Blocked words and manual channel
lists are stored there so re-installing or clearing app data cannot silently
drop the parent's filter. Only the Kids edition has accounts; this data is
disclosed separately from the main app's local-only privacy promise.

## One-time setup

```bash
cd apps/kids
npx wrangler d1 create murakebe-kids
# Paste the returned database_id into wrangler.toml.
npx wrangler d1 execute murakebe-kids --file=schema.sql --remote
npx wrangler secret put PAIRING_SECRET

# Google Cloud Console -> APIs & Services -> Credentials -> OAuth client ID
# (Web application). Add the Worker origin to Authorised JavaScript origins:
#   https://murakebe-kids.<subdomain>.workers.dev
# Then set GOOGLE_CLIENT_ID in wrangler.toml (it is public, not a secret).
npx wrangler deploy
```

Local test with a temporary D1:

```bash
cd apps/kids
npx wrangler d1 execute murakebe-kids --file=schema.sql --local
npx wrangler dev
```

Set `GOOGLE_CLIENT_ID` in `wrangler.toml` and `PAIRING_SECRET` with
`npx wrangler secret put PAIRING_SECRET` (for local dev, create `.dev.vars`
with `PAIRING_SECRET=...`; never commit it).

## API contract

Parent endpoints authenticate with the `mk_parent` HttpOnly session cookie set
by `POST /api/auth/google`. Mutations with a browser `Origin` must be
same-origin.

| Route                      | Auth           | Purpose                                                        |
| -------------------------- | -------------- | -------------------------------------------------------------- |
| `GET /api/health`          | none           | Liveness and configuration flags                               |
| `GET /api/client`          | none           | Public Google client ID for the parent page                    |
| `POST /api/auth/google`    | none           | Verify a Google ID token, upsert user, set session cookie      |
| `POST /api/auth/logout`    | cookie         | Delete session and clear cookie                                |
| `GET /api/me`              | cookie         | Current user and compact family summary                        |
| `GET /api/family`          | cookie         | Family, rules, channels, active devices                        |
| `POST /api/family`         | cookie         | Create the signed-in parent's family (one per parent)          |
| `PUT /api/family`          | cookie         | Replace `name`, `rules`, `channels` via validated body         |
| `POST /api/family/pairing` | cookie         | Create a one-time 8-character pairing code (10 min)            |
| `DELETE /api/devices/:id`  | cookie         | Revoke a paired device                                         |
| `POST /api/pair`           | pairing code   | Bind a device; returns a device bearer token and current rules |
| `GET /api/device/config`   | device headers | Fetch current family rules for a paired device                 |

Device requests send `x-murakebe-device-id` and `x-murakebe-device-token`.
Invalid, revoked or mismatched credentials return `401 device_unauthorized`
so the Kids app can lock fail-closed.

## Pairing and app-data clearing

1. Parent creates a pairing code in the parent panel (or scans its QR;
   payload is `murakebe-kids://pair?code=XXXXXXXX`).
2. Kids app generates and stores a random `deviceId` in app-private storage,
   calls `POST /api/pair`, and stores the returned token in app-private
   storage.
3. Clearing app data deletes both. On next launch the Kids app has no
   credentials and must show the locked screen until the parent issues a new
   code and pairs it again.

Pairing codes are stored only as HMAC-SHA256 hashes keyed with
`PAIRING_SECRET`. Google ID tokens are verified locally with Google's JWKS
(RS256, issuer, audience, expiry, verified email). Session and device tokens
are stored only as SHA-256 hashes.

## Privacy disclosure (Kids edition only)

- Blocked keywords, rule exceptions and manual channel IDs are stored in D1
  and sent to the paired child device. They leave the device.
- Google account email/name/picture are stored for the parent account.
- Anonymous telemetry for the main app never receives blocked words; the Kids
  edition must disclose its account and server-side rules separately before
  release.
- The main app is unchanged: no account, local-only rules, no GMS.

## Notes

- `public/vendor/qrcode.js` is vendored from `qrcode-generator@2.0.4` (MIT).
- `schema.sql` stores family rules/channels as JSON columns inside one row so
  a config update is a single atomic `UPDATE`.
- Profile/verification failures never log request bodies, rules, tokens or
  pairing codes.
