CREATE TABLE IF NOT EXISTS teacher_sessions (
 token_hash TEXT PRIMARY KEY,
 teacher_id TEXT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS teacher_sessions_expiry ON teacher_sessions(expires_at);
