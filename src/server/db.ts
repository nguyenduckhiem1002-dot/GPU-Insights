import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { applyDailyBatches, readDailyBatches } from "./daily-observations";
import { advertisedVram } from "../lib/normalize";

const DB_PATH = process.env.GPU_INSIGHTS_DB || path.resolve(process.cwd(), "data/gpu-insights.db");

let _db: Database.Database | null = null;

function isServerless() {
  return process.env.VERCEL === "1" || process.cwd() === "/var/task";
}

function runtimeDbPath() {
  if (!isServerless()) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    return DB_PATH;
  }
  // The Vercel bundle is read-only. SQLite writes WAL sidecars and migrates
  // the bundled snapshot, so give the warm instance a private writable copy.
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "gpu-insights-"));
  const copy = path.join(workDir, "snapshot.sqlite");
  try {
    fs.copyFileSync(DB_PATH, copy);
    fs.chmodSync(copy, 0o600);
    return copy;
  } catch (error) {
    fs.rmSync(workDir, { recursive: true, force: true });
    throw error;
  }
}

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
  const schema = fs.readFileSync(path.resolve(process.cwd(), "src/db/schema.sql"), "utf8");
  const filename = runtimeDbPath();
  let db: Database.Database | null = null;
  try {
    db = new Database(filename);
    db.function("matches_vram", { deterministic: true }, (title: string, gb: number) =>
      Number(advertisedVram(title).every((value) => value === gb)));
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.exec(schema);
    migrate(db);
    if (!process.env.GPU_INSIGHTS_DB) applyDailyBatches(db, readDailyBatches(process.cwd()));
    _db = db;
    return db;
  } catch (error) {
    db?.close();
    if (isServerless()) fs.rmSync(path.dirname(filename), { recursive: true, force: true });
    throw error;
  }
}

export function resetDb(): Database.Database {
  if (isServerless()) throw new Error("Cannot reset the bundled GPU database in a serverless function");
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
