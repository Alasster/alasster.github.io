CREATE TABLE IF NOT EXISTS drive_pending (
 state TEXT PRIMARY KEY, browser_hash TEXT NOT NULL, verifier TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drive_authorization (
 id INTEGER PRIMARY KEY CHECK(id=1), client_id TEXT NOT NULL,
 iv TEXT NOT NULL, ciphertext TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
