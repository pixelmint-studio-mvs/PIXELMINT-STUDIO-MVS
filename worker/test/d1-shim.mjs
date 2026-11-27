import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * High-fidelity local Cloudflare D1Database shim backed by Node 24's `node:sqlite`.
 * Enforces `PRAGMA foreign_keys = ON` and executes `db.batch()` inside an immediate transaction.
 */
class D1PreparedStatementShim {
  #db;
  #sql;
  #params;

  constructor(db, sql, params = []) {
    this.#db = db;
    this.#sql = sql;
    this.#params = params;
  }

  bind(...values) {
    const normalized = values.map((v) => {
      if (v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      return v;
    });
    return new D1PreparedStatementShim(this.#db, this.#sql, normalized);
  }

  get sql() {
    return this.#sql;
  }

  get params() {
    return this.#params;
  }

  async first(colName) {
    const row = this.#db.prepare(this.#sql).get(...this.#params);
    if (!row) return null;
    if (colName) {
      return row[colName] ?? null;
    }
    return { ...row };
  }

  async all() {
    const stmt = this.#db.prepare(this.#sql);
    const trimmed = this.#sql.trim().toUpperCase();
    const isSelect = trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || trimmed.startsWith('WITH');
    if (isSelect) {
      const rows = stmt.all(...this.#params).map((r) => ({ ...r }));
      return { results: rows, success: true, meta: { duration: 0, changes: 0 } };
    }
    const info = stmt.run(...this.#params);
    return {
      results: [],
      success: true,
      meta: { duration: 0, changes: Number(info.changes ?? 0), last_row_id: Number(info.lastInsertRowid ?? 0) },
    };
  }

  async run() {
    const info = this.#db.prepare(this.#sql).run(...this.#params);
    return {
      results: [],
      success: true,
      meta: {
        duration: 0,
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }

  async raw() {
    const rows = this.#db.prepare(this.#sql).all(...this.#params);
    return rows.map((r) => Object.values(r));
  }
}

export function createNodeD1Database(filename = ':memory:') {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('PRAGMA journal_mode = WAL;');

  return {
    _sqlite: sqlite,
    prepare(sql) {
      return new D1PreparedStatementShim(sqlite, sql, []);
    },
    async exec(sql) {
      sqlite.exec(sql);
      return { count: 1, duration: 0 };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = [];
        for (const stmt of statements) {
          results.push(await stmt.all());
        }
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    close() {
      sqlite.close();
    },
  };
}

export function applyMigrationsToD1(d1, migrationsDir) {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    d1._sqlite.exec(sql);
  }
  return files;
}
