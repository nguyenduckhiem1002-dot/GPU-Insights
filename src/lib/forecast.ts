export type Horizon = 1 | 3 | 5;
export type UsageKey =
  | "gaming_1080p"
  | "gaming_1440p"
  | "gaming_4k"
  | "llm_local"
  | "ai_coding"
  | "image_ai"
  | "video_ai"
  | "finetune"
  | "render";

export type Scenario = "optimistic" | "base" | "conservative";

export const SCENARIO_LABELS: Record<Scenario, string> = {
  optimistic: "Lạc quan",
  base: "Cơ sở",
  conservative: "Thận trọng",
};

export const SCENARIO_DESCRIPTIONS: Record<Scenario, string> = {
  optimistic: "Nhu cầu bộ nhớ tăng chậm (~15%/năm), quantization/kiến trúc tiến bộ nhanh, framework tiếp tục hỗ trợ kiến trúc hiện tại trong 5 năm.",
  base: "Nhu cầu bộ nhớ tăng vừa (~35%/năm), cải thiện quantization khiêm tốn, kiến trúc cũ dần mất tối ưu.",
  conservative: "Nhu cầu bộ nhớ tăng nhanh (~50%/năm), cải thiện quantization chậm, kiến trúc >3 năm tuổi có thể mất hỗ trợ driver/framework.",
};

export const USAGE_LABELS: Record<UsageKey, string> = {
  gaming_1080p: "Gaming 1080p",
  gaming_1440p: "Gaming 1440p",
  gaming_4k: "Gaming 4K",
  llm_local: "LLM Local",
  ai_coding: "AI Coding",
  image_ai: "Tạo ảnh AI",
  video_ai: "Tạo video AI",
  finetune: "Fine-tuning",
  render: "Render & dựng phim",
};

export type Verdict = "very_fit" | "fit" | "limited" | "not_recommended" | "insufficient_data";

export const VERDICT_LABELS: Record<Verdict, string> = {
  very_fit: "Rất phù hợp",
  fit: "Phù hợp",
  limited: "Có giới hạn",
  not_recommended: "Không khuyến nghị",
  insufficient_data: "Chưa đủ dữ liệu",
};

export interface ForecastGpu {
  vramGb: number;
  memoryBandwidthGbs: number | null;
  fp16Tflops: number | null;
  launchYear: number | null;
  architecture: string | null;
  brand: "nvidia" | "amd" | "intel" | "unknown";
  supportsCuda: boolean;
  supportsRocm: boolean;
  supportsOneapi: boolean;
  tdpW: number | null;
}

export interface ForecastCell {
  verdict: Verdict;
  reason: string;
}

export interface ForecastResult {
  /** cells[usage][horizon][scenario] */
  cells: Record<UsageKey, Record<Horizon, Record<Scenario, ForecastCell>>>;
  scenarios: Record<Scenario, string>;
  assumptions: string[];
  limitations: string[];
  /** các yếu tố ảnh hưởng — hiển thị trung thực, không khẳng định tuyệt đối */
  factors: { label: string; value: string }[];
}

// Tham số kịch bản: tăng trưởng nhu cầu bộ nhớ mỗi năm + tuổi hỗ trợ framework
const SCENARIO_PARAMS: Record<Scenario, { growthPerYear: number; archDropAfterYears: number; quantGainPerYear: number }> = {
  optimistic: { growthPerYear: 0.15, archDropAfterYears: 7, quantGainPerYear: 0.06 },
  base: { growthPerYear: 0.35, archDropAfterYears: 5, quantGainPerYear: 0.03 },
  conservative: { growthPerYear: 0.5, archDropAfterYears: 3, quantGainPerYear: 0.01 },
};

// Mức VRAM yêu cầu hiện tại (ước lượng cho thiết lập tiêu chuẩn) — GB
const BASE_NEED: Record<UsageKey, number> = {
  gaming_1080p: 8,
  gaming_1440p: 12,
  gaming_4k: 16,
  llm_local: 16,
  ai_coding: 12,
  image_ai: 12,
  video_ai: 24,
  finetune: 24,
  render: 12,
};

/**
 * Dự báo theo KỊCH BẢN cho từng nhu cầu × 1/3/5 năm.
 * KHÔNG phải sự thật chắc chắn; không gán tỷ lệ tin cậy chưa được kiểm định;
 * không có khẳng định kiểu "24GB không giới hạn trong 3 năm".
 */
export function forecastGpu(g: ForecastGpu, today: Date = new Date()): ForecastResult {
  const currentYear = today.getFullYear();
  const ageYears = g.launchYear ? Math.max(0, currentYear - g.launchYear) : null;
  const horizons: Horizon[] = [1, 3, 5];
  const scenarios: Scenario[] = ["optimistic", "base", "conservative"];

  const assumptions = [
    "Đây là dự báo theo kịch bản, không phải sự thật đã được kiểm chứng hay lời khuyên đầu tư.",
    "Kịch bản Lạc quan: nhu cầu VRAM cho model AI tăng ~15%/năm; Cơ sở: ~35%/năm; Thận trọng: ~50%/năm.",
    "Quantization được giả định cải thiện (giảm nhu cầu VRAM hiệu dụng) ~6%/năm (lạc quan), ~3%/năm (cơ sở), ~1%/năm (thận trọng).",
    "Framework/driver giả định còn hỗ trợ kiến trúc hiện tại tối đa 7 năm (lạc quan), 5 năm (cơ sở), 3 năm (thận trọng) kể từ năm ra mắt.",
    "Không tính biến động giá thị trường; khả năng mất giá chỉ là định tính theo tuổi kiến trúc.",
  ];

  const limitations = [
    "Chưa có mô hình thống kê được kiểm định trên dữ liệu lịch sử → không gắn tỷ lệ tin cậy % cho từng ô.",
    "Nhu cầu VRAM thực tế phụ thuộc model cụ thể, quantization, context, backend — dùng công cụ Tính VRAM để kiểm tra model cụ thể.",
    "Hiệu năng gaming không được dự báo bằng FPS (không có benchmark đo được) — chỉ đánh giá theo dung lượng VRAM và hỗ trợ kiến trúc.",
    "Kịch bản không tính thay đổi lớn của ngành (model kiến trúc mới, framework thay thế) — độ bất định tăng theo thời hạn.",
  ];

  const cells = {} as ForecastResult["cells"];
  const setCell = (u: UsageKey, h: Horizon, s: Scenario, cell: ForecastCell) => {
    if (!cells[u]) cells[u] = {} as Record<Horizon, Record<Scenario, ForecastCell>>;
    if (!cells[u][h]) cells[u][h] = {} as Record<Scenario, ForecastCell>;
    cells[u][h][s] = cell;
  };

  for (const u of Object.keys(USAGE_LABELS) as UsageKey[]) {
    for (const h of horizons) {
      const ageAtHorizon = ageYears === null ? null : ageYears + h;
      for (const s of scenarios) {
        const p = SCENARIO_PARAMS[s];
        // nhu cầu VRAM danh nghĩa tăng theo kịch bản, rồi giảm theo tiến bộ quantization
        const nominal = BASE_NEED[u] * Math.pow(1 + p.growthPerYear, h);
        const effectiveNeed = nominal * Math.pow(1 - p.quantGainPerYear, h);
        const need = Math.max(BASE_NEED[u] * 0.9, Math.ceil(effectiveNeed));

        let verdict: Verdict;
        let reason: string;

        // Kiến trúc quá cũ so với tuổi hỗ trợ kịch bản → giảm mức
        const archAtRisk = ageAtHorizon !== null && ageAtHorizon > p.archDropAfterYears;
        const farFuture = h === 5;

        if (g.vramGb >= need && !archAtRisk) {
          verdict = farFuture || g.vramGb <= need * 1.15 ? "fit" : "very_fit";
          reason = `Kịch bản ${SCENARIO_LABELS[s].toLowerCase()}: ước tính cần ~${need}GB VRAM ở mốc +${h} năm; GPU có ${g.vramGb}GB → ${g.vramGb >= need ? "đáp ứng" : "thiếu"}.`;
        } else if (g.vramGb >= need * 0.75 && !archAtRisk) {
          verdict = "limited";
          reason = `Kịch bản ${SCENARIO_LABELS[s].toLowerCase()}: cần ~${need}GB ở +${h} năm; có ${g.vramGb}GB — còn dùng được nếu dùng quantization thấp hơn hoặc offload, nhưng không thoải mái.`;
        } else if (archAtRisk && g.vramGb >= need * 0.75) {
          verdict = "limited";
          reason = `Kịch bản ${SCENARIO_LABELS[s].toLowerCase()}: VRAM ~${need}GB có thể đủ, nhưng kiến trúc ~${ageAtHorizon} năm tuổi có thể mất hỗ trợ driver/framework tối ưu.`;
        } else {
          verdict = "not_recommended";
          reason = `Kịch bản ${SCENARIO_LABELS[s].toLowerCase()}: cần ~${need}GB ở +${h} năm; có ${g.vramGb}GB${archAtRisk ? ` và kiến trúc ~${ageAtHorizon} năm tuổi có nguy cơ mất hỗ trợ` : ""} → không đáp ứng đủ.`;
        }
        // Thiếu dữ liệu thông số cơ bản (không có bandwidth/launchYear) — vẫn có ước lượng VRAM nhưng ghi rõ
        if (g.launchYear === null && (g.memoryBandwidthGbs === null || g.fp16Tflops === null)) {
          verdict = "insufficient_data";
          reason = `Thiếu thông số cơ bản (năm ra mắt/băng thông/FP16) — chưa đủ dữ liệu để dự báo ở mốc +${h} năm (kịch bản ${SCENARIO_LABELS[s].toLowerCase()}).`;
        }
        setCell(u, h, s, { verdict, reason });
      }
    }
  }

  const factors = [
    { label: "Giới hạn VRAM", value: g.vramGb >= 24 ? `Cao (${g.vramGb}GB) — vẫn phụ thuộc model, quantization và context cụ thể` : g.vramGb >= 16 ? `${g.vramGb}GB — đủ cho nhiều nhu cầu 1–3 năm, có thể giới hạn về sau` : g.vramGb >= 8 ? `${g.vramGb}GB — giới hạn sớm cho LLM/video AI` : `${g.vramGb}GB — rất hạn chế cho AI hiện đại` },
    { label: "Tuổi kiến trúc", value: ageYears === null ? "Chưa có dữ liệu năm ra mắt" : `${ageYears} năm (${g.architecture ?? "kiến trúc chưa rõ"})` },
    { label: "Hỗ trợ phần mềm / driver", value: g.supportsCuda ? "CUDA chính thức — hỗ trợ rộng; driver nhà hãng thường duy trì ~5–7 năm cho kiến trúc tiêu dùng" : g.supportsRocm ? "ROCm (hỗ trợ chính thức theo danh sách AMD); phạm vi hỗ trợ hẹp hơn CUDA" : g.supportsOneapi ? "oneAPI/SYCL chính thức (Intel Arc); hệ sinh thái AI còn ít công cụ hơn" : "Chưa xác minh" },
    { label: "Điện năng", value: g.tdpW ? `${g.tdpW} W — không trực tiếp quyết định khả năng AI, ảnh hưởng chi phí điện và tản nhiệt` : "Chưa có dữ liệu" },
    { label: "Xu hướng nhu cầu bộ nhớ", value: "Kịch bản: +15% / +35% / +50% mỗi năm tùy lạc quan / cơ sở / thận trọng" },
    { label: "Khả năng mất giá", value: ageYears === null ? "Chưa đủ dữ liệu" : ageYears >= 5 ? "Cao (kiến trúc lâu năm, nhiều GEN mới)" : ageYears >= 3 ? "Trung bình" : "Thấp hơn — còn trong chu kỳ sản phẩm chính" },
  ];

  return { cells, scenarios: SCENARIO_DESCRIPTIONS, assumptions, limitations, factors };
}

export function formatVerdict(v: Verdict): string {
  return VERDICT_LABELS[v];
}

export const HORIZON_LABELS: Record<Horizon, string> = { 1: "1 năm tới", 3: "3 năm tới", 5: "5 năm tới" };
