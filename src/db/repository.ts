import { v4 as uuidv4 } from "uuid";
import { createHash } from "crypto";
import { getDb } from "./client.js";
import type { GuardrailEvent, Message, Session } from "../types/index.js";

// Hash API keys before storing to avoid persisting raw secrets in the database.
// Sessions are bound to the key hash so only the original client can reuse them.
export function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}

export function createSession(
  source: string,
  ipAddress?: string | null,
  apiKeyHash?: string | null,
): Session {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO sessions (id, api_key_hash, ip_address, source, created_at, last_active_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, apiKeyHash ?? null, ipAddress ?? null, source, now, now);

  return {
    id,
    api_key_hash: apiKeyHash ?? null,
    ip_address: ipAddress ?? null,
    source,
    created_at: now,
    last_active_at: now,
  };
}

export function getSession(sessionId: string): Session | undefined {
  const db = getDb();
  return db.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as
    Session | undefined;
}

export function touchSession(sessionId: string): void {
  const db = getDb();
  db.prepare("UPDATE sessions SET last_active_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    sessionId,
  );
}

export function addMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  source: string,
  ipAddress?: string | null,
): Message {
  const db = getDb();
  const id = uuidv4();
  const timestamp = new Date().toISOString();

  db.prepare(
    `INSERT INTO messages (id, session_id, timestamp, role, content, ip_address, source)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, sessionId, timestamp, role, content, ipAddress ?? null, source);

  return {
    id,
    session_id: sessionId,
    timestamp,
    role,
    content,
    ip_address: ipAddress ?? null,
    source,
    created_at: timestamp,
  };
}

export function getSessionMessages(
  sessionId: string,
  limit: number = 20,
): Message[] {
  const db = getDb();
  // The most recent `limit` messages, oldest first.
  return db
    .prepare(
      `SELECT * FROM (
         SELECT *, rowid AS seq FROM messages WHERE session_id = ?
         ORDER BY timestamp DESC, seq DESC LIMIT ?
       ) ORDER BY timestamp ASC, seq ASC`,
    )
    .all(sessionId, limit) as Message[];
}

// Rejected input is stored up to this many characters; an oversized message
// is recorded by its start, which is enough to see what it was.
const MAX_EVENT_CONTENT = 2000;

export function recordGuardrailEvent(
  event: Omit<GuardrailEvent, "id" | "timestamp">,
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO guardrail_events (id, timestamp, kind, rule, detail, content, session_id, ip_address, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    uuidv4(),
    new Date().toISOString(),
    event.kind,
    event.rule,
    event.detail,
    event.content?.slice(0, MAX_EVENT_CONTENT) ?? null,
    event.session_id,
    event.ip_address,
    event.source,
  );
}

export function getGuardrailEvents(limit: number = 100): GuardrailEvent[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM guardrail_events ORDER BY timestamp DESC LIMIT ?`)
    .all(limit) as GuardrailEvent[];
}
