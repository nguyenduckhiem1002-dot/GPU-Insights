export interface AiGpuSpec {
  vramGb: number;
  memoryBandwidthGbs: number | null;
  fp16Tflops: number | null;
  fp8Tflops: number | null;
  brand: "nvidia" | "amd" | "intel" | "unknown";
  supportsCuda: boolean;
  supportsRocm: boolean;
  supportsOneapi: boolean;
  /** hỗ trợ chính thức / cộng đồng / không / chưa xác minh (Phase 2) */
  cudaSupport?: "official" | "community" | "none" | "unverified" | null;
  rocmSupport?: "official" | "community" | "none" | "unverified" | null;
  oneapiSupport?: "official" | "community" | "none" | "unverified" | null;
  architecture: string | null;
  launchYear: number | null;
  tdpW: number | null;
}

export interface AiCapability {
  score: number; // 0..100
  tier: "flagship" | "strong" | "mid" | "entry" | "limited";
  label: string;
  breakdown: {
    vram: number;
    bandwidth: number;
    compute: number;
    ecosystem: number;
    precision: number;
  };
  tasks: Record<string, TaskCapability>;
  notes: string[];
}

export interface TaskCapability {
  level: "tot_t" | "tot" | "kha" | "co_gioi_han" | "khong_kha_thi" | "chua_du_du_lieu";
  label: string;
  reason: string;
  /** "inference" | "training" | "tool" — phân biệt inference với training */
  kind?: "inference" | "training" | "tool";
}

export const TASK_LABELS: Record<string, string> = {
  llm: "LLM inference",
  ollama: "Ollama",
  lmstudio: "LM Studio",
  llamacpp: "llama.cpp",
  ai_coding: "AI Coding",
  pytorch: "PyTorch (inference)",
  stablediffusion: "Stable Diffusion",
  sdxl: "SDXL",
  flux: "FLUX",
  comfyui: "ComfyUI",
  video_gen: "AI Video",
  whisper: "Whisper",
  lora: "Fine-tune LoRA",
  qlora: "QLoRA",
  finetune: "Fine-tuning (full)",
  multi_gpu: "Multi-GPU",
};

export const AI_TASK_KEYS = Object.keys(TASK_LABELS);
export const AI_TASK_LABELS = TASK_LABELS;

/** Mức độ phù hợp theo ngưỡng VRAM: [tot, kha, co_gioi_han, khong_kha_thi] */
function levelForVram(vram: number, thresholds: [number, number, number, number]): TaskCapability["level"] {
  const [tot, kha, gioiHan, khong] = thresholds;
  if (vram >= tot) return "tot";
  if (vram >= kha) return "kha";
  if (vram >= gioiHan) return "co_gioi_han";
  if (vram < khong) return "khong_kha_thi";
  return "co_gioi_han";
}

function supportOf(status: string | null | undefined, legacyBool: boolean): "official" | "community" | "none" | "unverified" {
  if (status === "official" || status === "community" || status === "none" || status === "unverified") return status;
  return legacyBool ? "official" : "unverified";
}

/** Điểm hệ sinh thái từ mức hỗ trợ framework (official/community/none/unverified). */
export function ecosystemScoreOf(spec: AiGpuSpec): number {
  const cuda = supportOf(spec.cudaSupport, spec.supportsCuda);
  const rocm = supportOf(spec.rocmSupport, spec.supportsRocm);
  const oneapi = supportOf(spec.oneapiSupport, spec.supportsOneapi);
  if (cuda === "official") return 100;
  if (rocm === "official") return 60;
  if (oneapi === "official") return 50;
  if (rocm === "community" || cuda === "community" || oneapi === "community") return 35;
  if (cuda === "unverified" || rocm === "unverified" || oneapi === "unverified") return 25;
  return 20; // none
}

/* ===================== Ước tính bộ nhớ training ===================== */

/** Số tham số của model 7B (tỷ) dùng làm mốc tham chiếu cho đánh giá LoRA/QLoRA/fine-tune. */
export const REFERENCE_MODEL_B = 7.6;

export interface TrainMemoryEstimate {
  /**
   * bytes/param cho trọng số gốc: BF16 LoRA = 2; QLoRA 4-bit (NF4) ≈ 0.55; full fine-tune = 2 (weights) + 2 (grad) + 8 (Adam fp32)
   */
  weightsGb: number;
  /** bộ nhớ cho adapter LoRA + optimizer + gradient (chỉ với LoRA/QLoRA) hoặc grad + optimizer (full) */
  optimizerGb: number;
  /** activation ước tính (đã bật gradient checkpointing) */
  activationsGb: number;
  totalGb: number;
  formula: string;
}

/**
 * Ước tính VRAM cần để fine-tune model ~7.6B tham số.
 * - LoRA (16-bit): base weights BF16 = 2B/param (15.2GB) + adapter/optimizer/activation ~3GB → ≈18GB → 12GB KHÔNG đủ.
 * - QLoRA (4-bit NF4): base ≈0.55B/param (≈4.2GB) + adapter/optimizer/activation ~4GB → ≈8-9GB.
 * - Full fine-tune (16-bit Adam): weights 2 + grad 2 + Adam m/ v fp32 8 = 12B/param → ≈91GB + activations → cần GPU 80GB+ / multi-GPU.
 * Đây là ước tính kỹ thuật (không phải benchmark); thư viện (PEFT/bitsandbytes) có thể tiết kiệm thêm.
 */
export function estimateTrainingVram(mode: "lora_bf16" | "qlora_4bit" | "full_bf16", paramsB: number = REFERENCE_MODEL_B): TrainMemoryEstimate {
  if (mode === "lora_bf16") {
    const weightsGb = (paramsB * 1e9 * 2) / 1024 ** 3;
    const optimizerGb = (paramsB * 1e9 * 0.005 * (2 + 4 + 4)) / 1024 ** 3; // ~0.5% adapter params, grad(2) + Adam fp32(8)
    const activationsGb = 2.0; // gradient checkpointing, seq 2048
    return {
      weightsGb: round2(weightsGb), optimizerGb: round2(optimizerGb), activationsGb,
      totalGb: round2(weightsGb + optimizerGb + activationsGb),
      formula: "LoRA BF16: 2 B/param (base) + ~0.5% params adapter (grad+Adam fp32) + ~2GB activation (checkpointing)",
    };
  }
  if (mode === "qlora_4bit") {
    const weightsGb = (paramsB * 1e9 * 0.55) / 1024 ** 3; // NF4 4-bit + quantization constants ≈ 0.55 B/param
    const optimizerGb = (paramsB * 1e9 * 0.01 * (2 + 4 + 4)) / 1024 ** 3; // ~1% params adapter
    const activationsGb = 2.0;
    return {
      weightsGb: round2(weightsGb), optimizerGb: round2(optimizerGb), activationsGb,
      totalGb: round2(weightsGb + optimizerGb + activationsGb),
      formula: "QLoRA 4-bit NF4: ~0.55 B/param (base) + ~1% params adapter (grad+Adam fp32) + ~2GB activation",
    };
  }
  const weightsGb = (paramsB * 1e9 * 2) / 1024 ** 3;
  const optimizerGb = (paramsB * 1e9 * (2 + 8)) / 1024 ** 3; // grad fp16(2) + Adam m,v fp32 (8)
  const activationsGb = 6.0;
  return {
    weightsGb: round2(weightsGb), optimizerGb: round2(optimizerGb), activationsGb,
    totalGb: round2(weightsGb + optimizerGb + activationsGb),
    formula: "Full fine-tune BF16 (Adam): weights 2 + grad 2 + Adam m/v fp32 8 = 12 B/param + activation",
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Điểm AI minh bạch = weighted sum:
 *  - vram 35%: 8GB=30, 12GB=55, 16GB=72, 24GB=90, 32GB=100 (nội suy tuyến tính)
 *  - bandwidth 25%: 250GB/s=30, 500GB/s=55, 800GB/s=75, 1000GB/s=90, 1800GB/s=100
 *  - compute (FP16 TFLOPS) 20%: 10T=25, 30T=50, 80T=80, 150T+=100
 *  - ecosystem 10%: CUDA official=100, ROCm official=60, oneAPI official=50, community=35, unverified=25, none=20
 *  - precision 10%: FP8=100, có FP16=75, còn lại 40
 * Không so sánh trực tiếp số CUDA core / stream processor / Xe core.
 */
export function computeAiCapability(spec: AiGpuSpec): AiCapability {
  const vramScore = scoreVram(spec.vramGb);
  const bwScore = scoreBandwidth(spec.memoryBandwidthGbs);
  const computeScore = scoreCompute(spec.fp16Tflops);
  const ecosystemScore = ecosystemScoreOf(spec);
  const precisionScore = spec.fp8Tflops && spec.fp8Tflops > 0 ? 100 : spec.fp16Tflops && spec.fp16Tflops > 0 ? 75 : 40;

  const score = Math.round(vramScore * 0.35 + bwScore * 0.25 + computeScore * 0.2 + ecosystemScore * 0.1 + precisionScore * 0.1);

  const tier: AiCapability["tier"] = score >= 85 ? "flagship" : score >= 70 ? "strong" : score >= 55 ? "mid" : score >= 40 ? "entry" : "limited";

  const notes: string[] = [];
  const rocm = supportOf(spec.rocmSupport, spec.supportsRocm);
  if (spec.brand === "amd") {
    if (rocm === "official") notes.push("ROCm chính thức hỗ trợ GPU này (theo tài liệu AMD).");
    else if (rocm === "community") notes.push("ROCm không nằm trong danh sách chính thức — chỉ cộng đồng (TheRock nightly builds) hỗ trợ.");
    else notes.push("ROCm chưa xác minh hỗ trợ cho GPU này.");
  }
  if (spec.brand === "intel") notes.push("oneAPI (SYCL) là hệ sinh thái chính thức; llama.cpp/Ollama có backend SYCL tùy phiên bản.");
  if (spec.vramGb < 8) notes.push("VRAM dưới 8GB rất hạn chế cho LLM local hiện đại.");
  if (spec.memoryBandwidthGbs == null || spec.fp16Tflops == null) notes.push("Thiếu một số thông số (băng thông hoặc FP16) — điểm chỉ là ước lượng thấp.");

  const unknown = spec.memoryBandwidthGbs == null && spec.fp16Tflops == null;

  const tasks: Record<string, TaskCapability> = {};
  const llmLevel = levelForVram(spec.vramGb, [24, 16, 8, 6]);
  const llmReason =
    llmLevel === "tot"
      ? "≥24GB VRAM chạy model 30B+ Q4; 70B cần multi-GPU hoặc offload một phần."
      : llmLevel === "kha"
        ? "16GB chạy model 8–14B Q4/Q5; 20B+ cần quant thấp."
        : llmLevel === "co_gioi_han"
          ? "8GB chạy model ≤8B Q4; model lớn hơn cần offload sang RAM (chậm)."
          : "Dưới 8GB chỉ chạy model nhỏ ≤3B Q4.";

  const backendNote = `Backend: ${spec.supportsCuda ? "CUDA" : rocm === "official" ? "ROCm chính thức" : rocm === "community" ? "ROCm cộng đồng/Vulkan" : spec.supportsOneapi ? "oneAPI/SYCL hoặc Vulkan" : "Vulkan"}.`;

  tasks.llm = { level: unknown ? "chua_du_du_lieu" : llmLevel, label: TASK_LABELS.llm, reason: `${llmReason} (inference)`, kind: "inference" };
  tasks.ollama = { level: unknown ? "chua_du_du_lieu" : llmLevel, label: TASK_LABELS.ollama, reason: `${llmReason} ${backendNote}`, kind: "tool" };
  tasks.lmstudio = { level: unknown ? "chua_du_du_lieu" : llmLevel, label: TASK_LABELS.lmstudio, reason: `${llmReason} ${backendNote}`, kind: "tool" };
  tasks.llamacpp = { level: unknown ? "chua_du_du_lieu" : llmLevel, label: TASK_LABELS.llamacpp, reason: `${llmReason} ${backendNote}`, kind: "tool" };
  tasks.pytorch = {
    level: unknown ? "chua_du_du_lieu" : spec.supportsCuda ? llmLevel : rocm === "official" ? (llmLevel === "tot" ? "kha" : llmLevel) : rocm === "community" ? "co_gioi_han" : "co_gioi_han",
    label: TASK_LABELS.pytorch,
    reason: `PyTorch inference: ${spec.supportsCuda ? "CUDA chính thức (cu121/cu124)" : rocm === "official" ? "ROCm chính thức" : rocm === "community" ? "ROCm chỉ cộng đồng — cần build tùy biến" : spec.supportsOneapi ? "Intel Extension for PyTorch (oneAPI)" : "chưa xác minh"}. VRAM như LLM inference.`,
    kind: "inference",
  };
  tasks.ai_coding = {
    level: spec.vramGb >= 12 ? "kha" : spec.vramGb >= 8 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.ai_coding,
    reason: "AI Coding local dùng model 7–14B Q4/Q5 (~5–10GB VRAM cùng KV cache 16–32K). 12GB+ thoải mái hơn; 8GB chỉ model 7B Q4 với context ngắn.",
    kind: "inference",
  };

  const diffLevel = levelForVram(spec.vramGb, [16, 8, 6, 4]);
  tasks.stablediffusion = {
    level: diffLevel,
    label: TASK_LABELS.stablediffusion,
    reason:
      diffLevel === "tot" ? "≥16GB VRAM phù hợp SD1.5/SDXL ở độ phân giải cao (1024px+, batch nhỏ)."
        : diffLevel === "kha" ? "8GB chạy SDXL 1024px ổn định; SD1.5 rất nhẹ."
          : diffLevel === "co_gioi_han" ? "6GB chạy SD1.5/SDXL cơ bản." : "Dưới 6GB giới hạn cho SD.",
    kind: "inference",
  };
  tasks.sdxl = {
    level: spec.vramGb >= 12 ? "tot" : spec.vramGb >= 8 ? "kha" : spec.vramGb >= 6 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.sdxl,
    reason: spec.vramGb >= 12 ? "12GB+ chạy SDXL 1024px + refiner/batch nhỏ." : spec.vramGb >= 8 ? "8GB chạy SDXL 1024px (nhớ tắt refiner)." : spec.vramGb >= 6 ? "6GB chạy SDXL với --medvram hoặc độ phân giải thấp." : "Không đủ VRAM cho SDXL.",
    kind: "inference",
  };
  tasks.flux = {
    level: spec.vramGb >= 16 ? "kha" : spec.vramGb >= 12 ? "co_gioi_han" : spec.vramGb >= 8 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.flux,
    reason:
      spec.vramGb >= 24 ? "24GB+ chạy FLUX.1 dev FP8/BF16 thoải mái."
        : spec.vramGb >= 16 ? "16GB chạy FLUX.1 dev FP8 hoặc GGUF Q4/Q5."
          : spec.vramGb >= 12 ? "12GB chạy FLUX.1 schnell, hoặc dev FP8/GGUF Q4 (sát giới hạn)."
            : spec.vramGb >= 8 ? "8GB chỉ FLUX schnell / dev GGUF Q3-Q4, chậm và dễ OOM."
              : "Không đủ VRAM cho FLUX.",
    kind: "inference",
  };
  tasks.comfyui = { level: diffLevel, label: TASK_LABELS.comfyui, reason: `ComfyUI: ${spec.supportsCuda ? "hỗ trợ CUDA chính thức, mọi node." : "cần backend tương thích (DirectML/ROCm/SYCL tùy node)."} VRAM theo model ảnh/video đang chạy.`, kind: "tool" };
  tasks.image_gen = { level: diffLevel, label: TASK_LABELS.image_gen, reason: tasks.sdxl.reason, kind: "inference" };
  tasks.video_gen = {
    level: spec.vramGb >= 24 ? "kha" : spec.vramGb >= 16 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.video_gen,
    reason: spec.vramGb >= 24 ? "24GB+ chạy Wan 2.x 480p/720p quant thấp, clip ngắn." : spec.vramGb >= 16 ? "16GB có giới hạn — quant thấp, clip ngắn, dễ chậm." : "Tạo video AI yêu cầu ≥16GB VRAM thực tế (24GB+ khuyến nghị).",
    kind: "inference",
  };
  tasks.whisper = {
    level: spec.vramGb >= 6 ? "tot" : spec.vramGb >= 4 ? "kha" : "co_gioi_han",
    label: TASK_LABELS.whisper,
    reason: spec.vramGb >= 6 ? "≥6GB chạy Whisper large-v3 thoải mái." : spec.vramGb >= 4 ? "4GB chạy Whisper medium/small, large-v3 sát giới hạn." : "Chỉ Whisper tiny/base.",
    kind: "inference",
  };

  // --- Training: ước tính bộ nhớ đầy đủ cho model ~7.6B ---
  const lora = estimateTrainingVram("lora_bf16");
  const qlora = estimateTrainingVram("qlora_4bit");
  const full = estimateTrainingVram("full_bf16");

  tasks.lora = {
    level: spec.vramGb >= 24 ? "tot" : spec.vramGb >= lora.totalGb ? "kha" : spec.vramGb >= lora.totalGb * 0.8 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.lora,
    reason: `LoRA 7B BF16 cần ~${lora.totalGb}GB VRAM (${lora.formula}): base ${lora.weightsGb} + optimizer ${lora.optimizerGb} + activation ~${lora.activationsGb}GB. 12GB không đủ cho 7B BF16; cần ≥${Math.ceil(lora.totalGb)}GB (hoặc QLoRA).`,
    kind: "training",
  };
  tasks.qlora = {
    level: spec.vramGb >= qlora.totalGb * 1.5 ? "tot" : spec.vramGb >= qlora.totalGb ? "kha" : spec.vramGb >= qlora.totalGb * 0.8 ? "co_gioi_han" : "khong_kha_thi",
    label: TASK_LABELS.qlora,
    reason: `QLoRA 7B 4-bit cần ~${qlora.totalGb}GB VRAM (${qlora.formula}): base ${qlora.weightsGb} + optimizer ${qlora.optimizerGb} + activation ~${qlora.activationsGb}GB. 8GB sát giới hạn (batch=1, seq ngắn); 12–16GB khả thi.`,
    kind: "training",
  };
  tasks.finetune = {
    level: spec.vramGb >= full.totalGb ? "kha" : "khong_kha_thi",
    label: TASK_LABELS.finetune,
    reason: `Full fine-tune 7B BF16 (Adam) cần ~${full.totalGb}GB VRAM (${full.formula}). GPU tiêu dùng đơn lẻ không đủ — dùng LoRA/QLoRA hoặc multi-GPU chuyên dụng.`,
    kind: "training",
  };

  const canMultiGpu = spec.supportsCuda || rocm === "official";
  tasks.multi_gpu = {
    level: spec.vramGb >= 24 && canMultiGpu ? "kha" : canMultiGpu ? (spec.vramGb >= 16 ? "co_gioi_han" : "khong_kha_thi") : "co_gioi_han",
    label: TASK_LABELS.multi_gpu,
    reason: canMultiGpu
      ? "Hỗ trợ chạy nhiều GPU (tensor/pipeline parallel) qua backend chính thức. VRAM cộng dồn nhưng hiệu năng không tuyến tính; cần PSU/PCIe slot đủ và khung máy lớn."
      : "Multi-GPU chỉ khả thi với solver cộng đồng; không có hỗ trợ chính thức.",
    kind: "inference",
  };

  return {
    score,
    tier,
    label: tier === "flagship" ? "Rất mạnh cho AI" : tier === "strong" ? "Mạnh cho AI" : tier === "mid" ? "Khá cho AI" : tier === "entry" ? "Cơ bản cho AI" : "Hạn chế cho AI",
    breakdown: {
      vram: Math.round(vramScore),
      bandwidth: Math.round(bwScore),
      compute: Math.round(computeScore),
      ecosystem: ecosystemScore,
      precision: precisionScore,
    },
    tasks,
    notes,
  };
}

export function scoreVram(vramGb: number): number {
  if (vramGb <= 0) return 0;
  if (vramGb <= 24) return Math.min(100, (vramGb / 24) * 90);
  if (vramGb <= 32) return 90 + ((vramGb - 24) / 8) * 10;
  return 100;
}

export function scoreBandwidth(bw: number | null): number {
  if (!bw || bw <= 0) return 20;
  if (bw <= 500) return Math.min(100, (bw / 500) * 55);
  if (bw <= 1000) return 55 + ((bw - 500) / 500) * 35;
  return Math.min(100, 90 + ((bw - 1000) / 800) * 10);
}

export function scoreCompute(fp16: number | null): number {
  if (!fp16 || fp16 <= 0) return 15;
  if (fp16 <= 30) return Math.min(100, (fp16 / 30) * 50);
  if (fp16 <= 80) return 50 + ((fp16 - 30) / 50) * 30;
  if (fp16 <= 150) return 80 + ((fp16 - 80) / 70) * 20;
  return 100;
}
