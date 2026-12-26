-- One row per install per UTC day. The install id itself is never stored:
-- the Worker writes an HMAC of it, so a database leak reveals nothing.
CREATE TABLE IF NOT EXISTS pings (
  install_hash TEXT NOT NULL,
  day          TEXT NOT NULL,  -- YYYY-MM-DD (UTC)
  country      TEXT NOT NULL,  -- ISO 3166-1 alpha-2, from Cloudflare's edge
  platform     TEXT NOT NULL,  -- android | linux | windows | macos | web
  version      TEXT NOT NULL,
  locale       TEXT NOT NULL,
  -- Display name chosen at first launch; NULL when left empty or the counter
  -- was off. Never overwritten by an empty ping, dropped with the row.
  username     TEXT,
  PRIMARY KEY (install_hash, day)
);

CREATE INDEX IF NOT EXISTS idx_pings_day ON pings (day);
CREATE INDEX IF NOT EXISTS idx_pings_country ON pings (day, country);
CREATE INDEX IF NOT EXISTS idx_pings_username ON pings (day, username);

-- Existing databases created before 0.1.7 also need:
--   ALTER TABLE pings ADD COLUMN username TEXT;
-- (see migrations/0002-username.sql for the full update)
