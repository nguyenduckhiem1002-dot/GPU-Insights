export type Quant = "FP16" | "BF16" | "Q8" | "Q6" | "Q5" | "Q4" | "Q3" | "Q2";

/** Bytes per parameter cho từng mức lượng tử (dựa trên kích thước block chuẩn llama.cpp GGUF). */
export const QUANT_BYTES: Record<Quant, number> = {
  FP16: 2.0,
  BF16: 2.0,
  Q8: 8.5 / 8, // block Q8_0: 34 bytes / 32 weights
  Q6: 6.5625 / 8, // Q6_K: 210 / 256
  Q5: 5.5 / 8, // Q5_K: 176 / 256
  Q4: 4.5 / 8, // Q4_K: 144 / 256
  Q3: 3.4375 / 8, // Q3_K: 110 / 256
  Q2: 2.625 / 8, // Q2_K: 84 / 256
};

export interface ModelSpec {
  /** Tổng số tham số (tỷ) */
  totalParamsB: number;
  /** Active params nếu MoE (tỷ); bằng totalParamsB nếu dense */
  activeParamsB?: number;
  layers: number;
  hiddenSize: number;
  numKvHeads: number;
  numAttentionHeads: number;
  headDim: number;
  /** Context native tối đa */
  contextLength: number;
}

export interface VramInput {
  model: ModelSpec;
  quant: Quant;
  contextLength: number;
  batchSize: number;
  gpuCount: number;
  /** Optional: GQA ratio tự tính nếu headDim không chính xác */
  kvCacheType?: "fp16" | "fp8";
}

export interface VramBreakdown {
  weightsGb: number;
  kvCacheGb: number;
  runtimeOverheadGb: number;
  totalGb: number;
  perGpuGb: number;
  /** KV cache chi tiết: bytes per token */
  kvBytesPerToken: number;
}

/**
 * Công thức ước tính VRAM:
 *   weights = params * bytesPerParam
 *   KV cache = 2 (K,V) * layers * numKvHeads * headDim * contextLength * batchSize * kvBytes
 *   runtime overhead ≈ 0.8 GB (CUDA context, allocator, cuBLAS workspace, PyTorch)
 *   → +10% của (weights + kv) hoặc tối thiểu 0.6GB
 */
export function calcVram(input: VramInput): VramBreakdown {
  const { model, quant, contextLength, batchSize, gpuCount } = input;
  const bytesPerParam = QUANT_BYTES[quant];
  const weightsGb = (model.totalParamsB * 1e9 * bytesPerParam) / 1024 ** 3;

  const kvBytes = input.kvCacheType === "fp8" ? 1 : 2;
  const kvBytesPerToken = 2 * model.layers * model.numKvHeads * model.headDim * kvBytes;
  const kvCacheGb = (kvBytesPerToken * contextLength * batchSize) / 1024 ** 3;

  const runtimeOverheadGb = Math.max(0.6, (weightsGb + kvCacheGb) * 0.08);
  const totalGb = weightsGb + kvCacheGb + runtimeOverheadGb;
  const gpus = Math.max(1, gpuCount);

  return {
    weightsGb: round2(weightsGb),
    kvCacheGb: round2(kvCacheGb),
    runtimeOverheadGb: round2(runtimeOverheadGb),
    totalGb: round2(totalGb),
    perGpuGb: round2(totalGb / gpus),
    kvBytesPerToken,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type FitVerdict = "full_gpu" | "tight" | "offload_needed" | "not_viable";

export interface FitResult {
  verdict: FitVerdict;
  label: string;
  vramGb: number;
  headroomGb: number;
  fitsFull: boolean;
  details: string;
}

/** Đánh giá độ phù hợp với VRAM (tổng nhiều GPU hoặc 1 GPU). */
export function assessFit(vramNeededGb: number, vramAvailableGb: number): FitResult {
  const headroomGb = round2(vramAvailableGb - vramNeededGb);
  if (vramNeededGb <= vramAvailableGb * 0.92) {
    return {
      verdict: "full_gpu",
      label: "Chạy tốt rất tốt trên VRAM",
      vramGb: vramAvailableGb,
      headroomGb,
      fitsFull: true,
      details: `Còn dư ${headroomGb} GB VRAM — đủ chỗ cho KV cache dài, batch lớn và overhead.`,
    };
  }
  if (vramNeededGb <= vramAvailableGb) {
    return {
      verdict: "full_gpu",
      label: "Chạy được, sát giới hạn",
      vramGb: vramAvailableGb,
      headroomGb,
      fitsFull: true,
      details: `Chỉ dư ${headroomGb} GB — nên giảm context/batch hoặc dùng quant thấp hơn.`,
    };
  }
  if (vramNeededGb <= vramAvailableGb * 1.6) {
    return {
      verdict: "tight",
      label: "Cần chia GPU hoặc giảm quant/context",
      vramGb: vramAvailableGb,
      headroomGb,
      fitsFull: false,
      details: `Thiếu ${Math.abs(headroomGb)} GB VRAM — có thể giảm context, hoặc dùng offload một phần.`,
    };
  }
  if (vramNeededGb <= vramAvailableGb * 3) {
    return {
      verdict: "offload_needed",
      label: "Phải offload sang RAM/CPU",
      vramGb: vramAvailableGb,
      headroomGb,
      fitsFull: false,
      details: `Thiếu ${Math.abs(headroomGb)} GB — cần offload nhiều lớp sang RAM (llama.cpp/Ollama), tốc độ giảm mạnh.`,
    };
  }
  return {
    verdict: "not_viable",
    label: "Không khả thi trên cấu hình này",
    vramGb: vramAvailableGb,
    headroomGb,
    fitsFull: false,
    details: `Thiếu ${Math.abs(headroomGb)} GB — cần GPU mạnh hơn, nhiều GPU hơn, hoặc quant thấp hơn nhiều.`,
  };
}

/** Ước tính tốc độ khả thi tối đa theo băng thông (chỉ là upper bound, KHÔNG phải benchmark). */
export function bandwidthBoundTps(bandwidthGbs: number, modelGb: number): number | null {
  if (bandwidthGbs <= 0 || modelGb <= 0) return null;
  return Math.round((bandwidthGbs / modelGb) * 0.6 * 10) / 10;
}

/** Dung lượng VRAM dành cho OS + hiển thị (Windows/desktop compositor) — mặc định 0.5 GB/GPU. */
export const DEFAULT_OS_RESERVE_GB = 0.5;

export interface HardwareFitInput {
  breakdown: VramBreakdown;
  vramPerGpuGb: number;
  gpuCount: number;
  /** VRAM dành cho OS + màn hình (mỗi GPU) — mặc định 0.5GB */
  osReserveGb?: number;
  /** Mô phỏng offload: số lớp đưa xuống RAM/CPU (0..1 tỷ lệ trọng số) */
  offloadFraction?: number;
}

export interface HardwareFitResult {
  verdict: FitVerdict;
  label: string;
  /** VRAM cần mỗi GPU (đã chia đều) */
  perGpuNeededGb: number;
  /** VRAM khả dụng mỗi GPU sau khi trừ OS/display */
  usablePerGpuGb: number;
  totalUsableGb: number;
  headroomGb: number;
  fitsFull: boolean;
  /** true nếu chia đều làm 1 GPU vượt dung lượng trong khi tổng vẫn đủ → cần tensor/pipeline split cân bằng */
  perGpuOverflow: boolean;
  details: string;
  offload: { onGpuGb: number; onRamGb: number; fits: boolean; note: string } | null;
}

/**
 * Đánh giá model chạy được trên GPU (1 hoặc nhiều):
 * - trừ VRAM OS/display (mặc định 0.5GB mỗi GPU)
 * - kiểm tra TỔNG dung lượng VÀ chia đều từng GPU (tránh kết luận chỉ vì tổng trọng số vừa VRAM)
 * - nếu bật offload: mô phỏng đưa một phần trọng số xuống RAM (KV cache vẫn ở GPU)
 */
export function fitOnHardware(input: HardwareFitInput): HardwareFitResult {
  const { breakdown, vramPerGpuGb, gpuCount } = input;
  const gpus = Math.max(1, gpuCount);
  const reserve = input.osReserveGb ?? DEFAULT_OS_RESERVE_GB;
  const usablePerGpu = Math.max(0, vramPerGpuGb - reserve);
  const totalUsable = round2(usablePerGpu * gpus);
  const perGpuNeeded = round2(breakdown.totalGb / gpus);
  const headroom = round2(totalUsable - breakdown.totalGb);
  const perGpuOverflow = perGpuNeeded > usablePerGpu + 1e-9;

  let verdict: FitVerdict;
  let label: string;
  let details: string;
  let fitsFull = false;
  if (breakdown.totalGb <= totalUsable && !perGpuOverflow) {
    fitsFull = true;
    if (breakdown.totalGb <= totalUsable * 0.92) {
      verdict = "full_gpu";
      label = "Chạy hoàn toàn trên GPU";
      details = `Còn dư ${headroom} GB (sau khi trừ ${reserve} GB OS/display mỗi GPU) — chỗ cho KV cache dài, batch lớn.`;
    } else {
      verdict = "full_gpu";
      label = "Chạy hoàn toàn trên GPU (sát giới hạn)";
      details = `Chỉ dư ${headroom} GB — nên giảm context/batch hoặc quant thấp hơn.`;
    }
  } else if (breakdown.totalGb <= totalUsable && perGpuOverflow) {
    verdict = "tight";
    label = "Tổng VRAM đủ nhưng 1 GPU không đủ — cần chia lớp không đều";
    details = `Mỗi GPU cần ${perGpuNeeded} GB nhưng chỉ dùng được ${usablePerGpu} GB (đã trừ OS). Cần tensor/pipeline parallel chia lớp theo dung lượng; nếu không các GPU vẫn OOM.`;
  } else if (breakdown.totalGb <= totalUsable * 1.6) {
    verdict = "tight";
    label = "Thiếu VRAM — cần giảm quant/context hoặc thêm GPU";
    details = `Thiếu ${Math.abs(headroom)} GB so với tổng khả dụng ${totalUsable} GB (sau OS/display).`;
  } else if (breakdown.totalGb <= totalUsable * 3) {
    verdict = "offload_needed";
    label = "Phải offload sang RAM/CPU";
    details = `Thiếu ${Math.abs(headroom)} GB — offload nhiều lớp sang RAM (llama.cpp/Ollama), tốc độ giảm mạnh.`;
  } else {
    verdict = "not_viable";
    label = "Không khả thi trên cấu hình này";
    details = `Thiếu ${Math.abs(headroom)} GB — cần GPU mạnh hơn, nhiều GPU hơn hoặc quant thấp hơn nhiều.`;
  }

  let offload: HardwareFitResult["offload"] = null;
  if (input.offloadFraction != null && input.offloadFraction > 0) {
    const frac = Math.min(0.95, Math.max(0, input.offloadFraction));
    const offloadedWeights = breakdown.weightsGb * frac;
    const onGpu = breakdown.weightsGb - offloadedWeights + breakdown.kvCacheGb + breakdown.runtimeOverheadGb;
    const fits = onGpu <= totalUsable && onGpu / gpus <= usablePerGpu;
    offload = {
      onGpuGb: round2(onGpu),
      onRamGb: round2(offloadedWeights),
      fits,
      note: fits
        ? `Đưa ${Math.round(frac * 100)}% trọng số (~${round2(offloadedWeights)} GB) xuống RAM — trên GPU còn ${round2(onGpu)} GB. Tokens/s sẽ giảm mạnh do bị giới hạn bởi RAM/CPU; không nên coi là trải nghiệm tương đương chạy GPU thuần.`
        : `Ngay cả khi đưa ${Math.round(frac * 100)}% trọng số xuống RAM, GPU vẫn cần ${round2(onGpu)} GB > ${totalUsable} GB khả dụng (KV cache + phần trọng số còn lại).`,
    };
  }

  return { verdict, label, perGpuNeededGb: perGpuNeeded, usablePerGpuGb: round2(usablePerGpu), totalUsableGb: totalUsable, headroomGb: headroom, fitsFull, perGpuOverflow, details, offload };
}
