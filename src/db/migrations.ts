import type Database from "better-sqlite3";

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      api_key_hash TEXT,
      ip_address TEXT,
      source TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      last_active_at TEXT
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      ip_address TEXT,
      source TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES sessions(id)
    );

    CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);

    -- Requests rejected or flagged by the input checks (with their text)
    -- and responses changed by the output filter (kinds only, not the
    -- removed text). Blocked requests are not stored in messages, so this table is
    -- the only record of them. Rows are kept indefinitely by design; see
    -- "Stored data and retention" in the README.
    CREATE TABLE IF NOT EXISTS guardrail_events (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('input_blocked', 'input_flagged', 'output_filtered')),
      rule TEXT NOT NULL,
      detail TEXT,
      content TEXT,
      session_id TEXT,
      ip_address TEXT,
      source TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_guardrail_events_timestamp ON guardrail_events(timestamp);
  `);

  // Add api_key_hash column to existing sessions tables (v1.1.0)
  const columns = db.prepare("PRAGMA table_info(sessions)").all() as {
    name: string;
  }[];
  if (!columns.some((col) => col.name === "api_key_hash")) {
    db.exec("ALTER TABLE sessions ADD COLUMN api_key_hash TEXT");
  }
}
