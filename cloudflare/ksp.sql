CREATE TABLE IF NOT EXISTS ksp_jobs (
 lesson TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
 message TEXT NOT NULL, document TEXT, previous_document TEXT,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
