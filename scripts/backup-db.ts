/**
 * Backup SQLite nhất quán bằng SQLite Online Backup API (better-sqlite3 .backup).
 * Chạy: npx tsx scripts/backup-db.ts [label]
 * Ghi: data/backups/gpu-insights-<label>-<timestamp>.db
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

async function main() {
  const label = process.argv[2] || "manual";
  const src = path.resolve(process.cwd(), "data/gpu-insights.db");
  if (!fs.existsSync(src)) throw new Error("DB not found: " + src);
  const dir = path.resolve(process.cwd(), "data/backups");
  fs.mkdirSync(dir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const dst = path.join(dir, `gpu-insights-${label}-${ts}.db`);
  const db = new Database(src, { readonly: true });
  await db.backup(dst);
  db.close();
  // verify integrity + row counts
  const check = new Database(dst, { readonly: true });
  const integrity = check.pragma("integrity_check") as { integrity_check: string }[];
  const counts: Record<string, number> = {};
  for (const t of ["gpu_chips", "gpu_variants", "listings", "price_history", "market_snapshots", "retailers", "ai_models"]) {
    counts[t] = (check.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;
  }
  check.close();
  const st = fs.statSync(dst);
  console.log(JSON.stringify({ backup: dst, sizeBytes: st.size, integrity: integrity[0]?.integrity_check, counts }, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
