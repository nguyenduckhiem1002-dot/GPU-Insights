import { describe, it, expect } from "vitest";
import { parseVndPrice, median, priceStats, detectOutliers, buildPriceStats, priceConfidence, freshness, isInstallmentOrDeposit } from "@/lib/pricing";

describe("parseVndPrice — phân tích giá VNĐ", () => {
  it("đọc định dạng chấm phân cách + đ", () => {
    expect(parseVndPrice("30.990.000đ")).toBe(30_990_000);
    expect(parseVndPrice("2.399.000 VNĐ")).toBe(2_399_000);
  });
  it("đọc định dạng phẩy phân cách + ₫", () => {
    expect(parseVndPrice("2,399,000 ₫")).toBe(2_399_000);
  });
  it("đọc số thô", () => {
    expect(parseVndPrice("2399000")).toBe(2_399_000);
  });
  it("loại giá 0 đồng", () => {
    expect(parseVndPrice("0đ")).toBeNull();
    expect(parseVndPrice("0")).toBeNull();
  });
  it("loại 'liên hệ'", () => {
    expect(parseVndPrice("Liên hệ")).toBeNull();
    expect(parseVndPrice("1.000.000", { contextText: "Liên hệ đặt hàng" })).toBeNull();
  });
  it("loại trả góp / tháng", () => {
    expect(parseVndPrice("1.200.000đ/tháng")).toBeNull();
    expect(isInstallmentOrDeposit("Trả góp 0%")).toBe(true);
    expect(parseVndPrice("2.000.000", { contextText: "Trả góp hàng tháng" })).toBeNull();
  });
  it("loại đặt cọc", () => {
    expect(parseVndPrice("500.000", { contextText: "Đặt cọc trước" })).toBeNull();
  });
  it("loại giá máy nguyên bộ", () => {
    expect(parseVndPrice("25.000.000", { isBundle: true })).toBeNull();
  });
  it("loại giá ngoài khoảng hợp lý (<300k, >1.5 tỷ)", () => {
    expect(parseVndPrice("150.000đ")).toBeNull();
    expect(parseVndPrice("2.000.000.000đ")).toBeNull();
  });
  it("null khi không có dữ liệu", () => {
    expect(parseVndPrice(null)).toBeNull();
    expect(parseVndPrice("")).toBeNull();
  });
});

describe("median & priceStats", () => {
  it("median mảng lẻ", () => {
    expect(median([1, 2, 3, 4, 5])).toBe(3);
  });
  it("median mảng chẵn lấy trung bình cộng 2 phần tử giữa", () => {
    expect(median([1, 2, 3, 4])).toBe(3); // round((2+3)/2) = 3
    expect(median([10, 12, 14, 16])).toBe(13);
  });
  it("median rỗng trả null", () => {
    expect(median([])).toBeNull();
  });
  it("priceStats đầy đủ min/max/avg/median/count", () => {
    const s = priceStats([10, 12, 14, 16, 100]);
    expect(s).toEqual({ median: 14, min: 10, max: 100, avg: 30, count: 5 });
  });
});

describe("detectOutliers (MAD)", () => {
  it("kwargs: phát hiện giá lệch xa", () => {
    const flags = detectOutliers([10, 10.2, 10.5, 10.8, 11, 90]);
    expect(flags[5]).toBe(true);
    expect(flags.slice(0, 5).every((f) => !f)).toBe(true);
  });
  it("ít hơn 3 giá trị không đánh dấu", () => {
    expect(detectOutliers([10, 20])).toEqual([false, false]);
  });
  it("các giá bằng nhau không outlier", () => {
    expect(detectOutliers([10, 10, 10])).toEqual([false, false, false]);
  });
});

describe("buildPriceStats — quy tắc giá thị trường", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  const obs = "2026-12-16T09:00:00Z";
  it("chỉ dùng hàng còn hàng", () => {
    const s = buildPriceStats(
      [
        { retailerId: 1, price: 10, inStock: false, condition: "new", observedAt: obs },
        { retailerId: 2, price: 12, inStock: true, condition: "new", observedAt: obs },
      ],
      "new",
      now,
    );
    expect(s?.count).toBe(1);
    expect(s?.median).toBe(12);
  });
  it("tách hàng mới và hàng cũ", () => {
    const s = buildPriceStats(
      [
        { retailerId: 1, price: 20, inStock: true, condition: "new", observedAt: obs },
        { retailerId: 2, price: 8, inStock: true, condition: "used", observedAt: obs },
      ],
      "new",
      now,
    );
    expect(s?.median).toBe(20);
    expect(s?.count).toBe(1);
    const u = buildPriceStats(
      [
        { retailerId: 1, price: 20, inStock: true, condition: "new", observedAt: obs },
        { retailerId: 2, price: 8, inStock: true, condition: "used", observedAt: obs },
      ],
      "used",
      now,
    );
    expect(u?.median).toBe(8);
  });
  it("mỗi nhà bán lấy 1 giá (thấp nhất)", () => {
    const s = buildPriceStats(
      [
        { retailerId: 1, price: 20, inStock: true, condition: "new", observedAt: obs },
        { retailerId: 1, price: 18, inStock: true, condition: "new", observedAt: obs },
        { retailerId: 2, price: 22, inStock: true, condition: "new", observedAt: obs },
      ],
      "new",
      now,
    );
    expect(s?.min).toBe(18);
    expect(s?.max).toBe(22);
    expect(s?.count).toBe(2);
  });
  it("loại giá cũ hơn 72 giờ", () => {
    const s = buildPriceStats([{ retailerId: 1, price: 10, inStock: true, condition: "new", observedAt: "2026-12-10T09:00:00Z" }], "new", now);
    expect(s).toBeNull();
  });
});

describe("priceConfidence & freshness", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  it("1 nguồn thấp, 3 nguồn cao", () => {
    expect(priceConfidence(1, "2026-12-16T09:00:00Z", now)).toBeLessThan(0.5);
    expect(priceConfidence(3, "2026-12-16T09:00:00Z", now)).toBeGreaterThan(0.8);
  });
  it("quá 72h confidence = 0", () => {
    expect(priceConfidence(3, "2026-12-10T09:00:00Z", now)).toBe(0);
  });
  it("freshness flags", () => {
    expect(freshness("2026-12-16T09:00:00Z", now)).toBe("fresh");
    expect(freshness("2026-12-15T01:00:00Z", now)).toBe("needs_refresh");
    expect(freshness("2026-12-12T09:00:00Z", now)).toBe("stale");
    expect(freshness(null, now)).toBe("unknown");
  });
});
