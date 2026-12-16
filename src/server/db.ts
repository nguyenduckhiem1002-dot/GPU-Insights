import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = process.env.GPU_INSIGHTS_DB || path.resolve(process.cwd(), "data/gpu-insights.db");

let _db: Database.Database | null = null;

/** Cột bổ sung cho DB đã tồn tại (idempotent). */
function migrate(db: Database.Database) {
  const cols = (table: string): string[] =>
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  const add = (table: string, name: string, def: string) => {
    if (!cols(table).includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`);
  };
  add("listings", "price_kind", "TEXT");
  add("listings", "price_updated_at", "TEXT");
  add("price_history", "price_kind", "TEXT DEFAULT 'retail'");
  add("price_history", "is_valid", "INTEGER NOT NULL DEFAULT 1");
  add("price_history", "invalid_reason", "TEXT");
  add("market_snapshots", "outlier_count", "INTEGER NOT NULL DEFAULT 0");
  add("market_snapshots", "newest_observed_at", "TEXT");
  add("listings", "rejected_price_note", "TEXT");
  add("gpu_chips", "cuda_support", "TEXT");
  add("gpu_chips", "rocm_support", "TEXT");
  add("gpu_chips", "oneapi_support", "TEXT");
  add("gpu_chips", "framework_source_url", "TEXT");
  // Bảng audit cho các lần cách ly dữ liệu giá sai
  db.exec(`CREATE TABLE IF NOT EXISTS price_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL,
    price_history_id INTEGER,
    recorded_price INTEGER,
    reason TEXT NOT NULL,
    quarantined_at TEXT NOT NULL
  )`);
}

export function getDb(): Database.Database {
  if (_db) return _db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  _db = new Database(DB_PATH);
  _db.pragma("journal_mode = WAL");
  _db.pragma("foreign_keys = ON");
  const schema = fs.readFileSync(path.resolve(process.cwd(), "src/db/schema.sql"), "utf8");
  _db.exec(schema);
  migrate(_db);
  return _db;
}

export function resetDb(): Database.Database {
  if (_db) {
    _db.close();
    _db = null;
  }
  for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  return getDb();
}

export const DB_FILE = DB_PATH;
