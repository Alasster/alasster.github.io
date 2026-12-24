CREATE TABLE IF NOT EXISTS ksp_jobs (
 lesson TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
 message TEXT NOT NULL, document TEXT, previous_document TEXT,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ksp_plans (
 id TEXT PRIMARY KEY, lesson TEXT NOT NULL, body TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
