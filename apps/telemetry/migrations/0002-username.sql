-- Add the optional first-launch display name to existing 0.1.6 databases.
ALTER TABLE pings ADD COLUMN username TEXT;
CREATE INDEX IF NOT EXISTS idx_pings_username ON pings (day, username);
