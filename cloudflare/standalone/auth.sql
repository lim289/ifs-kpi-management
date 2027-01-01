CREATE TABLE IF NOT EXISTS independent_auth (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('session','flow')),
 binding TEXT NOT NULL, data TEXT NOT NULL, expiry INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS independent_expiry ON independent_auth(expiry);
