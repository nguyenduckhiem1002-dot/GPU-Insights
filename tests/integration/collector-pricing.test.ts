import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Integration test trực tiếp trên đường xử lý collector → DB → queries production:
 *   upsertListing() (scripts/collect.ts) → listings/price_history → refreshMarketSnapshots() → getVariantsWithPrices()/getPriceHistory()
 * Chạy trên DB tạm biệt lập (không đụng DB thật).
 */
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gi-collect-test-"));
const dbPath = path.join(tmpDir, "test.db");
process.env.GPU_INSIGHTS_DB = dbPath;

let collect: typeof import("../../scripts/collect");
let queries: typeof import("@/server/queries");
let dbMod: typeof import("@/server/db");

beforeAll(async () => {
  vi.resetModules();
  dbMod = await import("@/server/db");
  const db = dbMod.getDb();
  // seed tối thiểu: retailer + chip + 2 variant (12GB & 16GB) + chip khác
  db.prepare("INSERT INTO retailers (slug,name,website,collector) VALUES ('memoryzone','MemoryZone','https://memoryzone.com.vn','memoryzone')").run();
  db.prepare("INSERT INTO retailers (slug,name,website,collector) VALUES ('hacom','HACOM','https://hacom.vn','hacom')").run();
  db.prepare("INSERT INTO gpu_chips (slug,name,brand,family,series,segment,supports_cuda,spec_source_url,spec_source_name,spec_verified_at) VALUES ('rtx-5060-ti','RTX 5060 Ti','nvidia','GeForce','RTX 50 Series','gaming',1,'https://example.test','test','2026-12-16T00:00:00Z')").run();
  const chipId = (db.prepare("SELECT id FROM gpu_chips WHERE slug='rtx-5060-ti'").get() as { id: number }).id;
  db.prepare("INSERT INTO gpu_variants (chip_id,slug,name,vram_gb,memory_type,memory_bandwidth_gbs,form_factor) VALUES (?,?,?,?,?,?,?)").run(chipId, "rtx-5060-ti-8gb", "RTX 5060 Ti 8GB", 8, "GDDR7", 448, "desktop");
  db.prepare("INSERT INTO gpu_variants (chip_id,slug,name,vram_gb,memory_type,memory_bandwidth_gbs,form_factor) VALUES (?,?,?,?,?,?,?)").run(chipId, "rtx-5060-ti-16gb", "RTX 5060 Ti 16GB", 16, "GDDR7", 448, "desktop");
  collect = await import("../../scripts/collect");
  queries = await import("@/server/queries");
});

afterAll(() => {
  try {
    dbMod?.getDb().close();
  } catch {}
  delete process.env.GPU_INSIGHTS_DB;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function raw(over: Partial<import("../../scripts/collect").RawListing> & { retailerSlug: string; url: string; rawTitle: string }) {
  return {
    priceSale: null as number | null, priceList: null as number | null, stockStatus: "in_stock" as const,
    condition: "new" as const, warrantyMonths: null, imageUrl: null, chipsetText: null, brandText: null, priceNote: null,
    ...over,
  };
}

describe("Integration — collector pipeline (MemoryZone bundle không còn ghi lịch sử)", () => {
  const now1 = "2026-12-16T03:00:00Z"; // 10:00 giờ VN

  it("bundle-only 'Chỉ bán kèm build PC' → price_sale NULL, price_list giữ nguyên, KHÔNG ghi price_history", () => {
    const ctx = { db: dbMod.getDb(), now: now1 };
    const { listingId } = collect.upsertListing(
      ctx,
      raw({ retailerSlug: "memoryzone", url: "https://memoryzone.com.vn/vga-msi-rtx-5060-ti-16gb-bundle", rawTitle: "VGA MSI GeForce RTX 5060 Ti 16GB", priceSale: null, priceList: 24_500_000, priceNote: "Chỉ bán kèm build PC" }),
    );
    const l = dbMod.getDb().prepare("SELECT price_sale, price_list, price_kind, price_note, price_updated_at FROM listings WHERE id = ?").get(listingId) as any;
    expect(l.price_sale).toBeNull();
    expect(l.price_list).toBe(24_500_000);
    expect(l.price_kind).toBe("bundle");
    expect(l.price_updated_at).toBeNull();
    const hist = dbMod.getDb().prepare("SELECT COUNT(*) c FROM price_history WHERE listing_id = ?").get(listingId) as any;
    expect(hist.c).toBe(0);
  });

  it("giá bán lẻ thật → price_kind retail, ghi price_history đúng 1 điểm", () => {
    const ctx = { db: dbMod.getDb(), now: now1 };
    const { listingId } = collect.upsertListing(
      ctx,
      raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-16gb", rawTitle: "Card màn hình MSI RTX 5060 Ti 16GB", priceSale: 24_000_000, priceList: 25_000_000 }),
    );
    const l = dbMod.getDb().prepare("SELECT price_sale, price_kind, price_updated_at FROM listings WHERE id = ?").get(listingId) as any;
    expect(l.price_kind).toBe("retail");
    expect(l.price_sale).toBe(24_000_000);
    expect(l.price_updated_at).toBe(now1);
    const hist = dbMod.getDb().prepare("SELECT COUNT(*) c, MIN(price) p, MIN(is_valid) v FROM price_history WHERE listing_id = ?").get(listingId) as any;
    expect(hist).toEqual({ c: 1, p: 24_000_000, v: 1 });
  });

  it("giá niêm yết khi không có giá bán (không phải bundle) → list_only, không ghi market/history", () => {
    const ctx = { db: dbMod.getDb(), now: now1 };
    const { listingId } = collect.upsertListing(
      ctx,
      raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-8gb-listonly", rawTitle: "Card màn hình Zotac RTX 5060 Ti 8GB", priceSale: null, priceList: 17_000_000 }),
    );
    const l = dbMod.getDb().prepare("SELECT price_sale, price_list, price_kind FROM listings WHERE id = ?").get(listingId) as any;
    expect(l.price_kind).toBe("list_only");
    expect(l.price_sale).toBeNull();
    expect(l.price_list).toBe(17_000_000);
    expect((dbMod.getDb().prepare("SELECT COUNT(*) c FROM price_history WHERE listing_id=?").get(listingId) as any).c).toBe(0);
  });

  it("refreshMarketSnapshots: snapshot chỉ từ giá retail; nếu chỉ còn bundle → snapshot bị vô hiệu hoá", () => {
    const db = dbMod.getDb();
    const v16 = (db.prepare("SELECT id FROM gpu_variants WHERE slug='rtx-5060-ti-16gb'").get() as any).id;
    const v8 = (db.prepare("SELECT id FROM gpu_variants WHERE slug='rtx-5060-ti-8gb'").get() as any).id;
    collect.refreshMarketSnapshots(db, new Date("2026-12-16T12:00:00Z"));
    const snap16 = db.prepare("SELECT * FROM market_snapshots WHERE variant_id=? AND condition='new'").get(v16) as any;
    expect(snap16).toBeTruthy();
    expect(snap16.median_price).toBe(24_000_000);
    expect(snap16.sample_count).toBe(1);
    expect(snap16.newest_observed_at).toBe(now1);
    // v8 chỉ có listing list_only → không có snapshot
    expect(db.prepare("SELECT * FROM market_snapshots WHERE variant_id=? AND condition='new'").get(v8)).toBeUndefined();
  });

  it("crawl mới không có giá hợp lệ KHÔNG làm mới thời gian quan sát giá", () => {
    const db = dbMod.getDb();
    const later = "2026-12-16T09:00:00Z";
    const ctx = { db, now: later };
    // cùng listing hachom nhưng crawl sau chỉ thấy hết hàng (không có giá hợp lệ)
    collect.upsertListing(ctx, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-16gb", rawTitle: "Card màn hình MSI RTX 5060 Ti 16GB", priceSale: null, stockStatus: "out_of_stock" }));
    const l = db.prepare("SELECT last_seen_at, price_updated_at, stock_status, price_sale FROM listings WHERE url='https://hacom.vn/rtx-5060-ti-16gb'").get() as any;
    expect(l.last_seen_at).toBe(later);
    expect(l.price_updated_at).toBe(now1); // KHÔNG làm mới
    // và snapshot cũ bị vô hiệu hoá vì listing không còn in_stock
    collect.refreshMarketSnapshots(db, new Date("2026-12-16T10:00:00Z"));
    const v16 = (db.prepare("SELECT id FROM gpu_variants WHERE slug='rtx-5060-ti-16gb'").get() as any).id;
    expect(db.prepare("SELECT * FROM market_snapshots WHERE variant_id=? AND condition='new'").get(v16)).toBeUndefined();
  });

  it("collector không chạy nhiều ngày (>72h) → giá thị trường, bestOffer và lịch sử hiện tại bị vô hiệu hoá", async () => {
    // dùng fake timers cho Date.now / new Date trong queries
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T09:30:00Z"));
    const db = dbMod.getDb();
    // Ghi lại giá retail hợp lệ lúc 09:30 (giả lập crawl gần nhất)
    const ctx = { db, now: "2026-12-16T09:30:00Z" };
    collect.upsertListing(ctx, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-16gb", rawTitle: "Card màn hình MSI RTX 5060 Ti 16GB", priceSale: 24_000_000, stockStatus: "in_stock" }));
    collect.refreshMarketSnapshots(db, new Date("2026-12-16T09:30:00Z"));
    const before = queries.getVariantsWithPrices().find((v) => v.slug === "rtx-5060-ti-16gb");
    expect(before?.newPrice?.medianPrice).toBe(24_000_000);
    expect(before?.bestOffer).toBeTruthy();
    expect(before?.newPrice?.freshness).toBe("fresh");

    // 30 giờ sau (không collector nào chạy)
    vi.setSystemTime(new Date("2026-12-17T15:30:00Z"));
    const after24 = queries.getVariantsWithPrices().find((v) => v.slug === "rtx-5060-ti-16gb");
    expect(after24?.newPrice?.freshness).toBe("needs_refresh");
    expect(after24?.newPrice?.medianPrice).toBe(24_000_000); // vẫn còn hiển thị kèm cảnh báo

    // 97 giờ sau (>72h) → không còn là giá hiện tại, không bestOffer
    vi.setSystemTime(new Date("2026-12-20T10:30:00Z"));
    const after72 = queries.getVariantsWithPrices().find((v) => v.slug === "rtx-5060-ti-16gb");
    expect(after72?.newPrice).toBeNull();
    expect(after72?.bestOffer).toBeNull();
    vi.useRealTimers();
  });

  it("getPriceHistory: mỗi ngày VN, mỗi retailer lấy giá thấp nhất; 2 thời điểm UTC khác ngày VN xử lý đúng", () => {
    const db = dbMod.getDb();
    const v8 = (db.prepare("SELECT id FROM gpu_variants WHERE slug='rtx-5060-ti-8gb'").get() as any).id;
    const r1 = (db.prepare("SELECT id FROM retailers WHERE slug='hacom'").get() as any).id;
    // 2 listing cùng retailer, cùng ngày VN 2026-12-15 (UTC 2026-12-15 03:00 và 23:30 → VN ngày 15 và 16)
    const a = collect.upsertListing({ db, now: "2026-12-15T03:00:00Z" }, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-8gb-a", rawTitle: "Card màn hình Zotac RTX 5060 Ti 8GB", priceSale: 18_000_000 })).listingId!;
    const b = collect.upsertListing({ db, now: "2026-12-15T03:10:00Z" }, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-8gb-b", rawTitle: "Card màn hình MSI RTX 5060 Ti 8GB", priceSale: 17_000_000 })).listingId!;
    // Giá thấp hơn bị đọc SAU (thứ tự chèn) — kết quả phải không phụ thuộc thứ tự
    const h = queries.getPriceHistory(v8, null);
    const day = h.find((x) => x.date === "2026-12-15");
    expect(day).toBeTruthy();
    expect(day!.median).toBe(17_000_000);
    expect(day!.count).toBe(1); // chỉ 1 retailer HACOM
    // 23:30 UTC ngày 15 = 06:30 ngày 16 giờ VN
    collect.upsertListing({ db, now: "2026-12-15T23:30:00Z" }, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-8gb-a", rawTitle: "Card màn hình Zotac RTX 5060 Ti 8GB", priceSale: 17_500_000 }));
    const h2 = queries.getPriceHistory(v8, null);
    expect(h2.map((x) => x.date)).toEqual(["2026-12-15", "2026-12-16"]);
    expect(h2.find((x) => x.date === "2026-12-16")!.median).toBe(17_500_000);
    void r1; void a; void b;
  });

  it("price_history ghi 1 điểm/ngày VN cho cùng listing (crawl lại trong ngày cập nhật giá, không nhân đôi)", () => {
    const db = dbMod.getDb();
    const id = collect.upsertListing({ db, now: "2026-12-16T02:00:00Z" }, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-16gb-day", rawTitle: "Card màn hình MSI RTX 5060 Ti 16GB", priceSale: 24_500_000 })).listingId!;
    collect.upsertListing({ db, now: "2026-12-16T08:00:00Z" }, raw({ retailerSlug: "hacom", url: "https://hacom.vn/rtx-5060-ti-16gb-day", rawTitle: "Card màn hình MSI RTX 5060 Ti 16GB", priceSale: 24_000_000 }));
    const rows = db.prepare("SELECT price FROM price_history WHERE listing_id=? AND is_valid=1").all(id) as { price: number }[];
    expect(rows.length).toBe(1);
    expect(rows[0].price).toBe(24_000_000);
  });
});
