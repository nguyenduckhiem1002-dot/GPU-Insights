import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "@/server/db";

/**
 * Integration test DB thực tế (data/gpu-insights.db được collector sinh ra).
 * Đọc-only để không làm bẩn dữ liệu.
 */
const DB_FILE = path.resolve(process.cwd(), "data/gpu-insights.db");

describe("Database — schema & dữ liệu thực tế", () => {
  beforeAll(() => {
    expect(fs.existsSync(DB_FILE)).toBe(true);
  });

  it("schema có đủ bảng chính", () => {
    const db = getDb();
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
    for (const t of ["gpu_chips", "gpu_variants", "retailers", "listings", "price_history", "market_snapshots", "ai_models", "collect_runs"]) {
      expect(tables).toContain(t);
    }
  });

  it("có ≥ 100 chipset và ≥ 100 phiên bản GPU desktop", () => {
    const db = getDb();
    const chips = (db.prepare("SELECT COUNT(*) c FROM gpu_chips").get() as { c: number }).c;
    const variants = (db.prepare("SELECT COUNT(*) c FROM gpu_variants WHERE form_factor='desktop'").get() as { c: number }).c;
    expect(chips).toBeGreaterThanOrEqual(100);
    expect(variants).toBeGreaterThanOrEqual(100);
  });

  it("có đủ hãng NVIDIA, AMD, Intel", () => {
    const db = getDb();
    const brands = (db.prepare("SELECT DISTINCT brand FROM gpu_chips").all() as { brand: string }[]).map((r) => r.brand);
    expect(brands).toEqual(expect.arrayContaining(["nvidia", "amd", "intel"]));
  });

  it("phân biệt biến thể VRAM: RTX 4060 Ti 8GB và 16GB tồn tại riêng", () => {
    const db = getDb();
    const rows = db.prepare("SELECT v.slug, v.vram_gb FROM gpu_variants v JOIN gpu_chips c ON c.id=v.chip_id WHERE c.name = 'RTX 4060 Ti' ORDER BY v.vram_gb").all() as { slug: string; vram_gb: number }[];
    expect(rows.map((r) => r.vram_gb)).toEqual(expect.arrayContaining([8, 16]));
    expect(rows.find((r) => r.vram_gb === 8)?.slug).not.toBe(rows.find((r) => r.vram_gb === 16)?.slug);
  });

  it("mọi chipset có nguồn thông số (spec_source_url)", () => {
    const db = getDb();
    const bad = (db.prepare("SELECT COUNT(*) c FROM gpu_chips WHERE spec_source_url IS NULL OR spec_source_url = ''").get() as { c: number }).c;
    expect(bad).toBe(0);
  });

  it("mọi listing có URL thật (http) và thời gian quan sát", () => {
    const db = getDb();
    const bad = (db.prepare("SELECT COUNT(*) c FROM listings WHERE url NOT LIKE 'http%' OR last_seen_at IS NULL").get() as { c: number }).c;
    expect(bad).toBe(0);
  });

  it("có ít nhất 6 nhà bán lẻ đã thu thập", () => {
    const db = getDb();
    const n = (db.prepare("SELECT COUNT(DISTINCT retailer_id) c FROM listings").get() as { c: number }).c;
    expect(n).toBeGreaterThanOrEqual(6);
  });

  it("giá đã lưu đều là số nguyên VND hợp lệ (300k..1.5 tỷ), không có 0đ", () => {
    const db = getDb();
    const bad = (db.prepare("SELECT COUNT(*) c FROM listings WHERE price_sale IS NOT NULL AND (price_sale < 300000 OR price_sale > 1500000000)").get() as { c: number }).c;
    expect(bad).toBe(0);
  });

  it("giá hết hàng không được đưa vào market_snapshots (không còn snapshot cho variant chỉ có hàng hết)", () => {
    const db = getDb();
    // Tất cả snapshot phải có ít nhất 1 listing còn hàng có giá
    const bad = (db.prepare(`
      SELECT COUNT(*) c FROM market_snapshots ms WHERE ms.median_price IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM listings l WHERE l.variant_id = ms.variant_id AND l.condition = ms.condition AND l.price_sale IS NOT NULL AND l.stock_status != 'out_of_stock'
      )`).get() as { c: number }).c;
    expect(bad).toBe(0);
  });

  it("price_history chỉ chứa điểm đo thực tế, không có giá 0", () => {
    const db = getDb();
    const bad = (db.prepare("SELECT COUNT(*) c FROM price_history WHERE price <= 0 OR observed_at IS NULL").get() as { c: number }).c;
    expect(bad).toBe(0);
    const n = (db.prepare("SELECT COUNT(*) c FROM price_history").get() as { c: number }).c;
    expect(n).toBeGreaterThan(0);
  });

  it("không có giá cũ trộn vào giá mới: condition tách biệt trong market_snapshots", () => {
    const db = getDb();
    const conds = (db.prepare("SELECT DISTINCT condition FROM market_snapshots").all() as { condition: string }[]).map((r) => r.condition);
    // Mặc định chỉ 'new' có dữ liệu; nếu có 'used' thì vẫn tách riêng
    for (const c of conds) expect(["new", "used", "refurbished"]).toContain(c);
  });

  it("listing có ảnh thật: >= 90% listing có image_url", () => {
    const db = getDb();
    const total = (db.prepare("SELECT COUNT(*) c FROM listings").get() as { c: number }).c;
    const withImg = (db.prepare("SELECT COUNT(*) c FROM listings WHERE image_url IS NOT NULL AND image_url != ''").get() as { c: number }).c;
    expect(withImg / total).toBeGreaterThan(0.9);
  });

  it("model AI tham chiếu có nguồn (source_url)", () => {
    const db = getDb();
    const bad = (db.prepare("SELECT COUNT(*) c FROM ai_models WHERE source_url IS NULL OR source_url = ''").get() as { c: number }).c;
    expect(bad).toBe(0);
    const n = (db.prepare("SELECT COUNT(*) c FROM ai_models").get() as { c: number }).c;
    expect(n).toBeGreaterThanOrEqual(10);
  });

  it("collect_runs ghi lần chạy thành công", () => {
    const db = getDb();
    const r = db.prepare("SELECT status, listings_seen, listings_matched FROM collect_runs ORDER BY id DESC LIMIT 1").get() as { status: string; listings_seen: number; listings_matched: number } | undefined;
    expect(r).toBeDefined();
    expect(["success", "partial"]).toContain(r!.status);
    expect(r!.listings_seen).toBeGreaterThan(0);
    expect(r!.listings_matched).toBeGreaterThan(0);
    expect(r!.listings_matched).toBeLessThanOrEqual(r!.listings_seen);
    const catalog = db.prepare("SELECT MAX(listings_seen) AS seen FROM collect_runs WHERE status = 'success'").get() as { seen: number };
    expect(catalog.seen).toBeGreaterThan(100);
  });
});
