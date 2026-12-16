import { describe, it, expect } from "vitest";
import { forecastGpu, VERDICT_LABELS, SCENARIO_LABELS, USAGE_LABELS, type Scenario, type UsageKey, type Horizon } from "@/lib/forecast";

const gpu = {
  vramGb: 16, memoryBandwidthGbs: 500, fp16Tflops: 30, launchYear: 2023, architecture: "Ada Lovelace",
  brand: "nvidia" as const, supportsCuda: true, supportsRocm: false, supportsOneapi: false, tdpW: 150,
};

describe("forecastGpu — dự báo theo kịch bản (Phase 5)", () => {
  const r = forecastGpu(gpu, new Date("2026-12-16"));

  it("có đầy đủ 9 nhu cầu × 3 mốc × 3 kịch bản", () => {
    const usages = Object.keys(r.cells) as UsageKey[];
    expect(usages.length).toBe(9);
    expect(Object.keys(USAGE_LABELS).sort()).toEqual(usages.sort());
    for (const u of usages) {
      for (const h of [1, 3, 5] as Horizon[]) {
        for (const sc of ["optimistic", "base", "conservative"] as Scenario[]) {
          const c = r.cells[u][h][sc];
          expect(c).toBeDefined();
          expect(c.reason.length).toBeGreaterThan(10);
          expect(VERDICT_LABELS[c.verdict]).toBeDefined();
        }
      }
    }
    expect(Object.keys(SCENARIO_LABELS)).toEqual(["optimistic", "base", "conservative"]);
  });

  it("kịch bản thận trọng không lạc quan hơn kịch bản lạc quan (cùng nhu cầu, cùng mốc)", () => {
    const order: Record<string, number> = { very_fit: 3, fit: 2, limited: 1, not_recommended: 0, insufficient_data: 0 };
    for (const u of Object.keys(r.cells) as UsageKey[]) {
      for (const h of [1, 3, 5] as Horizon[]) {
        expect(order[r.cells[u][h].conservative.verdict]).toBeLessThanOrEqual(order[r.cells[u][h].optimistic.verdict]);
      }
    }
  });

  it("5 năm không lạc quan hơn 1 năm (cùng kịch bản cơ sở)", () => {
    const order: Record<string, number> = { very_fit: 3, fit: 2, limited: 1, not_recommended: 0, insufficient_data: 0 };
    for (const u of Object.keys(r.cells) as UsageKey[]) {
      expect(order[r.cells[u][5].base.verdict]).toBeLessThanOrEqual(order[r.cells[u][1].base.verdict]);
    }
  });

  it("KHÔNG còn tỷ lệ tin cậy chưa kiểm định (75%/50%/30%) và không khẳng định 'không giới hạn'", () => {
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/Mức tin cậy|confidence/);
    expect(text).not.toMatch(/75%|30%/);
    expect(text).not.toMatch(/không giới hạn trong \d+ năm/i);
    expect(r.assumptions.join(" ")).toMatch(/kịch bản/i);
  });

  it("có giả định, hạn chế, và các yếu tố ảnh hưởng (không tuyệt đối)", () => {
    expect(r.assumptions.length).toBeGreaterThanOrEqual(3);
    expect(r.limitations.length).toBeGreaterThanOrEqual(3);
    expect(r.limitations.join(" ")).toMatch(/Chưa có mô hình thống kê|kiểm định/);
    expect(r.factors.length).toBeGreaterThanOrEqual(5);
    const factorLabels = r.factors.map((f) => f.label).join(" ");
    for (const k of ["VRAM", "Tuổi kiến trúc", "phần mềm", "Điện năng", "Xu hướng nhu cầu bộ nhớ", "mất giá"]) expect(factorLabels).toContain(k);
    const vramFactor = r.factors.find((f) => f.label === "Giới hạn VRAM")!;
    expect(vramFactor.value).not.toMatch(/không giới hạn/i);
  });

  it("GPU 24GB không nhận nhãn 'không giới hạn' (kịch bản thận trọng 5 năm có thể limited)", () => {
    const big = forecastGpu({ ...gpu, vramGb: 24 }, new Date("2026-12-16"));
    const text = JSON.stringify(big);
    expect(text).not.toMatch(/không giới hạn/i);
    // 24GB: 1 năm lạc quan đạt, 5 năm thận trọng không thể là very_fit
    expect(["very_fit", "fit", "limited"]).toContain(big.cells.video_ai[1].optimistic.verdict);
    expect(big.cells.llm_local[1].optimistic.verdict).toBe("very_fit");
    expect(["limited", "not_recommended"]).toContain(big.cells.video_ai[5].conservative.verdict);
  });

  it("GPU thiếu thông số cơ bản → insufficient_data", () => {
    const bare = forecastGpu({ ...gpu, launchYear: null, memoryBandwidthGbs: null, fp16Tflops: null }, new Date("2026-12-16"));
    expect(bare.cells.llm_local[3].base.verdict).toBe("insufficient_data");
  });

  it("kịch bản thận trọng phạt kiến trúc cũ sớm hơn (GPU 2019 ở mốc +5 năm)", () => {
    const old = forecastGpu({ ...gpu, vramGb: 24, launchYear: 2019, architecture: "Turing" }, new Date("2026-12-16"));
    // tuổi 7 + 5 = 12 > archDropAfterYears của cả 3 kịch bản → không very_fit
    expect(old.cells.llm_local[5].conservative.verdict).not.toBe("very_fit");
    expect(old.cells.llm_local[5].conservative.reason).toMatch(/kiến trúc|mất hỗ trợ|tuổi/);
  });
});
