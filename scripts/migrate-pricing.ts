/**
 * Migration Phase 1 — phân loại giá thống nhất + cách ly dữ liệu sai hiện hữu.
 * Idempotent. Không xoá dữ liệu gốc:
 *  - listings.price_kind / price_updated_at được điền (classifyPrice)
 *  - listing bundle/trả góp/đặt cọc: price_sale = NULL (không mua rời được), giữ price_list/price_note gốc
 *  - price_history của listing không phải retail: is_valid = 0 + invalid_reason, ghi price_audit (giữ dòng gốc)
 *  - market_snapshots được tính lại bằng refreshMarketSnapshots (computeMarketSnapshot)
 * Chạy: npx tsx scripts/migrate-pricing.ts
 */
import { getDb } from "../src/server/db";
import { classifyPrice, vnDayKey } from "../src/lib/pricing";
import { refreshMarketSnapshots } from "./collect";

const db = getDb();
const now = new Date().toISOString();

const rows = db
  .prepare(
    `SELECT l.id, l.retailer_id, l.variant_id, l.raw_title, l.price_sale, l.price_list, l.price_note, l.stock_status, l.condition,
            l.last_seen_at, l.price_kind, l.price_updated_at, r.slug as retailerSlug
     FROM listings l JOIN retailers r ON r.id = l.retailer_id`,
  )
  .all() as {
    id: number; retailer_id: number; variant_id: number | null; raw_title: string; price_sale: number | null; price_list: number | null;
    price_note: string | null; stock_status: string; condition: string; last_seen_at: string; price_kind: string | null; price_updated_at: string | null; retailerSlug: string;
  }[];

let classified = 0;
let bundleFixed = 0;
let historyQuarantined = 0;
const auditIns = db.prepare("INSERT INTO price_audit (listing_id, price_history_id, recorded_price, reason, quarantined_at) VALUES (?,?,?,?,?)");

const tx = db.transaction(() => {
  for (const r of rows) {
    const cls = classifyPrice({
      priceSale: r.price_sale,
      priceList: r.price_list,
      priceNote: r.price_note,
      stockStatus: r.stock_status,
      condition: r.condition,
    });
    // Nếu listing đã có price_kind từ collector mới → tôn trọng; nếu chưa → dùng classifyPrice
    const kind = r.price_kind ?? cls.kind;
    const nonRetail = kind !== "retail";
    // listings của bundle/installment/deposit/contact: price_sale phải là NULL (không mua rời được)
    const newSale = nonRetail && (kind === "bundle" || kind === "installment" || kind === "deposit" || kind === "contact") ? null : r.price_sale;
    const newUpdated = kind === "retail" && cls.marketEligible ? r.price_updated_at ?? r.last_seen_at : r.price_updated_at ?? null;
    if (r.price_kind !== kind || r.price_sale !== newSale || r.price_updated_at !== newUpdated) {
      db.prepare("UPDATE listings SET price_kind=?, price_sale=?, price_updated_at=? WHERE id=?").run(kind, newSale, newUpdated, r.id);
      classified++;
    }
    if (r.price_kind == null && kind !== "retail") bundleFixed++;

    // Cách ly price_history của listing không phải retail (hoặc không còn hợp lệ)
    if (nonRetail || cls.kind === "bundle") {
      const hist = db.prepare("SELECT id, price FROM price_history WHERE listing_id = ? AND COALESCE(is_valid,1) = 1").all(r.id) as { id: number; price: number }[];
      for (const h of hist) {
        db.prepare("UPDATE price_history SET is_valid = 0, invalid_reason = ?, price_kind = ? WHERE id = ?").run(
          `Không phải giá bán lẻ hợp lệ (price_kind=${kind}${r.price_note ? `: ${r.price_note}` : ""})`,
          kind,
          h.id,
        );
        auditIns.run(r.id, h.id, h.price, `Cách ly giá ${kind}: ${r.price_note ?? r.raw_title}`, now);
        historyQuarantined++;
      }
    } else {
      db.prepare("UPDATE price_history SET price_kind = COALESCE(price_kind, 'retail') WHERE listing_id = ?").run(r.id);
    }
  }

  // Chuẩn hoá ngày theo múi giờ VN: các điểm trong cùng ngày VN của cùng listing — giữ điểm mới nhất
  const allHist = db.prepare("SELECT id, listing_id, observed_at FROM price_history WHERE COALESCE(is_valid,1)=1 ORDER BY observed_at ASC, id ASC").all() as { id: number; listing_id: number; observed_at: string }[];
  const seen = new Map<string, number>();
  for (const h of allHist) {
    const key = `${h.listing_id}|${vnDayKey(h.observed_at)}`;
    const prev = seen.get(key);
    if (prev !== undefined) {
      db.prepare("UPDATE price_history SET is_valid = 0, invalid_reason = 'Trùng ngày VN với điểm khác của cùng listing' WHERE id = ?").run(prev);
      auditIns.run(h.listing_id, prev, null, "Trùng ngày VN", now);
      historyQuarantined++;
    }
    seen.set(key, h.id);
  }
});
tx();

refreshMarketSnapshots(db, new Date());

const one = (s: string) => (db.prepare(s).get() as { c: number }).c;
console.log(JSON.stringify({
  listingsUpdated: classified,
  bundleFixed,
  historyQuarantined,
  invalidHistory: one("SELECT COUNT(*) c FROM price_history WHERE is_valid = 0"),
  validHistory: one("SELECT COUNT(*) c FROM price_history WHERE is_valid = 1"),
  snapshots: one("SELECT COUNT(*) c FROM market_snapshots WHERE median_price IS NOT NULL"),
  auditRows: one("SELECT COUNT(*) c FROM price_audit"),
  kinds: db.prepare("SELECT price_kind, COUNT(*) c FROM listings GROUP BY price_kind ORDER BY c DESC").all(),
}, null, 1));
db.close();
