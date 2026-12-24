CREATE TABLE IF NOT EXISTS ksp_jobs (
 lesson TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
 message TEXT NOT NULL, document TEXT, previous_document TEXT,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ksp_plans (
 id TEXT PRIMARY KEY, lesson TEXT NOT NULL, body TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ksp_exports (
 plan_id TEXT PRIMARY KEY, state TEXT NOT NULL, document TEXT,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ksp_exports_document ON ksp_exports(document,state);
