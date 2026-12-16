import { describe, it, expect } from "vitest";
import { classifyPrice, computeMarketSnapshot, vnDayKey, type MarketListingSample } from "@/lib/pricing";

describe("Phase 1 — classifyPrice (phân loại giá)", () => {
  it("giá bán lẻ còn hàng → retail, marketEligible", () => {
    const c = classifyPrice({ priceSale: 12_000_000, stockStatus: "in_stock", condition: "new" });
    expect(c.kind).toBe("retail");
    expect(c.marketEligible).toBe(true);
    expect(c.displayPrice).toBe(12_000_000);
  });
  it("chỉ bán kèm build PC → bundle, không eligible, displayPrice null (không fallback priceList)", () => {
    const c = classifyPrice({ priceSale: null, priceList: 14_500_000, priceNote: "Chỉ bán kèm build PC", stockStatus: "in_stock" });
    expect(c.kind).toBe("bundle");
    expect(c.marketEligible).toBe(false);
    expect(c.displayPrice).toBeNull();
  });
  it("giá niêm yết, không có giá bán → list_only, không eligible cho thị trường", () => {
    const c = classifyPrice({ priceSale: null, priceList: 15_000_000, stockStatus: "in_stock" });
    expect(c.kind).toBe("list_only");
    expect(c.marketEligible).toBe(false);
    expect(c.displayPrice).toBe(15_000_000);
  });
  it("hết hàng → out_of_stock, không eligible", () => {
    const c = classifyPrice({ priceSale: 10_000_000, stockStatus: "out_of_stock" });
    expect(c.kind).toBe("out_of_stock");
    expect(c.marketEligible).toBe(false);
  });
  it("tồn kho chưa xác định → unknown_stock, không eligible", () => {
    const c = classifyPrice({ priceSale: 10_000_000, stockStatus: "unknown" });
    expect(c.kind).toBe("unknown_stock");
    expect(c.marketEligible).toBe(false);
  });
  it("trả góp → installment", () => {
    const c = classifyPrice({ priceSale: 1_200_000, priceNote: "Trả góp 1.200.000đ/tháng", stockStatus: "in_stock" });
    expect(c.kind).toBe("installment");
    expect(c.marketEligible).toBe(false);
  });
  it("đặt cọc → deposit", () => {
    const c = classifyPrice({ priceSale: 500_000, priceNote: "Đặt cọc trước", stockStatus: "in_stock" });
    expect(c.kind).toBe("deposit");
  });
  it("liên hệ → contact", () => {
    const c = classifyPrice({ priceSale: null, priceNote: "Liên hệ để báo giá", stockStatus: "in_stock" });
    expect(c.kind).toBe("contact");
  });
  it("giá 0 / ngoài khoảng → invalid", () => {
    expect(classifyPrice({ priceSale: 0, stockStatus: "in_stock" }).kind).toBe("invalid");
    expect(classifyPrice({ priceSale: 100_000, stockStatus: "in_stock" }).kind).toBe("invalid");
    expect(classifyPrice({ priceSale: 2_000_000_000, stockStatus: "in_stock" }).kind).toBe("invalid");
  });
  it("hàng cũ / tân trang vẫn retail (khi còn hàng) → eligible cho condition tương ứng", () => {
    expect(classifyPrice({ priceSale: 6_000_000, stockStatus: "in_stock", condition: "used" }).kind).toBe("retail");
    expect(classifyPrice({ priceSale: 6_000_000, stockStatus: "in_stock", condition: "refurbished" }).kind).toBe("retail");
  });
  it("ghi chú 'Giá bán lẻ tách riêng (không dùng giá ưu đãi build PC)' không bị hiểu nhầm là bundle", () => {
    const c = classifyPrice({ priceSale: 12_990_000, priceNote: "Giá bán lẻ tách riêng (không dùng giá ưu đãi build PC)", stockStatus: "in_stock" });
    expect(c.kind).toBe("retail");
    expect(c.marketEligible).toBe(true);
  });
});

describe("Phase 1 — vnDayKey (múi giờ Việt Nam)", () => {
  it("23:30 UTC ngày 15 = 06:30 ngày 16 giờ VN (UTC+7)", () => {
    expect(vnDayKey("2026-12-15T23:30:00Z")).toBe("2026-12-16");
  });
  it("16:59 UTC ngày 15 = 23:59 ngày 15 giờ VN", () => {
    expect(vnDayKey("2026-12-15T16:59:59Z")).toBe("2026-12-15");
  });
  it("17:00 UTC ngày 15 = 00:00 ngày 16 giờ VN", () => {
    expect(vnDayKey("2026-12-15T17:00:00Z")).toBe("2026-12-16");
  });
});

const now = new Date("2026-12-16T12:00:00Z");
function s(over: Partial<MarketListingSample> & { listingId: number; retailerId: number }): MarketListingSample {
  return { condition: "new", priceSale: 10_000_000, stockStatus: "in_stock", priceKind: "retail", observedAt: "2026-12-16T10:00:00Z", ...over };
}

describe("Phase 1 — computeMarketSnapshot", () => {
  it("mỗi nhà bán 1 giá thấp nhất; nhiều sản phẩm cùng retailer không ghi đè theo thứ tự", () => {
    const samples = [
      s({ listingId: 1, retailerId: 1, priceSale: 12_000_000 }),
      s({ listingId: 2, retailerId: 1, priceSale: 11_000_000 }),
      s({ listingId: 3, retailerId: 2, priceSale: 13_000_000 }),
    ];
    const r1 = computeMarketSnapshot(samples, "new", now);
    const r2 = computeMarketSnapshot([...samples].reverse(), "new", now);
    expect(r1.stats).toEqual(r2.stats);
    expect(r1.stats!.count).toBe(2);
    expect(r1.stats!.median).toBe(12_000_000); // (11 + 13)/2
    expect(r1.stats!.min).toBe(11_000_000);
    expect(r1.usedSources.find((x) => x.retailerId === 1)!.price).toBe(11_000_000);
  });
  it("giá bundle / priceKind không phải retail bị loại khỏi thống kê", () => {
    const r = computeMarketSnapshot(
      [
        s({ listingId: 1, retailerId: 1, priceSale: 10_000_000, priceKind: "retail" }),
        s({ listingId: 2, retailerId: 2, priceSale: 9_000_000, priceKind: "bundle" }),
      ],
      "new",
      now,
    );
    expect(r.stats!.count).toBe(1);
    expect(r.stats!.median).toBe(10_000_000);
    expect(r.excluded.some((e) => e.listingId === 2 && /bundle/.test(e.reason))).toBe(true);
  });
  it("hàng hết hàng / unknown_stock bị loại", () => {
    const r = computeMarketSnapshot(
      [
        s({ listingId: 1, retailerId: 1, priceSale: 10_000_000 }),
        s({ listingId: 2, retailerId: 2, priceSale: 5_000_000, stockStatus: "out_of_stock" }),
        s({ listingId: 3, retailerId: 3, priceSale: 6_000_000, stockStatus: "unknown" }),
      ],
      "new",
      now,
    );
    expect(r.stats!.count).toBe(1);
  });
  it("giá quá 72h bị loại; dữ liệu quan sát dùng ngày cũ (collector không chạy nhiều ngày) → snapshot null", () => {
    const old = computeMarketSnapshot([s({ listingId: 1, retailerId: 1, observedAt: "2026-12-12T10:00:00Z" })], "new", now);
    expect(old.stats).toBeNull();
    expect(old.allStale).toBe(true);
    const mixed = computeMarketSnapshot(
      [
        s({ listingId: 1, retailerId: 1, observedAt: "2026-12-16T10:00:00Z" }),
        s({ listingId: 2, retailerId: 2, observedAt: "2026-12-12T10:00:00Z" }),
      ],
      "new",
      now,
    );
    expect(mixed.stats!.count).toBe(1);
  });
  it("giữa 24h–72h vẫn dùng (needs_refresh ở tầng freshness), quá 72h loại", () => {
    const r = computeMarketSnapshot([s({ listingId: 1, retailerId: 1, observedAt: "2026-12-14T10:00:00Z" })], "new", now);
    expect(r.stats).not.toBeNull(); // 50h
    const r2 = computeMarketSnapshot([s({ listingId: 1, retailerId: 1, observedAt: "2026-12-13T00:00:00Z" })], "new", now);
    expect(r2.stats).toBeNull(); // 84h
  });
  it("outlier MAD được giữ lại đối soát nhưng không tính vào median/min/max/count", () => {
    const r = computeMarketSnapshot(
      [
        s({ listingId: 1, retailerId: 1, priceSale: 10_000_000 }),
        s({ listingId: 2, retailerId: 2, priceSale: 10_200_000 }),
        s({ listingId: 3, retailerId: 3, priceSale: 10_400_000 }),
        s({ listingId: 4, retailerId: 4, priceSale: 10_600_000 }),
        s({ listingId: 5, retailerId: 5, priceSale: 90_000_000 }),
      ],
      "new",
      now,
    );
    expect(r.outliers.length).toBe(1);
    expect(r.outliers[0].price).toBe(90_000_000);
    expect(r.stats!.count).toBe(4);
    expect(r.stats!.max).toBe(10_600_000);
    expect(r.usedSources.length).toBe(4);
  });
  it("MAD = 0: các giá bằng nhau → không outlier; một giá lệch >3× median vẫn bị gắn nhãn", () => {
    const same = computeMarketSnapshot(
      [s({ listingId: 1, retailerId: 1 }), s({ listingId: 2, retailerId: 2 }), s({ listingId: 3, retailerId: 3 })],
      "new",
      now,
    );
    expect(same.outliers.length).toBe(0);
    const mixed = computeMarketSnapshot(
      [
        s({ listingId: 1, retailerId: 1, priceSale: 10_000_000 }),
        s({ listingId: 2, retailerId: 2, priceSale: 10_000_000 }),
        s({ listingId: 3, retailerId: 3, priceSale: 10_000_000 }),
        s({ listingId: 4, retailerId: 4, priceSale: 50_000_000 }),
      ],
      "new",
      now,
    );
    expect(mixed.outliers.length).toBe(1);
  });
  it("ít nguồn (<3) không gắn outlier", () => {
    const r = computeMarketSnapshot([s({ listingId: 1, retailerId: 1, priceSale: 10_000_000 }), s({ listingId: 2, retailerId: 2, priceSale: 30_000_000 })], "new", now);
    expect(r.outliers.length).toBe(0);
    expect(r.stats!.count).toBe(2);
  });
  it("tách biệt new vs used: cùng variant chỉ lấy condition khớp", () => {
    const samples = [
      s({ listingId: 1, retailerId: 1, priceSale: 20_000_000, condition: "new" }),
      s({ listingId: 2, retailerId: 2, priceSale: 8_000_000, condition: "used" }),
    ];
    const n = computeMarketSnapshot(samples, "new", now);
    const u = computeMarketSnapshot(samples, "used", now);
    expect(n.stats!.median).toBe(20_000_000);
    expect(u.stats!.median).toBe(8_000_000);
    expect(n.stats!.count).toBe(1);
    expect(u.stats!.count).toBe(1);
  });
  it("không còn nguồn hợp lệ → stats null (snapshot phải bị vô hiệu hoá)", () => {
    const r = computeMarketSnapshot([s({ listingId: 1, retailerId: 1, priceKind: "bundle", priceSale: null })], "new", now);
    expect(r.stats).toBeNull();
  });
  it("nhiều cửa hàng cùng giá → count đúng, median = giá đó, không outlier", () => {
    const r = computeMarketSnapshot(
      [s({ listingId: 1, retailerId: 1, priceSale: 12_000_000 }), s({ listingId: 2, retailerId: 2, priceSale: 12_000_000 }), s({ listingId: 3, retailerId: 3, priceSale: 12_000_000 })],
      "new",
      now,
    );
    expect(r.stats).toEqual({ median: 12_000_000, min: 12_000_000, max: 12_000_000, avg: 12_000_000, count: 3 });
    expect(r.outliers.length).toBe(0);
  });
});
