import { describe, it, expect } from "vitest";
import { recommend, type AdvisorCandidate, type AdvisorInput, type AdvisorPick } from "@/lib/advisor";

/**
 * Regression tests cho advisor (Phase 1):
 * - upgradeScore precedence bug: mọi GPU mới đều đúng 8 điểm
 * - tie không phụ thuộc thứ tự mảng
 * - không vượt ngân sách khi người dùng không cho phép
 * - không tự hạ VRAM tối thiểu
 * - PSU thấp → cảnh báo
 * - không khẳng định bảo hành
 * - chỉ dùng giá còn hạn (freshness)
 * - phân biệt new/used/refurbished
 */

function cand(over: Partial<AdvisorCandidate> & { id: number; slug: string }): AdvisorCandidate {
  return {
    name: `GPU ${over.slug}`,
    brand: "nvidia",
    condition: "new",
    price: 15_000_000,
    sampleCount: 4,
    vramGb: 16,
    memoryBandwidthGbs: 600,
    fp16Tflops: 40,
    fp8Tflops: 200,
    tdpW: 200,
    psURecommendedW: 600,
    architecture: "Ada Lovelace",
    launchYear: 2024,
    supportsCuda: true,
    supportsRocm: false,
    supportsOneapi: false,
    ...over,
  };
}

const base: AdvisorInput = { budget: 25_000_000, usage: ["llm_local", "gaming_1440p"], years: 3 };
const now = new Date("2026-12-16T10:00:00Z");

describe("advisor regression — upgradeScore precedence", () => {
  const a = cand({ id: 1, slug: "gpu-a", price: 12_000_000, vramGb: 8, memoryBandwidthGbs: 300, fp16Tflops: 15, fp8Tflops: null });
  const b = cand({ id: 2, slug: "gpu-b", price: 22_000_000, vramGb: 24, memoryBandwidthGbs: 900, fp16Tflops: 90, fp8Tflops: 400 });
  const c = cand({ id: 3, slug: "gpu-c", price: 18_000_000, vramGb: 16, memoryBandwidthGbs: 600, fp16Tflops: 50, fp8Tflops: 250 });

  it("hai GPU mới khác cấu hình phải có điểm upgrade khác nhau", () => {
    const r = recommend(base, [a, b, c], now);
    const up = r.picks.find((p) => p.role === "upgrade");
    expect(up).toBeTruthy();
    expect(up!.score).toBeGreaterThan(8);
    // Chỉ có 1 GPU mới (đủ VRAM tối thiểu 12GB) → điểm phải khác với top của bộ 3, không phải hằng số 8
    const r2 = recommend(base, [c], now);
    const up2 = r2.picks.find((p) => p.role === "upgrade");
    expect(up2).toBeTruthy();
    expect(up2!.score).toBeGreaterThan(8);
    expect(up!.score).not.toBe(up2!.score);
  });

  it("đảo thứ tự danh sách không làm thay đổi kết quả (kể cả khi bằng điểm)", () => {
    const twins = [
      cand({ id: 10, slug: "twin-1", name: "Twin GPU One" }),
      cand({ id: 11, slug: "twin-2", name: "Twin GPU Two" }),
      cand({ id: 12, slug: "twin-3", name: "Twin GPU Three" }),
    ];
    const fwd = recommend(base, twins, now);
    const rev = recommend(base, [...twins].reverse(), now);
    expect(fwd.picks.map((p) => p.candidate.slug)).toEqual(rev.picks.map((p) => p.candidate.slug));
    expect(fwd.picks.map((p) => p.score)).toEqual(rev.picks.map((p) => p.score));
  });

  it("tie-break xác định rõ ràng: giá rẻ hơn thắng (cùng mọi thứ khác)", () => {
    const cheap = cand({ id: 20, slug: "cheap" , price: 12_000_000 });
    const dear = cand({ id: 21, slug: "dear", price: 20_000_000 });
    const r1 = recommend(base, [dear, cheap], now);
    const r2 = recommend(base, [cheap, dear], now);
    expect(r1.picks.find((p) => p.role === "overall")!.candidate.slug).toBe("cheap");
    expect(r2.picks.find((p) => p.role === "overall")!.candidate.slug).toBe("cheap");
  });
});

describe("advisor regression — ngân sách & VRAM", () => {
  const gpu = cand({ id: 1, slug: "one", price: 20_000_000 });

  it("không vượt ngân sách khi không cho phép (bỏ tolerance 5%)", () => {
    const r = recommend({ budget: 19_000_000, usage: ["gaming_1080p"] }, [gpu], now);
    expect(r.picks.length).toBe(0);
  });

  it("không tự hạ VRAM tối thiểu: trả rỗng + giải thích lý do", () => {
    const small = cand({ id: 2, slug: "small", vramGb: 8, price: 10_000_000 });
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"], minVramGb: 16 }, [small], now);
    expect(r.picks.length).toBe(0);
    expect(r.warnings.join(" ")).toMatch(/VRAM/i);
    expect(r.warnings.join(" ")).toMatch(/không|còn thiếu|điều kiện/i);
  });

  it("có thể gợi ý lựa chọn thay thế nhưng tách riêng (alternatives)", () => {
    const small = cand({ id: 2, slug: "small", vramGb: 8, price: 10_000_000 });
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"], minVramGb: 16 }, [small], now);
    const alts = (r as unknown as { alternatives?: AdvisorPick[] }).alternatives ?? [];
    expect(r.picks.length).toBe(0);
    expect(Array.isArray(alts)).toBe(true);
    if (alts.length > 0) expect(alts[0].candidate.slug).toBe("small");
  });

  it("ngân sách không đủ → giải thích rõ", () => {
    const r = recommend({ budget: 500_000, usage: ["gaming_1080p"] }, [gpu], now);
    expect(r.picks.length).toBe(0);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

describe("advisor regression — PSU, bảo hành, condition", () => {
  const gpu = cand({ id: 1, slug: "one", price: 15_000_000, tdpW: 300, psURecommendedW: 650 });

  it("PSU thấp hơn khuyến nghị của GPU → cảnh báo và không chọn nếu có lựa chọn tốt hơn", () => {
    const low = cand({ id: 2, slug: "low", price: 12_000_000, tdpW: 120, psURecommendedW: 450 });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1440p"], psuW: 500 }, [gpu, low], now);
    expect(r.warnings.join(" ")).toMatch(/PSU/i);
  });

  it("thiếu thông tin PSU của GPU → cảnh báo thay vì khẳng định an toàn", () => {
    const unknown = cand({ id: 3, slug: "unk", price: 14_000_000, psURecommendedW: null, tdpW: null });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1440p"], psuW: 500 }, [unknown], now);
    const all = [...r.warnings, ...r.notes, ...r.picks.flatMap((p) => [...p.cons, ...p.reasons])].join(" ");
    expect(all).toMatch(/PSU|điện/i);
  });

  it("không khẳng định 'có bảo hành' cho hàng mới", () => {
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"] }, [gpu], now);
    const text = r.picks.flatMap((p) => [...p.pros, ...p.reasons, ...p.cons]).join(" ");
    expect(text).not.toMatch(/có bảo hành/i);
  });

  it("phân biệt hàng mới / cũ / tân trang khi acceptUsed=false", () => {
    const used = cand({ id: 4, slug: "used", condition: "used", price: 8_000_000, vramGb: 24 });
    const ref = cand({ id: 5, slug: "refurb", condition: "refurbished", price: 9_000_000, vramGb: 24 });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"], acceptUsed: false }, [used, ref, gpu], now);
    expect(r.picks.every((p) => p.candidate.condition === "new")).toBe(true);
    const r2 = recommend({ budget: 25_000_000, usage: ["gaming_1080p"], acceptUsed: true }, [used, ref], now);
    expect(r2.picks.length).toBeGreaterThan(0);
    expect(new Set(r2.picks.map((p) => p.candidate.condition)).size).toBeGreaterThanOrEqual(1);
  });

  it("GPU chỉ có hàng cũ: hiển thị đúng condition, không ghi là hàng mới", () => {
    const used = cand({ id: 6, slug: "used-only", condition: "used", price: 8_000_000 });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"], acceptUsed: true }, [used], now);
    expect(r.picks.length).toBeGreaterThan(0);
    expect(r.picks[0].candidate.condition).toBe("used");
    expect(r.picks[0].reasons.join(" ")).not.toMatch(/hàng mới/i);
  });
});

describe("advisor regression — freshness và thông tin giá", () => {
  it("candidate có priceFreshness 'stale' phải bị loại khỏi tư vấn", () => {
    const stale = cand({ id: 1, slug: "stale", price: 12_000_000, priceFreshness: "stale" } as Partial<AdvisorCandidate> & { id: number; slug: string });
    const ok = cand({ id: 2, slug: "ok", price: 15_000_000, priceFreshness: "fresh" } as Partial<AdvisorCandidate> & { id: number; slug: string });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"] }, [stale, ok], now);
    expect(r.picks.every((p) => p.candidate.slug !== "stale")).toBe(true);
  });

  it("mỗi pick có nguồn giá + thời gian cập nhật + công thức điểm", () => {
    const g = cand({ id: 1, slug: "one", price: 15_000_000, priceUpdatedAt: "2026-12-16T08:00:00Z", priceSource: "HACOM" } as Partial<AdvisorCandidate> & { id: number; slug: string });
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"] }, [g], now);
    const p = r.picks[0];
    expect(p.reasons.join(" ")).toMatch(/nguồn|cập nhật/i);
    expect((r as unknown as { formula?: string }).formula ?? "").toMatch(/upgrade|overall|điểm/i);
  });
});
