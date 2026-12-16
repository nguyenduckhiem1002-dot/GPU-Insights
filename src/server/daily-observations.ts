import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type Database from "better-sqlite3";

export const observationDir = "data/price-observations";
export type DailyStock = "in_stock" | "out_of_stock" | "preorder";
export type Observation = [id: number, identity: string, stock: DailyStock, price: number | null];
export type DailyBatch = {
  version: 1;
  day: string;
  observedAt: string;
  sources: Record<string, { checked: number; verified: number }>;
  observations: Observation[];
};

export const validPrice = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 300_000 && n <= 1_500_000_000;
export const offerIdentity = (url: string, variantId: number) =>
  createHash("sha256").update(JSON.stringify([url, variantId])).digest("hex").slice(0, 24);
export function localPriceDay(date: string | Date) {
  return new Date(new Date(date).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
export function readDailyBatches(root: string, now = new Date()): DailyBatch[] {
  const dir = path.join(root, observationDir);
  if (!fs.existsSync(dir)) return [];
  const since = localPriceDay(new Date(now.getTime() - 365 * 86_400_000));
  const today = localPriceDay(now);
  return fs.readdirSync(dir).filter((name) =>
    /^\d{4}-\d{2}-\d{2}\.json$/.test(name) && name.slice(0, 10) >= since && name.slice(0, 10) <= today,
  ).sort().flatMap((name) => {
    try {
      const batch: DailyBatch = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
      const t = Date.parse(batch.observedAt);
      return batch.version === 1 && name === batch.day + ".json" &&
        Array.isArray(batch.observations) && Number.isFinite(t) && t <= now.getTime() &&
        localPriceDay(batch.observedAt) === batch.day ? [batch] : [];
    } catch {
      console.warn("Ignoring an invalid price observation batch:", name);
      return [];
    }
  });
}

// Replay observations into a writable copy. Identity binds data to the existing listing + catalog variant;
// a later catalog rebuild cannot accidentally attach old prices to an unrelated ID.
export function applyDailyBatches(db: Database.Database, batches: DailyBatch[]) {
  if (!batches.length) return;
  const find = db.prepare("SELECT url, variant_id as variantId, verified_at as verifiedAt, condition FROM listings WHERE id=?");
  const update = db.prepare(`UPDATE listings SET stock_status=?, price_sale=?, price_kind=?,
    verified_at=?, last_seen_at=?, price_updated_at=?, price_note=? WHERE id=?`);
  const add = db.prepare(`INSERT OR IGNORE INTO price_history (listing_id,price,observed_at,source,price_kind,is_valid)
    SELECT ?,?,?,'daily-dot','retail',1 WHERE NOT EXISTS (
      SELECT 1 FROM price_history WHERE listing_id=? AND is_valid=1 AND source='daily-dot'
      AND date(observed_at, '+7 hours')=date(?, '+7 hours')
    )`);
  const run = db.prepare(`INSERT INTO collect_runs (started_at,finished_at,status,retailers_ok,retailers_failed,listings_seen,listings_matched)
    SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM collect_runs WHERE started_at=?)`);
  db.transaction(() => {
    for (const { observedAt, observations, sources } of batches) {
      if (!observations.length) continue;
      let applied = 0;
      for (const row of observations) {
        if (!Array.isArray(row) || row.length !== 4) continue;
        const [id, identity, stock, price] = row;
        if (!Number.isSafeInteger(id) || !["in_stock", "out_of_stock", "preorder"].includes(stock)) continue;
        if (stock === "in_stock" ? !validPrice(price) : price !== null) continue;
        const listing = find.get(id) as { url: string; variantId: number; condition: string; verifiedAt: string | null } | undefined;
        if (!listing || listing.condition !== "new" || offerIdentity(listing.url, listing.variantId) !== identity) continue;
        if (stock === "in_stock") add.run(id, price, observedAt, id, observedAt);
        if (listing.verifiedAt && Date.parse(listing.verifiedAt) >= Date.parse(observedAt)) continue;
        const kind = stock === "in_stock" ? "retail" : stock === "preorder" ? "unknown_stock" : "out_of_stock";
        update.run(stock, price, kind, observedAt, observedAt, stock === "in_stock" ? observedAt : null,
          stock === "preorder" ? "Đặt trước, giao sau" : null, id);
        applied++;
      }
      if (applied && sources && typeof sources === "object") {
        const counts = Object.values(sources);
        const ok = counts.filter((s) => s?.verified > 0).length;
        run.run(observedAt, observedAt, ok < counts.length ? "partial" : "success",
          ok, counts.length - ok, counts.reduce((sum, s) => sum + (Number(s?.checked) || 0), 0), applied, observedAt);
      }
    }
  })();
}
