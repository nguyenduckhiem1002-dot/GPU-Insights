import type { AiCapability } from "./ai";
import { computeAiCapability } from "./ai";

export type PriceFreshness = "fresh" | "needs_refresh" | "stale" | "unknown";

export interface AdvisorInput {
  budget: number; // VND (ngân sách tối đa, không vượt trừ khi allowOverBudget)
  usage: string[]; // ["llm","gaming_1440p","image_ai",...]
  minVramGb?: number;
  psuW?: number;
  maxPowerW?: number;
  preferredBrand?: "any" | "nvidia" | "amd" | "intel";
  acceptUsed?: boolean;
  years?: number; // 1 | 3 | 5
  /** Cho phép vượt ngân sách tối đa 5% (mặc định false) */
  allowOverBudget?: boolean;
}

export interface AdvisorCandidate {
  id: number;
  slug: string;
  name: string;
  brand: "nvidia" | "amd" | "intel" | "unknown";
  condition: "new" | "used" | "refurbished";
  price: number; // median price hiện tại của condition
  sampleCount: number;
  /** độ mới của giá (≤24h fresh, ≤72h needs_refresh, >72h stale) */
  priceFreshness?: PriceFreshness;
  /** thời điểm cập nhật giá gần nhất (ISO) */
  priceUpdatedAt?: string | null;
  /** nguồn giá (tên nhà bán lẻ) */
  priceSource?: string | null;
  vramGb: number;
  memoryBandwidthGbs: number | null;
  fp16Tflops: number | null;
  fp8Tflops: number | null;
  tdpW: number | null;
  psURecommendedW?: number | null;
  architecture: string | null;
  launchYear: number | null;
  supportsCuda: boolean;
  supportsRocm: boolean;
  supportsOneapi: boolean;
  /** giá thấp nhất/tên nhà bán để link mua */
  bestOffer?: { retailerName: string; price: number; url: string } | null;
}

export interface AdvisorPick {
  role: "overall" | "budget" | "ai" | "longevity" | "upgrade";
  roleLabel: string;
  candidate: AdvisorCandidate;
  score: number;
  /** giá trị trên mỗi triệu đồng cho nhu cầu người dùng (điểm nhu cầu / (giá/1tr)) */
  valuePerMillion: number;
  /** các GPU khác cùng tầm giá (slug + tên + giá) */
  sameRange: { slug: string; name: string; price: number; condition: string }[];
  /** thông tin còn thiếu của candidate */
  missingInfo: string[];
  reasons: string[];
  pros: string[];
  cons: string[];
}

export interface AdvisorResult {
  picks: AdvisorPick[];
  /** lựa chọn thay thế (vi phạm điều kiện cứng như VRAM tối thiểu / ngân sách) — tách riêng, không trộn vào picks */
  alternatives: AdvisorPick[];
  considered: number;
  /** lý do từng candidate bị loại (để giải thích khi không có kết quả) */
  rejected: { slug: string; name: string; reasons: string[] }[];
  /** công thức chấm điểm + trọng số */
  formula: string;
  notes: string[];
  warnings: string[];
}

export const ROLE_LABELS: Record<AdvisorPick["role"], string> = {
  overall: "Tốt nhất tổng thể",
  budget: "Tiết kiệm nhất",
  ai: "Tốt nhất cho AI",
  longevity: "Giá trị sử dụng lâu dài",
  upgrade: "Đáng nâng cấp nhất",
};

export const ADVISOR_FORMULA =
  "overall = aiNeedRatio×0.5×cap.score + (1−aiNeedRatio)×0.5×gamingScore + min(30, value×0.8) + 0.15×longevity; " +
  "value = perf/(price/1tr), perf = 0.6×cap.score + 0.4×min(100, bandwidth/12); " +
  "gamingScore = min(100, 30 + vram×2.2 + bandwidth/25); " +
  "longevity = max(0, 100 − age×8 − horizonPenalty − max(0, 16−vram)×3) (horizonPenalty: 1y=0, 3y=5, 5y=15); " +
  "budget = −price/1tr + min(35, value×0.8) + (price≤budget ? 5 : 0); " +
  "ai = cap.score + min(15, value×0.3); " +
  "upgrade = (condition==='new' ? 8 : 0) + value×0.6 + (cap.score−40)×0.3. " +
  "Tie-break: điểm cao hơn → giá thấp hơn → slug (không phụ thuộc thứ tự mảng).";

function usageNeeds(usage: string[]): { aiWeight: number; gamingWeight: number; vramFloor: number; bwFloor: number; needLabel: string } {
  let ai = 0;
  let gaming = 0;
  let vramFloor = 0;
  let bwFloor = 0;
  for (const u of usage) {
    if (["llm", "llm_local", "ai_coding", "ollama", "lmstudio", "llamacpp", "pytorch", "finetune", "lora", "qlora"].includes(u)) {
      ai += 1;
      vramFloor = Math.max(vramFloor, u === "llm" || u === "llm_local" ? 12 : 8);
      bwFloor = Math.max(bwFloor, 400);
    }
    if (["image_ai", "image_gen", "flux", "comfyui", "stablediffusion"].includes(u)) {
      ai += 0.7;
      vramFloor = Math.max(vramFloor, 8);
    }
    if (["video_ai", "video_gen"].includes(u)) {
      ai += 1;
      vramFloor = Math.max(vramFloor, 16);
      bwFloor = Math.max(bwFloor, 600);
    }
    if (u === "gaming_1080p") {
      gaming += 1;
      vramFloor = Math.max(vramFloor, 6);
    }
    if (u === "gaming_1440p") {
      gaming += 1.2;
      vramFloor = Math.max(vramFloor, 10);
    }
    if (u === "gaming_4k") {
      gaming += 1.5;
      vramFloor = Math.max(vramFloor, 14);
      bwFloor = Math.max(bwFloor, 500);
    }
    if (u === "render") {
      gaming += 0.6;
      ai += 0.3;
      vramFloor = Math.max(vramFloor, 8);
    }
  }
  return { aiWeight: ai, gamingWeight: gaming, vramFloor, bwFloor, needLabel: ai >= gaming ? "AI" : "gaming" };
}

function computeCapability(c: AdvisorCandidate): AiCapability {
  return computeAiCapability({
    vramGb: c.vramGb,
    memoryBandwidthGbs: c.memoryBandwidthGbs,
    fp16Tflops: c.fp16Tflops,
    fp8Tflops: c.fp8Tflops,
    brand: c.brand,
    supportsCuda: c.supportsCuda,
    supportsRocm: c.supportsRocm,
    supportsOneapi: c.supportsOneapi,
    architecture: c.architecture,
    launchYear: c.launchYear,
    tdpW: c.tdpW,
  });
}

/** So sánh xác định: điểm giảm dần → giá tăng dần → slug tăng dần (không phụ thuộc thứ tự mảng). */
function compareScored(key: "overall" | "aiScore" | "longevityScore" | "budgetScore" | "upgradeScore") {
  return (a: { c: AdvisorCandidate; [k: string]: unknown }, b: { c: AdvisorCandidate; [k: string]: unknown }): number => {
    const d = (b[key] as number) - (a[key] as number);
    if (Math.abs(d) > 1e-9) return d;
    if (a.c.price !== b.c.price) return a.c.price - b.c.price;
    if (a.c.slug !== b.c.slug) return a.c.slug < b.c.slug ? -1 : 1;
    return a.c.id - b.c.id;
  };
}

export function recommend(input: AdvisorInput, candidates: AdvisorCandidate[], now: Date = new Date()): AdvisorResult {
  const notes: string[] = [];
  const warnings: string[] = [];
  const rejected: AdvisorResult["rejected"] = [];
  const needs = usageNeeds(input.usage);
  const minVram = Math.max(input.minVramGb ?? 0, needs.vramFloor);
  const budget = input.budget;
  const budgetLimit = input.allowOverBudget ? budget * 1.05 : budget;

  if (input.usage.length === 0) {
    warnings.push("Chưa chọn nhu cầu sử dụng — điểm số dựa trên tiêu chí chung.");
  }
  if (!budget || budget < 1_000_000) {
    warnings.push("Ngân sách quá thấp để mua GPU rời đáng tin cậy.");
  }

  // 1) Lọc cứng từng candidate, ghi rõ lý do loại.
  const hardPass: AdvisorCandidate[] = [];
  const softPass: (AdvisorCandidate & { softReasons: string[] })[] = [];

  for (const c of candidates) {
    const why: string[] = [];
    const soft: string[] = [];

    // Giá quá hạn (>72h) → loại khỏi tư vấn (không dùng giá quá hạn)
    const freshness: PriceFreshness = c.priceFreshness ?? "fresh";
    if (freshness === "stale") why.push("giá quá 72h (không còn là giá hiện tại)");
    if (freshness === "unknown") why.push("chưa rõ thời điểm cập nhật giá");
    if (priceAgeHours(c) != null && priceAgeHours(c)! > 72) {
      if (!why.some((w) => w.includes("72h"))) why.push("giá quá 72h (không còn là giá hiện tại)");
    }
    if (freshness === "needs_refresh") soft.push("giá đã quá 24h, nên kiểm tra lại");

    if (c.price > budgetLimit) why.push(`vượt ngân sách (${Math.round(c.price / 1e6)}tr > ${Math.round(budget / 1e6)}tr)`);
    if (input.acceptUsed === false && c.condition !== "new") why.push(`không chấp nhận hàng ${c.condition === "used" ? "cũ" : "tân trang"}`);
    if (input.preferredBrand && input.preferredBrand !== "any" && c.brand !== input.preferredBrand) why.push(`khác hãng ưu tiên (${input.preferredBrand.toUpperCase()})`);
    if (c.vramGb < minVram) why.push(`VRAM ${c.vramGb}GB < tối thiểu ${minVram}GB`);
    if (input.maxPowerW && c.tdpW != null && c.tdpW > input.maxPowerW) why.push(`TDP ${c.tdpW}W > giới hạn ${input.maxPowerW}W`);

    // PSU: lọc theo dữ liệu xác minh (psURecommendedW), nếu thiếu thông tin → cảnh báo
    let psuUnknown = false;
    if (input.psuW) {
      if (c.psURecommendedW != null) {
        if (c.psURecommendedW > input.psuW) why.push(`PSU đề xuất ${c.psURecommendedW}W > PSU ${input.psuW}W`);
      } else {
        psuUnknown = true;
      }
    }
    if (psuUnknown) soft.push(`thiếu thông tin PSU đề xuất cho GPU này — chưa thể khẳng định PSU ${input.psuW}W đủ`);

    if (why.length > 0) {
      rejected.push({ slug: c.slug, name: c.name, reasons: why });
    } else {
      hardPass.push(c);
      if (soft.length > 0) softPass.push({ ...c, softReasons: soft });
    }
  }

  const softBySlug = new Map(softPass.map((s) => [s.slug, s.softReasons]));

  // 2) Không có kết quả cứng → trả rỗng + giải thích + alternatives tách riêng.
  if (hardPass.length === 0) {
    // Alternatives: nới lỏng điều kiện mềm (ưu tiên: bỏ VRAM tối thiểu, rồi bỏ ngân sách) để tham khảo, KHÔNG trộn vào picks
    const relax = candidates
      .filter((c) => {
        if (c.priceFreshness === "stale" || c.priceFreshness === "unknown") return false;
        if (priceAgeHours(c) != null && priceAgeHours(c)! > 72) return false;
        if (input.acceptUsed === false && c.condition !== "new") return false;
        if (input.preferredBrand && input.preferredBrand !== "any" && c.brand !== input.preferredBrand) return false;
        return true;
      })
      .sort((a, b) => {
        const da = Math.abs(a.price - budget) + Math.max(0, minVram - a.vramGb) * 1e6;
        const db = Math.abs(b.price - budget) + Math.max(0, minVram - b.vramGb) * 1e6;
        if (da !== db) return da - db;
        return a.slug < b.slug ? -1 : 1;
      })
      .slice(0, 3);

    const alternatives: AdvisorPick[] = relax.map((c) => ({
      role: "overall",
      roleLabel: "Tham khảo (vi phạm một phần điều kiện)",
      candidate: c,
      score: Math.round(computeCapability(c).score),
      valuePerMillion: round1(computeCapability(c).score / Math.max(0.5, c.price / 1_000_000)),
      sameRange: [],
      missingInfo: c.psURecommendedW == null ? ["PSU đề xuất"] : [],
      reasons: [
        c.vramGb < minVram ? `Chỉ có ${c.vramGb}GB VRAM, dưới mức yêu cầu ${minVram}GB.` : `VRAM ${c.vramGb}GB đạt yêu cầu.`,
        c.price > budgetLimit ? `Giá ${fmtTr(c.price)} vượt ngân sách ${fmtTr(budget)}.` : `Giá ${fmtTr(c.price)} trong ngân sách.`,
      ],
      pros: [],
      cons: ["Không đáp ứng đủ điều kiện lọc cứng — chỉ để tham khảo."],
    }));

    const diag: string[] = [];
    if (candidates.length === 0) diag.push("Không có GPU nào có giá thị trường để tư vấn.");
    if (minVram > 0 && candidates.some((c) => c.vramGb < minVram)) diag.push(`Không có GPU nào đạt VRAM tối thiểu ${minVram}GB trong ngân sách; đã giữ nguyên ràng buộc VRAM (không tự hạ).`);
    if (budget > 0 && candidates.some((c) => c.price > budgetLimit)) diag.push(`Không có GPU nào trong ngân sách ${fmtTr(budget)} với các điều kiện hiện tại.`);
    if (input.acceptUsed === false && candidates.some((c) => c.condition !== "new")) diag.push("Đã loại hàng cũ/tân trang theo lựa chọn của bạn.");
    if (input.preferredBrand && input.preferredBrand !== "any") diag.push(`Đã giới hạn theo hãng ưu tiên ${input.preferredBrand.toUpperCase()}.`);
    diag.push("Không tìm thấy GPU phù hợp với bộ lọc hiện tại.");

    return {
      picks: [],
      alternatives,
      considered: 0,
      rejected,
      formula: ADVISOR_FORMULA,
      notes,
      warnings: [...warnings, ...diag],
    };
  }

  if (input.psuW && input.psuW < 450) {
    warnings.push("PSU dưới 450W: nhiều GPU hiện đại khuyến nghị PSU 550W trở lên.");
  }
  if (input.psuW) {
    const unknownPsu = hardPass.filter((c) => c.psURecommendedW == null).length;
    if (unknownPsu > 0) warnings.push(`${unknownPsu} GPU trong kết quả thiếu thông tin PSU đề xuất — chưa thể khẳng định PSU ${input.psuW}W đủ cho các GPU đó.`);
    const rejectedByPsu = rejected.filter((r) => r.reasons.some((x) => x.startsWith("PSU đề xuất")));
    if (rejectedByPsu.length > 0) warnings.push(`Đã loại ${rejectedByPsu.length} GPU vì PSU đề xuất vượt PSU ${input.psuW}W của bạn: ${rejectedByPsu.map((r) => r.name).join(", ")}.`);
  }
  if (hardPass.some((c) => c.priceFreshness === "needs_refresh")) {
    warnings.push("Một số GPU có giá đã quá 24h (cần cập nhật).");
  }
  if (input.preferredBrand && input.preferredBrand !== "any") {
    notes.push(`Đã giới hạn theo hãng ưu tiên: ${input.preferredBrand.toUpperCase()}.`);
  }
  notes.push("Điểm số tính từ VRAM, băng thông bộ nhớ, tính năng AI, giá và hiệu năng/giá; không ưu tiên hãng.");

  const nowYear = now.getFullYear();
  const scored = hardPass.map((c) => {
    const cap = computeCapability(c);
    const aiNeedRatio = needs.aiWeight / Math.max(1e-9, needs.aiWeight + needs.gamingWeight);
    const perf = 0.6 * cap.score + 0.4 * Math.min(100, (c.memoryBandwidthGbs ?? 200) / 12);
    const value = perf / Math.max(0.5, c.price / 1_000_000);
    const gamingScore = Math.min(100, 30 + c.vramGb * 2.2 + (c.memoryBandwidthGbs ?? 300) / 25);
    const longevity = (() => {
      const age = c.launchYear ? nowYear - c.launchYear : 4;
      const y = input.years ?? 3;
      return Math.max(0, 100 - age * 8 - (y === 5 ? 15 : y === 3 ? 5 : 0) - Math.max(0, 16 - c.vramGb) * 3);
    })();

    const overall = aiNeedRatio * 0.5 * cap.score + (1 - aiNeedRatio) * 0.5 * gamingScore + Math.min(30, value * 0.8) + 0.15 * longevity;
    const aiScore = cap.score + Math.min(15, value * 0.3);
    const longevityScore = longevity + Math.min(20, value * 0.5);
    const budgetScore = -c.price / 1_000_000 + Math.min(35, value * 0.8) + (c.price <= budget ? 5 : 0);
    // FIX: thứ tự ưu tiên toán tử — điểm thưởng "hàng mới" cộng cho cả hai nhánh
    const upgradeScore = (c.condition === "new" ? 8 : 0) + value * 0.6 + (cap.score - 40) * 0.3;
    const needScore = aiNeedRatio * cap.score + (1 - aiNeedRatio) * gamingScore;
    const valuePerMillion = needScore / Math.max(0.5, c.price / 1_000_000);

    return { c, cap, overall, aiScore, longevityScore, budgetScore, upgradeScore, needScore, valuePerMillion };
  });

  const makePick = (role: AdvisorPick["role"], key: "overall" | "aiScore" | "longevityScore" | "budgetScore" | "upgradeScore"): AdvisorPick | null => {
    if (scored.length === 0) return null;
    const sorted = [...scored].sort(compareScored(key));
    const best = sorted[0];
    if (!best) return null;
    const { c, cap } = best;
    const reasons: string[] = [];
    const pros: string[] = [];
    const cons: string[] = [];
    const missingInfo: string[] = [];

    const condLabel = c.condition === "new" ? "hàng mới" : c.condition === "used" ? "hàng cũ" : "hàng tân trang";
    const updated = c.priceUpdatedAt ? `, cập nhật ${new Date(c.priceUpdatedAt).toLocaleString("vi-VN")}` : "";
    const source = c.priceSource ? `, nguồn ${c.priceSource}` : `, ${c.sampleCount} nguồn`;
    reasons.push(`Giá tham khảo ${fmtVnd(c.price)} (${condLabel}${source}${updated}).`);
    if (c.priceFreshness === "needs_refresh") cons.push("Giá đã quá 24h — nên kiểm tra lại trước khi mua.");
    reasons.push(`VRAM ${c.vramGb}GB${c.memoryBandwidthGbs ? `, băng thông ${c.memoryBandwidthGbs} GB/s` : " (chưa rõ băng thông)"}.`);
    if (c.memoryBandwidthGbs == null) missingInfo.push("Băng thông bộ nhớ");
    if (c.fp16Tflops == null) missingInfo.push("Hiệu năng FP16");
    if (c.tdpW == null) missingInfo.push("TDP");
    if (c.psURecommendedW == null) missingInfo.push("PSU đề xuất");
    if (c.architecture) reasons.push(`Kiến trúc ${c.architecture}${c.launchYear ? ` (ra mắt ${c.launchYear})` : ""}.`);
    if (needs.aiWeight > 0) reasons.push(`Điểm AI ${cap.score}/100 (${cap.label}).`);
    if (needs.gamingWeight > 0) reasons.push(`Phù hợp nhu cầu gaming: ${c.vramGb}GB VRAM.`);
    reasons.push(`Giá trị theo nhu cầu của bạn: ${round1(best.valuePerMillion)} điểm mỗi triệu ₫ (${needs.needLabel}).`);

    if (c.vramGb >= minVram) pros.push(`Đạt yêu cầu VRAM tối thiểu ${minVram}GB.`);
    if (cap.score >= 70) pros.push("Hệ sinh thái AI mạnh.");
    if (c.price / Math.max(1, c.vramGb) < 1_000_000) pros.push("Giá/GB VRAM tốt.");
    if (c.condition === "new") pros.push("Hàng mới (kiểm tra chính sách bảo hành của nhà bán).");

    if (c.sampleCount < 3) cons.push("Ít nguồn giá, cần kiểm tra thêm.");
    if (cap.breakdown.ecosystem < 70 && needs.aiWeight > 0) cons.push("Hệ sinh thái AI hạn chế hơn CUDA.");
    if (c.vramGb < 16 && needs.aiWeight >= 1) cons.push("VRAM <16GB sẽ hạn chế model AI lớn.");
    if (c.tdpW && c.tdpW > 250) cons.push(`Tiêu thụ điện cao (${c.tdpW}W), cần PSU tốt.`);
    for (const sr of softBySlug.get(c.slug) ?? []) cons.push(capitalize(sr) + ".");

    // GPU khác cùng tầm giá (±25% giá) — tách riêng, sắp theo giá
    const sameRange = scored
      .filter((x) => x.c.slug !== c.slug && Math.abs(x.c.price - c.price) <= c.price * 0.25)
      .sort((a, b) => a.c.price - b.c.price)
      .slice(0, 3)
      .map((x) => ({ slug: x.c.slug, name: x.c.name, price: x.c.price, condition: x.c.condition }));

    return {
      role,
      roleLabel: ROLE_LABELS[role],
      candidate: c,
      score: Math.round(best[key] * 10) / 10,
      valuePerMillion: round1(best.valuePerMillion),
      sameRange,
      missingInfo,
      reasons,
      pros,
      cons,
    };
  };

  const picks = [
    makePick("overall", "overall"),
    makePick("budget", "budgetScore"),
    makePick("ai", "aiScore"),
    makePick("longevity", "longevityScore"),
    makePick("upgrade", "upgradeScore"),
  ].filter((p): p is AdvisorPick => p !== null);

  return { picks, alternatives: [], considered: hardPass.length, rejected, formula: ADVISOR_FORMULA, notes, warnings };
}

/** Tuổi giá (giờ) nếu candidate có priceUpdatedAt; null nếu không có. */
function priceAgeHours(c: AdvisorCandidate & { priceAgeHours?: number | null }): number | null {
  if (c.priceUpdatedAt) return (Date.now() - new Date(c.priceUpdatedAt).getTime()) / 3_600_000;
  if (typeof c.priceAgeHours === "number") return c.priceAgeHours;
  return null;
}

function fmtTr(n: number): string {
  return `${Math.round(n / 1_000_000)} triệu ₫`;
}
function fmtVnd(n: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(n))} ₫`;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
