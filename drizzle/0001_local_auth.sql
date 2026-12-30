-- Add username authentication without changing any existing KPI, report, or account.
ALTER TABLE accounts ADD COLUMN auth_kind TEXT NOT NULL DEFAULT 'site' CHECK(auth_kind IN ('site','local'));
CREATE TABLE local_credentials (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id),
 username TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_mac TEXT NOT NULL,
 created_at TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
CREATE TABLE local_sessions (
 token_hash TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES accounts(id),
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL
);
CREATE INDEX local_sessions_account ON local_sessions(account_id);
CREATE INDEX local_sessions_expiry ON local_sessions(expires_at);
CREATE TABLE login_throttle (key TEXT PRIMARY KEY, bucket INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE INDEX login_throttle_bucket ON login_throttle(bucket);
