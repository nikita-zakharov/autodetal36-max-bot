import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const DRAFT_TTL = 24 * 60 * 60 * 1000;

// Один процесс и постоянный диск. Завершённые заявки остаются только у менеджера.
export class ApplicationStore {
  constructor(path) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS drafts (
        user_id INTEGER PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
    `);
  }

  cleanup(now = Date.now()) {
    this.db.prepare("DELETE FROM drafts WHERE updated_at < ?").run(now - DRAFT_TTL);
    this.db.prepare("DELETE FROM events WHERE created_at < ?").run(now - DRAFT_TTL);
  }

  get(userId) {
    this.cleanup();
    const row = this.db.prepare("SELECT payload FROM drafts WHERE user_id = ?").get(userId);
    return row ? JSON.parse(row.payload) : undefined;
  }

  set(userId, application) {
    this.db.prepare("INSERT OR REPLACE INTO drafts VALUES (?, ?, ?)")
      .run(userId, JSON.stringify(application), Date.now());
  }

  delete(userId) {
    this.db.prepare("DELETE FROM drafts WHERE user_id = ?").run(userId);
  }

  hasEvent(id) {
    return Boolean(this.db.prepare("SELECT 1 FROM events WHERE id = ?").get(id));
  }

  rememberEvent(id) {
    this.db.prepare("INSERT OR IGNORE INTO events VALUES (?, ?)").run(id, Date.now());
  }

  close() {
    this.db.close();
  }
}
