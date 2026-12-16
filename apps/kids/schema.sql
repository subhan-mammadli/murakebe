-- Murakebe Kids parent backend (Cloudflare D1).
-- Only the Kids edition uses accounts. The main app never writes here.
-- Rules and manual channel blocks are stored per family so a reinstall or
-- app-data clear cannot silently drop the parent's filter.
CREATE TABLE IF NOT EXISTS users (
  sub         TEXT PRIMARY KEY, -- Google account subject (stable id)
  email       TEXT NOT NULL,
  name        TEXT,
  picture     TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY, -- SHA-256 of the random cookie token
  user_sub    TEXT NOT NULL REFERENCES users(sub) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_sub);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS families (
  id            TEXT PRIMARY KEY,
  owner_sub     TEXT NOT NULL UNIQUE REFERENCES users(sub) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  rules_json    TEXT NOT NULL DEFAULT '[]',
  channels_json TEXT NOT NULL DEFAULT '[]',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pairing_codes (
  code_hash   TEXT PRIMARY KEY, -- HMAC-SHA256(PAIRING_SECRET, code)
  family_id   TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  created_by  TEXT NOT NULL REFERENCES users(sub) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  attempts    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pairing_family ON pairing_codes (family_id);

CREATE TABLE IF NOT EXISTS devices (
  id           TEXT PRIMARY KEY,
  family_id    TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  device_id    TEXT NOT NULL, -- random id generated and stored by the Kids app
  name         TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE, -- SHA-256 of the device bearer token
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER,
  revoked_at   INTEGER,
  UNIQUE (family_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_devices_family ON devices (family_id);
CREATE INDEX IF NOT EXISTS idx_devices_token ON devices (token_hash);
