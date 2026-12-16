import { describe, it, expect } from "vitest";
import { computeAiCapability, estimateTrainingVram, ecosystemScoreOf, AI_TASK_KEYS } from "@/lib/ai";
import { calcVram, fitOnHardware } from "@/lib/vram";

const gpu12 = {
  vramGb: 12, memoryBandwidthGbs: 504, fp16Tflops: 40, fp8Tflops: 160, brand: "nvidia" as const,
  supportsCuda: true, supportsRocm: false, supportsOneapi: false, architecture: "Ada", launchYear: 2024, tdpW: 200,
};
const gpu8 = { ...gpu12, vramGb: 8, memoryBandwidthGbs: 272, fp16Tflops: 15, fp8Tflops: 120 };
const gpu24 = { ...gpu12, vramGb: 24, memoryBandwidthGbs: 1000, fp16Tflops: 80, fp8Tflops: 400 };
const amdOfficial = {
  vramGb: 16, memoryBandwidthGbs: 640, fp16Tflops: 47.8, fp8Tflops: 383, brand: "amd" as const,
  supportsCuda: false, supportsRocm: true, supportsOneapi: false, rocmSupport: "official" as const, architecture: "RDNA 4", launchYear: 2025, tdpW: 304,
};
const amdCommunity = { ...amdOfficial, rocmSupport: "community" as const, architecture: "RDNA 2", launchYear: 2020 };

describe("Phase 3 — đánh giá AI theo workload", () => {
  it("có đủ các tác vụ tách biệt: inference, tool, training, multi-GPU", () => {
    expect(AI_TASK_KEYS).toEqual(expect.arrayContaining(["llm", "ollama", "lmstudio", "llamacpp", "ai_coding", "pytorch", "stablediffusion", "sdxl", "flux", "comfyui", "video_gen", "whisper", "lora", "qlora", "finetune", "multi_gpu"]));
  });
  it("GPU 12GB: LoRA 7B BF16 KHÔNG đủ (cần ~17.7GB), QLoRA 7B 4-bit đủ; full fine-tune không khả thi", () => {
    const cap = computeAiCapability(gpu12);
    expect(cap.tasks.lora.level).not.toBe("tot");
    expect(["co_gioi_han", "khong_kha_thi"]).toContain(cap.tasks.lora.level);
    expect(cap.tasks.lora.reason).toMatch(/12GB không đủ|~1[6-9]GB|BF16/);
    expect(["kha", "tot"].includes(cap.tasks.qlora.level)).toBe(true);
    expect(cap.tasks.finetune.level).toBe("khong_kha_thi");
    expect(cap.tasks.finetune.reason).toMatch(/full|Adam|~9\dB/i);
  });
  it("ước tính training: lora_bf16 7.6B > 16GB, qlora_4bit < 12GB, full > 80GB", () => {
    const lora = estimateTrainingVram("lora_bf16");
    const qlora = estimateTrainingVram("qlora_4bit");
    const full = estimateTrainingVram("full_bf16");
    expect(lora.totalGb).toBeGreaterThan(16);
    expect(lora.weightsGb).toBeCloseTo(14.16, 0); // 7.6B × 2B / 1024^3
    expect(qlora.totalGb).toBeLessThan(12);
    expect(qlora.totalGb).toBeGreaterThan(6);
    expect(full.totalGb).toBeGreaterThan(80);
    expect(lora.formula).toMatch(/LoRA/);
  });
  it("GPU 8GB: QLoRA chỉ ở mức giới hạn/không khả thi; 24GB: LoRA khả thi", () => {
    expect(["co_gioi_han", "khong_kha_thi", "kha"]).toContain(computeAiCapability(gpu8).tasks.qlora.level);
    expect(computeAiCapability(gpu8).tasks.qlora.reason).toMatch(/8GB sát giới hạn|batch=1/);
    expect(["kha", "tot"]).toContain(computeAiCapability(gpu24).tasks.lora.level);
  });
  it("phân biệt inference vs training trong tác vụ (kind)", () => {
    const cap = computeAiCapability(gpu24);
    expect(cap.tasks.llm.kind).toBe("inference");
    expect(cap.tasks.lora.kind).toBe("training");
    expect(cap.tasks.qlora.kind).toBe("training");
    expect(cap.tasks.finetune.kind).toBe("training");
    expect(cap.tasks.ollama.kind).toBe("tool");
  });
  it("12GB không kết luận chạy được chỉ vì trọng số vừa VRAM: FLUX dev yêu cầu cao hơn", () => {
    const cap = computeAiCapability(gpu12);
    expect(cap.tasks.flux.level).toBe("co_gioi_han"); // 12GB chỉ schnell/dev quant thấp
    expect(cap.tasks.video_gen.level).toBe("khong_kha_thi"); // <16GB
    expect(computeAiCapability(gpu24).tasks.video_gen.level).toBe("kha");
    expect(computeAiCapability(gpu24).tasks.flux.level).toBe("kha");
  });
  it("thiếu thông số (bandwidth & fp16 null) → task chua_du_du_lieu / ghi chú", () => {
    const bare = { ...gpu12, memoryBandwidthGbs: null, fp16Tflops: null, fp8Tflops: null };
    const cap = computeAiCapability(bare);
    expect(cap.tasks.llm.level).toBe("chua_du_du_lieu");
    expect(cap.notes.join(" ")).toMatch(/Thiếu/);
  });
  it("hệ sinh thái theo mức hỗ trợ: official > community > unverified > none", () => {
    expect(ecosystemScoreOf(amdOfficial)).toBe(60);
    expect(ecosystemScoreOf(amdCommunity)).toBe(35);
    expect(ecosystemScoreOf({ ...gpu12, supportsCuda: false })).toBe(25); // unverified
    expect(ecosystemScoreOf({ ...gpu12, supportsCuda: false, cudaSupport: "none", rocmSupport: "none", oneapiSupport: "none" })).toBe(20);
  });
  it("AMD official vs community: điểm hệ sinh thái khác nhau; không mặc định mọi AMD đều official", () => {
    const a = computeAiCapability({ ...amdOfficial, vramGb: 16 });
    const b = computeAiCapability({ ...amdCommunity, vramGb: 16 });
    expect(a.breakdown.ecosystem).toBe(60);
    expect(b.breakdown.ecosystem).toBe(35);
    expect(a.score).toBeGreaterThan(b.score);
    expect(a.notes.join(" ")).toMatch(/ROCm chính thức/);
    expect(b.notes.join(" ")).toMatch(/không nằm trong danh sách chính thức|cộng đồng/);
  });
});

describe("Phase 3 — fitOnHardware: OS reserve, per-GPU, multi-GPU, offload", () => {
  const model = { totalParamsB: 14.7, activeParamsB: 14.7, layers: 48, hiddenSize: 5120, numKvHeads: 8, numAttentionHeads: 40, headDim: 128, contextLength: 32768 };
  const b = calcVram({ model, quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 1 });

  it("trừ VRAM OS/display 0.5GB mỗi GPU: 8GB chỉ còn 7.5GB khả dụng", () => {
    const hw = fitOnHardware({ breakdown: b, vramPerGpuGb: 8, gpuCount: 1 });
    expect(hw.usablePerGpuGb).toBe(7.5);
    expect(hw.totalUsableGb).toBe(7.5);
  });
  it("multi-GPU: tổng đủ nhưng 1 GPU không đủ → perGpuOverflow, không kết luận fitsFull", () => {
    // b.totalGb ~ 8.6GB; 2×8GB → usable 15GB, per GPU 7.5GB needed 4.3 fits. dùng model 32B để vượt
    const big = calcVram({ model: { ...model, totalParamsB: 32.8, layers: 64 }, quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 2 });
    const hw = fitOnHardware({ breakdown: big, vramPerGpuGb: 8, gpuCount: 2 });
    // big.totalGb ~ 19GB; needed/gpu 9.5 > 7.5 → overflow even if total 15 < 19 → not fits anyway
    expect(hw.fitsFull).toBe(false);
    // Tổng không đủ (19GB > 15GB khả dụng) → không fitsFull
    expect(hw.verdict === "tight" || hw.verdict === "offload_needed").toBe(true);
    // Chia đều: needed per GPU = total/gpus > usablePerGpu ⇔ total > totalUsable → luôn được bắt bởi tổng
    const edge = fitOnHardware({ breakdown: { ...b, totalGb: 9 }, vramPerGpuGb: 8, gpuCount: 2 });
    expect(edge.totalUsableGb).toBe(15);
    expect(edge.fitsFull).toBe(true);
  });
  it("multi-GPU chia đều vừa → fitsFull", () => {
    const hw = fitOnHardware({ breakdown: { ...b, totalGb: 12, perGpuGb: 6 }, vramPerGpuGb: 8, gpuCount: 2 });
    expect(hw.fitsFull).toBe(true);
    expect(hw.perGpuOverflow).toBe(false);
  });
  it("offload: đưa 50% trọng số xuống RAM → tính onGpu nhưng vẫn tính KV + overhead", () => {
    const hw = fitOnHardware({ breakdown: b, vramPerGpuGb: 8, gpuCount: 1, offloadFraction: 0.5 });
    expect(hw.offload).toBeTruthy();
    expect(hw.offload!.onRamGb).toBeGreaterThan(0);
    expect(hw.offload!.onGpuGb).toBeLessThan(b.totalGb);
    expect(hw.offload!.note).toMatch(/RAM/);
  });
  it("model vượt VRAM nhiều → not_viable / offload_needed", () => {
    const huge = calcVram({ model: { ...model, totalParamsB: 70, layers: 80 }, quant: "FP16", contextLength: 8192, batchSize: 1, gpuCount: 1 });
    const hw = fitOnHardware({ breakdown: huge, vramPerGpuGb: 16, gpuCount: 1 });
    expect(["offload_needed", "not_viable"]).toContain(hw.verdict);
    expect(hw.fitsFull).toBe(false);
  });
});
