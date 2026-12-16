import { describe, it, expect } from "vitest";
import { calcVram, assessFit, QUANT_BYTES, bandwidthBoundTps } from "@/lib/vram";
import { computeAiCapability, scoreVram, scoreBandwidth, scoreCompute } from "@/lib/ai";
import { recommend, type AdvisorCandidate } from "@/lib/advisor";

const llama8b = {
  totalParamsB: 8, activeParamsB: 8, layers: 32, hiddenSize: 4096,
  numKvHeads: 8, numAttentionHeads: 32, headDim: 128, contextLength: 131072,
};

describe("calcVram — công thức tính VRAM", () => {
  it("trọng số Q4 8B ≈ 4.2 GiB", () => {
    const r = calcVram({ model: llama8b, quant: "Q4", contextLength: 0, batchSize: 1, gpuCount: 1 });
    // 8e9 × 0.5625 / 1024^3 = 4.19
    expect(r.weightsGb).toBeGreaterThan(4.1);
    expect(r.weightsGb).toBeLessThan(4.3);
  });
  it("FP16 nặng gấp ~3.56 lần Q4", () => {
    const fp16 = calcVram({ model: llama8b, quant: "FP16", contextLength: 4096, batchSize: 1, gpuCount: 1 });
    const q4 = calcVram({ model: llama8b, quant: "Q4", contextLength: 4096, batchSize: 1, gpuCount: 1 });
    expect(fp16.weightsGb / q4.weightsGb).toBeCloseTo(2 / (4.5 / 8), 1);
  });
  it("KV cache tăng tuyến tính theo context & batch", () => {
    const a = calcVram({ model: llama8b, quant: "Q4", contextLength: 4096, batchSize: 1, gpuCount: 1 });
    const b = calcVram({ model: llama8b, quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 1 });
    const c = calcVram({ model: llama8b, quant: "Q4", contextLength: 4096, batchSize: 2, gpuCount: 1 });
    expect(b.kvCacheGb / a.kvCacheGb).toBeCloseTo(2, 2);
    expect(c.kvCacheGb / a.kvCacheGb).toBeCloseTo(2, 2);
    // KV 8B @4096: 2*32*8*128*4096*2 = 536,870,912 B = 0.5 GiB
    expect(a.kvCacheGb).toBeCloseTo(0.5, 2);
  });
  it("overhead tối thiểu 0.6 GB", () => {
    const r = calcVram({ model: { ...llama8b, totalParamsB: 0.5 }, quant: "Q4", contextLength: 512, batchSize: 1, gpuCount: 1 });
    expect(r.runtimeOverheadGb).toBeGreaterThanOrEqual(0.6);
  });
  it("chia đều cho nhiều GPU", () => {
    const one = calcVram({ model: llama8b, quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 1 });
    const two = calcVram({ model: llama8b, quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 2 });
    expect(two.totalGb).toBeCloseTo(one.totalGb, 2);
    expect(two.perGpuGb).toBeCloseTo(one.totalGb / 2, 1);
  });
  it("MoE dùng tổng tham số cho VRAM (không dùng active)", () => {
    const moe = { ...llama8b, totalParamsB: 30.5, activeParamsB: 3.3 };
    const r = calcVram({ model: moe, quant: "Q4", contextLength: 4096, batchSize: 1, gpuCount: 1 });
    expect(r.weightsGb).toBeGreaterThan(15); // 30.5 × 0.5625 / 1.0737 ≈ 15.97
  });
  it("QUANT_BYTES đúng thứ tự giảm dần", () => {
    const qs = ["FP16", "BF16", "Q8", "Q6", "Q5", "Q4", "Q3", "Q2"] as const;
    for (let i = 1; i < qs.length; i++) expect(QUANT_BYTES[qs[i]]).toBeLessThanOrEqual(QUANT_BYTES[qs[i - 1]]);
  });
});

describe("assessFit", () => {
  it("đủ VRAM dư → full_gpu", () => {
    expect(assessFit(10, 16).verdict).toBe("full_gpu");
    expect(assessFit(10, 16).fitsFull).toBe(true);
  });
  it("sát giới hạn", () => {
    expect(assessFit(15.5, 16).verdict).toBe("full_gpu");
    expect(assessFit(15.5, 16).fitsFull).toBe(true);
  });
  it("thiếu nhẹ → tight", () => {
    expect(assessFit(20, 16).verdict).toBe("tight");
    expect(assessFit(20, 16).fitsFull).toBe(false);
  });
  it("thiếu nặng → offload_needed", () => {
    expect(assessFit(40, 16).verdict).toBe("offload_needed");
  });
  it("không khả thi", () => {
    expect(assessFit(100, 16).verdict).toBe("not_viable");
  });
});

describe("computeAiCapability — điểm AI minh bạch", () => {
  const rtx5090 = { vramGb: 32, memoryBandwidthGbs: 1792, fp16Tflops: 104.8, fp8Tflops: 660, brand: "nvidia" as const, supportsCuda: true, supportsRocm: false, supportsOneapi: false, architecture: "Blackwell", launchYear: 2025, tdpW: 575 };
  const rtx4060 = { vramGb: 8, memoryBandwidthGbs: 272, fp16Tflops: 15.1, fp8Tflops: 120, brand: "nvidia" as const, supportsCuda: true, supportsRocm: false, supportsOneapi: false, architecture: "Ada Lovelace", launchYear: 2023, tdpW: 115 };
  const rx9070xt = { vramGb: 16, memoryBandwidthGbs: 640, fp16Tflops: 48, fp8Tflops: 190, brand: "amd" as const, supportsCuda: false, supportsRocm: true, supportsOneapi: false, architecture: "RDNA 4", launchYear: 2025, tdpW: 304 };

  it("RTX 5090 điểm cao hơn RTX 4060", () => {
    expect(computeAiCapability(rtx5090).score).toBeGreaterThan(computeAiCapability(rtx4060).score);
  });
  it("điểm trong khoảng 0..100", () => {
    for (const s of [rtx5090, rtx4060, rx9070xt]) {
      const c = computeAiCapability(s);
      expect(c.score).toBeGreaterThanOrEqual(0);
      expect(c.score).toBeLessThanOrEqual(100);
    }
  });
  it("AMD không bị ưu tiên hệ sinh thái so với CUDA khi cùng thông số", () => {
    const nv = computeAiCapability({ ...rx9070xt, brand: "nvidia", supportsCuda: true, supportsRocm: false });
    const amd = computeAiCapability(rx9070xt);
    expect(nv.breakdown.ecosystem).toBe(100);
    expect(amd.breakdown.ecosystem).toBe(60);
    expect(nv.score).toBeGreaterThan(amd.score);
  });
  it("hàm điểm thành phần đúng mốc", () => {
    expect(scoreVram(24)).toBe(90);
    expect(scoreVram(32)).toBe(100);
    expect(scoreBandwidth(500)).toBeCloseTo(55, 0);
    expect(scoreCompute(30)).toBeCloseTo(50, 0);
  });
  it("đánh giá tác vụ: 16GB chạy LLM khả thi, 8GB giới hạn", () => {
    expect(computeAiCapability(rx9070xt).tasks.llm.level).toBe("kha");
    expect(computeAiCapability(rtx4060).tasks.llm.level).toBe("co_gioi_han");
  });
  it("không tạo tokens/second từ hàm điểm", () => {
    expect(bandwidthBoundTps(1000, 5)).not.toBeNull();
    expect(bandwidthBoundTps(0, 5)).toBeNull();
  });
});

describe("recommend — thuật toán đề xuất GPU", () => {
  const cands: AdvisorCandidate[] = [
    { id: 1, slug: "rtx-4060-8gb", name: "GeForce RTX 4060 8GB", brand: "nvidia", condition: "new", price: 8_500_000, sampleCount: 5, vramGb: 8, memoryBandwidthGbs: 272, fp16Tflops: 15.1, fp8Tflops: 120, tdpW: 115, architecture: "Ada Lovelace", launchYear: 2023, supportsCuda: true, supportsRocm: false, supportsOneapi: false },
    { id: 2, slug: "rtx-4060-ti-16gb", name: "GeForce RTX 4060 Ti 16GB", brand: "nvidia", condition: "new", price: 16_000_000, sampleCount: 4, vramGb: 16, memoryBandwidthGbs: 288, fp16Tflops: 22, fp8Tflops: 176, tdpW: 165, architecture: "Ada Lovelace", launchYear: 2023, supportsCuda: true, supportsRocm: false, supportsOneapi: false },
    { id: 3, slug: "rtx-5070-12gb", name: "GeForce RTX 5070 12GB", brand: "nvidia", condition: "new", price: 19_000_000, sampleCount: 6, vramGb: 12, memoryBandwidthGbs: 672, fp16Tflops: 30, fp8Tflops: 228, tdpW: 250, architecture: "Blackwell", launchYear: 2025, supportsCuda: true, supportsRocm: false, supportsOneapi: false },
    { id: 4, slug: "rx-9070-xt-16gb", name: "Radeon RX 9070 XT 16GB", brand: "amd", condition: "new", price: 18_000_000, sampleCount: 4, vramGb: 16, memoryBandwidthGbs: 640, fp16Tflops: 38, fp8Tflops: 230, tdpW: 304, architecture: "RDNA 4", launchYear: 2025, supportsCuda: false, supportsRocm: true, supportsOneapi: false },
    { id: 5, slug: "rtx-5090-32gb", name: "GeForce RTX 5090 32GB", brand: "nvidia", condition: "new", price: 80_000_000, sampleCount: 5, vramGb: 32, memoryBandwidthGbs: 1792, fp16Tflops: 104, fp8Tflops: 660, tdpW: 575, architecture: "Blackwell", launchYear: 2025, supportsCuda: true, supportsRocm: false, supportsOneapi: false },
  ];
  const now = new Date("2026-12-16");

  it("đề xuất đủ 5 vai trò khi có lựa chọn", () => {
    const r = recommend({ budget: 25_000_000, usage: ["llm_local", "gaming_1440p"], years: 3 }, cands, now);
    expect(r.picks.map((p) => p.role).sort()).toEqual(["ai", "budget", "longevity", "overall", "upgrade"]);
  });
  it("lọc theo ngân sách", () => {
    const r = recommend({ budget: 10_000_000, usage: ["gaming_1080p"] }, cands, now);
    expect(r.considered).toBe(1);
    expect(r.picks.every((p) => p.candidate.price <= 10_500_000)).toBe(true);
  });
  it("lọc theo hãng ưu tiên", () => {
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"], preferredBrand: "amd" }, cands, now);
    expect(r.picks.every((p) => p.candidate.brand === "amd")).toBe(true);
  });
  it("lọc theo VRAM tối thiểu", () => {
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"], minVramGb: 16 }, cands, now);
    expect(r.picks.every((p) => p.candidate.vramGb >= 16)).toBe(true);
  });
  it("lọc theo điện năng tối đa", () => {
    const r = recommend({ budget: 25_000_000, usage: ["gaming_1080p"], maxPowerW: 170 }, cands, now);
    expect(r.picks.every((p) => (p.candidate.tdpW ?? 0) <= 170)).toBe(true);
  });
  it("lựa chọn AI tốt nhất là card có điểm AI cao nhất", () => {
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"] }, cands, now);
    const aiPick = r.picks.find((p) => p.role === "ai")!;
    expect(aiPick.candidate.vramGb).toBeGreaterThanOrEqual(16);
  });
  it("không có kết quả → picks rỗng + cảnh báo", () => {
    const r = recommend({ budget: 1_000_000, usage: ["llm_local"] }, cands, now);
    expect(r.picks.length).toBe(0);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
  it("mỗi pick có lý do, ưu điểm, nhược điểm", () => {
    const r = recommend({ budget: 25_000_000, usage: ["llm_local"] }, cands, now);
    for (const p of r.picks) {
      expect(p.reasons.length).toBeGreaterThan(0);
      expect(Array.isArray(p.pros)).toBe(true);
      expect(Array.isArray(p.cons)).toBe(true);
    }
  });
});
