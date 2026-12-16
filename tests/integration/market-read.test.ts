import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpu-read-pricing-"));
const now = "2026-12-16T04:00:00.000Z";
const previous = "2026-12-15T03:00:00.000Z";
const hacom = "https://hacom.vn/card-man-hinh-gigabyte-aorus-geforce-rtx-5070-infinity-12gb-gddr7-vggi0745";
let db: Database.Database;
let q: typeof import("@/server/queries");

beforeAll(async () => {
  vi.stubEnv("GPU_INSIGHTS_DB", path.join(dir, "db.sqlite"));
  vi.resetModules();
  db = (await import("@/server/db")).getDb();
  q = await import("@/server/queries");
  db.exec(`
    INSERT INTO gpu_chips (id,slug,name,brand,family,series,segment,spec_source_url,spec_source_name,spec_verified_at)
      VALUES (1,'rtx-5070','RTX 5070','nvidia','GeForce','RTX 50','gaming','https://example.test','test','${now}');
    INSERT INTO gpu_variants (id,chip_id,slug,name,vram_gb,form_factor)
      VALUES (1,1,'rtx-5070-12gb','RTX 5070 12GB',12,'desktop'),
             (2,1,'rtx-pro-6000-blackwell-max-q-workstation-edition-96gb','RTX PRO 6000 Max-Q 96GB',96,'desktop');
    INSERT INTO retailers (id,slug,name,website,collector) VALUES
      (1,'a','A','https://a.test','a'),(2,'b','B','https://b.test','b'),(3,'c','C','https://c.test','c');
  `);
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  db.exec("DELETE FROM price_history; DELETE FROM listings;");
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  db?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function listing(id: number, price: number, retailer = 1, at = now) {
  db.prepare(`INSERT INTO listings (id, retailer_id, variant_id, raw_title, url, price_sale, stock_status, first_seen_at, last_seen_at)
    VALUES (?, ?, 1, 'RTX 5070 12GB', ?, ?, 'in_stock', ?, ?)`).run(id, retailer, `https://example.test/${id}`, price, at, now);
  db.prepare("INSERT INTO price_history(listing_id, price, observed_at) VALUES (?, ?, ?)").run(id, price, at);
}

describe("Giá hiển thị và lịch sử trên dữ liệu chưa backfill price_kind", () => {
  it("chỉ lấy thời điểm đo đúng giá; quá 72h tắt cả giá, nguồn, số liệu và liên kết", () => {
    listing(1, 20_000_000, 1, previous);
    listing(2, 19_000_000);
    db.exec("UPDATE listings SET price_sale=18000000 WHERE id=2");
    expect(q.getVariantById(1)?.newPrice).toMatchObject({ computedAt: previous, freshness: "needs_refresh" });
    expect(q.getVariantById(1)?.listingCount).toBe(1);
    vi.setSystemTime(Date.parse(previous) + 72 * 3_600_000);
    expect(q.getVariantById(1)?.bestOffer?.price).toBe(20_000_000);
    vi.setSystemTime(Date.now() + 1);
    expect(q.getVariantById(1)).toMatchObject({ newPrice: null, bestOffer: null, listingCount: 0 });
    expect(q.getStats()).toMatchObject({ variantsWithPrice: 0, listingsWithPrice: 0, totalMarketValue: null });
    expect(q.getRetailers()[0].withPrice).toBe(0);
    expect(q.getChipsetAggregate(1).find((v) => v.variantId === 1)?.median).toBeNull();
    expect(q.getPriceHistory(1, null)).toHaveLength(2);
  });

  it("không thay thời gian thiếu, lỗi hoặc ở tương lai của giá đã phân loại bằng lần crawl", () => {
    for (const id of [1, 2, 3, 4, 5]) listing(id, 20_000_000);
    db.exec(`
      UPDATE listings SET price_kind='retail';
      UPDATE listings SET price_updated_at='bad date' WHERE id=2;
      UPDATE listings SET price_updated_at='2027-01-01T00:00:00Z' WHERE id=3;
      UPDATE listings SET price_updated_at='${now}', stock_status='unknown' WHERE id=4;
      UPDATE listings SET price_updated_at='${now}', stock_status='out_of_stock' WHERE id=5;
    `);
    expect(q.getVariantById(1)?.newPrice).toBeNull();
    expect(q.getListingsForVariant(1).some((l) => l.isCurrentOffer)).toBe(false);
  });

  it("cách ly giá lỗi ghép số, bundle cùng ngày và sai phiên bản; giữ lịch sử trước đó", () => {
    listing(1, 715_490_000);
    listing(2, 14_500_000);
    listing(3, 31_799_000);
    listing(4, 525_000_000);
    db.exec(`
      UPDATE listings SET price_list=16990000 WHERE id=1;
      UPDATE listings SET price_note='Chỉ bán kèm build PC', price_list=price_sale, price_sale=NULL WHERE id=2;
      UPDATE listings SET url='${hacom}' WHERE id=3;
      UPDATE listings SET variant_id=2, raw_title='RTX PRO 6000 Workstation Edition 600W' WHERE id=4;
      INSERT INTO price_history(listing_id, price, observed_at) VALUES (2,14500000,'${previous}');
    `);
    expect(q.getPriceHistory(1, null)).toMatchObject([{ date: "2026-12-15", median: 14_500_000 }]);
    expect(q.getMarketHistory(null)).toMatchObject([{ variantsTracked: 1, points: 1 }]);
    expect(q.getPriceHistory(2, null)).toHaveLength(0);
    expect(q.getStats()).toMatchObject({ listingsWithPrice: 0, historyPoints: 1 });
    expect(q.getListingsForVariant(1).map((x) => x.priceKind).sort()).toEqual(["bundle", "bundle", "invalid"]);
    db.exec("UPDATE listings SET price_kind='retail', price_updated_at='2026-12-17T04:00:00Z' WHERE id=3");
    vi.setSystemTime(new Date("2026-12-17T04:00:00Z"));
    expect(q.getVariantById(1)?.bestOffer?.price).toBe(31_799_000);
    expect(db.prepare("SELECT price_sale FROM listings WHERE id=1").pluck().get()).toBe(715_490_000);
  });

  it("dùng gốc website cửa hàng cho ảnh tương đối ở cả thẻ và chi tiết", () => {
    listing(1, 20_000_000);
    db.exec("UPDATE listings SET image_url='/media/product/example.jpg'");
    expect(q.getVariantById(1)?.imageUrl).toBe("https://a.test/media/product/example.jpg");
    expect(q.getListingsForVariant(1)[0].imageUrl).toBe("https://a.test/media/product/example.jpg");
    db.exec("UPDATE listings SET image_url='javascript:void(0)'");
    expect(q.getVariantById(1)?.imageUrl).toBeNull();
    expect(q.getListingsForVariant(1)[0].imageUrl).toBeNull();
  });

  it("tách hàng đặt trước khỏi giá có sẵn mà không sửa dữ liệu gốc", () => {
    listing(1, 289_999_000);
    db.exec("UPDATE listings SET url='https://hacom.vn/vga-leadtek-nvidia-rtx-pro-5000-48gb'");
    expect(q.getListingsForVariant(1)[0]).toMatchObject({ stockStatus: "preorder", isCurrentOffer: false });
    expect(q.getPriceHistory(1, null)).toEqual([]);
    expect(q.getVariantById(1)?.newPrice).toBeNull();
    expect(db.prepare("SELECT stock_status FROM listings WHERE id=1").pluck().get()).toBe("in_stock");
  });

  it("lấy giá thấp nhất mỗi nhà bán, loại outlier cả ở link mua và thời điểm quan sát", () => {
    listing(1, 3_000_000);
    listing(2, 20_000_000, 2, previous);
    listing(3, 21_000_000, 3, previous);
    listing(4, 22_000_000, 3, now);
    db.exec("UPDATE listings SET price_note='Giá ưu đãi Build PC / giá bán lẻ tách riêng' WHERE id=2");
    const v = q.getVariantById(1);
    expect(v?.newPrice).toMatchObject({ medianPrice: 20_500_000, minPrice: 20_000_000, sampleCount: 2, computedAt: previous });
    expect(v?.bestOffer).toMatchObject({ price: 20_000_000, retailerName: "B" });
    expect(q.getListingsForVariant(1).find((r) => r.id === 1)?.isCurrentOffer).toBe(false);
    expect(q.getStats().variantsWithPrice).toBe(1);
  });
});

it("rejects explicit VRAM conflicts across prices, galleries and history", () => {
  listing(1, 30_000_000);
  db.exec("UPDATE listings SET raw_title='Gigabyte RTX 5070 WINDFORCE OC 16GD', image_url='/wrong.jpg'");
  expect(q.getVariantById(1)).toMatchObject({ newPrice: null, bestOffer: null, imageUrl: null });
  expect(q.getListingsForVariant(1)).toEqual([]);
  expect(q.getPriceHistory(1, null)).toEqual([]);
});
