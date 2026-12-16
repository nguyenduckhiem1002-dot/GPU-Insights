import { normalizeKey, parseGpuName, slugify } from "./normalize";
import type { Brand, ParsedGpuName } from "./normalize";

export type { Brand, ParsedGpuName };
export { normalizeKey, parseGpuName, slugify };

export interface PriceStats {
  median: number;
  min: number;
  max: number;
  avg: number;
  count: number;
}

export interface PriceParseOptions {
  condition?: "new" | "used" | "refurbished";
  isBundle?: boolean;
  contextText?: string;
}

const INVALID_PATTERNS = [
  /liên hệ/i,
  /lien he/i,
  /đặt cọc/i,
  /dat coc/i,
  /trả góp/i,
  /tra gop/i,
  /\/\s*tháng/i,
  /\/thang/i,
  /hàng tháng/i,
  /góp từ/i,
  /sắp về/i,
  /ngừng kinh doanh/i,
];

/**
 * Parse giá VNĐ từ text nhà bán lẻ.
 * Trả về null nếu là giá không hợp lệ: 0đ, "liên hệ", trả góp/tháng, đặt cọc, giá máy nguyên bộ.
 */
export function parseVndPrice(text: string | null | undefined, opts?: PriceParseOptions): number | null {
  if (text == null) return null;
  const raw = String(text).trim();
  if (!raw) return null;

  const context = `${raw} ${opts?.contextText ?? ""}`;
  if (INVALID_PATTERNS.some((r) => r.test(context))) return null;
  if (opts?.isBundle) return null;
  if (opts?.condition && opts.condition !== "new" && !/cũ|used|refurb/i.test(context)) {
    // Không cho phép giá mới gán nhầm thành giá cũ nếu context không nói gì.
    // (giữ hàm thuần: việc gán condition do collector quyết định; ở đây chỉ chặn rõ ràng bundle/liên hệ)
  }

  // "30.990.000đ" | "2,399,000 ₫" | "2399000" | "30.990.000 VND"
  const digitsOnly = raw.replace(/[^\d]/g, "");
  if (!digitsOnly) return null;
  // Nếu text có định dạng "1.234.567" hoặc "1,234,567" thì bỏ dấu phân cách; "2.5" là số thập phân → loại
  if (/^\d+[.,]\d{1,2}$/.test(raw.replace(/\s*(đ|₫|vnd)\s*$/i, "").trim())) return null;
  const value = parseInt(digitsOnly, 10);
  if (!Number.isFinite(value)) return null;
  // Giá GPU VNĐ hợp lý: từ 300k tới 1.5 tỷ
  if (value < 300_000 || value > 1_500_000_000) return null;
  return value;
}

export function isInstallmentOrDeposit(text: string): boolean {
  return /(trả góp|tra gop|đặt cọc|\/\s*tháng|hàng tháng|góp từ|trả trước)/i.test(text);
}

/** Median (trung vị) — với mảng chẵn, lấy trung bình cộng 2 phần tử giữa. */
export function median(values: number[]): number | null {
  const arr = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (arr.length === 0) return null;
  const mid = Math.floor(arr.length / 2);
  if (arr.length % 2 === 1) return arr[mid];
  return Math.round((arr[mid - 1] + arr[mid]) / 2);
}

export function priceStats(values: number[]): PriceStats | null {
  const arr = values.filter((v) => Number.isFinite(v));
  if (arr.length === 0) return null;
  const sorted = arr.slice().sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const med = median(sorted);
  if (med === null) return null;
  return {
    median: med,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: Math.round(sum / sorted.length),
    count: sorted.length,
  };
}

/**
 * Phát hiện giá bất thường so với median bằng MAD (median absolute deviation).
 * Trả về mảng boolean cùng độ dài: true = outlier.
 */
export function detectOutliers(values: number[], threshold = 3.5): boolean[] {
  if (values.length < 3) return values.map(() => false);
  const med = median(values);
  if (med === null || med === 0) return values.map(() => false);
  const deviations = values.map((v) => Math.abs(v - med));
  const mad = median(deviations) ?? 0;
  if (mad === 0) {
    return values.map((v) => Math.abs(v - med) > med * 3);
  }
  return values.map((v) => (0.6745 * Math.abs(v - med)) / mad > threshold);
}

export interface PriceSample {
  retailerId: number;
  price: number;
  inStock: boolean;
  condition: "new" | "used" | "refurbished";
  observedAt: string;
}

/**
 * Tính thống kê giá thị trường hiện tại cho một variant:
 * - chỉ lấy condition khớp, còn hàng, quan sát ≤ 72h
 * - mỗi nhà bán lấy giá thấp nhất
 * - loại outlier
 */
export function buildPriceStats(
  samples: PriceSample[],
  condition: "new" | "used" | "refurbished",
  now: Date = new Date(),
): PriceStats | null {
  const fresh = samples.filter((s) => {
    if (s.condition !== condition) return false;
    if (!s.inStock) return false;
    const ageH = (now.getTime() - new Date(s.observedAt).getTime()) / 3_600_000;
    return ageH <= 72;
  });
  const byRetailer = new Map<number, number>();
  for (const s of fresh) {
    const cur = byRetailer.get(s.retailerId);
    if (cur === undefined || s.price < cur) byRetailer.set(s.retailerId, s.price);
  }
  const prices = [...byRetailer.values()];
  if (prices.length === 0) return null;
  const flags = detectOutliers(prices);
  const clean = prices.filter((_, i) => !flags[i]);
  return priceStats(clean.length ? clean : prices);
}

/** confidence: dựa trên số nguồn & độ mới. 0..1 */
export function priceConfidence(count: number, newestObservedAt: string | null, now: Date = new Date()): number {
  if (count <= 0 || !newestObservedAt) return 0;
  const ageH = Math.max(0, (now.getTime() - new Date(newestObservedAt).getTime()) / 3_600_000);
  let src = 0;
  if (count === 1) src = 0.35;
  else if (count === 2) src = 0.65;
  else src = 0.9;
  if (ageH > 72) return 0;
  const fresh = ageH > 24 ? 0.5 : 1;
  return Math.round(src * (0.5 + 0.5 * fresh) * 100) / 100;
}

export function freshness(
  observedAt: string | null,
  now: Date = new Date(),
): "fresh" | "needs_refresh" | "stale" | "unknown" {
  if (!observedAt) return "unknown";
  const ageH = (now.getTime() - new Date(observedAt).getTime()) / 3_600_000;
  if (ageH <= 24) return "fresh";
  if (ageH <= 72) return "needs_refresh";
  return "stale";
}

export function formatVnd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "Chưa có dữ liệu";
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(n))} ₫`;
}

/* ============================================================================
 * PHASE 1 — Phân loại giá & thống kê thị trường thống nhất (dùng chung cho
 * collector, queries, API, advisor, price history).
 * ========================================================================== */

export type PriceKind =
  | "retail" // giá bán lẻ thực tế, mua rời được
  | "bundle" // chỉ bán kèm build PC
  | "list_only" // chỉ có giá niêm yết, không có giá bán
  | "installment" // giá trả góp/tháng
  | "deposit" // giá đặt cọc
  | "contact" // liên hệ
  | "out_of_stock" // hết hàng
  | "unknown_stock" // không xác định được tồn kho
  | "invalid"; // không hợp lệ (0đ, ngoài khoảng...)

export interface PriceClassification {
  kind: PriceKind;
  /** giá dùng được cho thống kê thị trường (retail, còn hàng xác nhận, condition hợp lệ) */
  marketEligible: boolean;
  /** giá hiệu lực để hiển thị tham khảo (có thể là list_only) — null nếu không mua rời được */
  displayPrice: number | null;
  reason: string;
}

export interface ClassifyPriceInput {
  priceSale: number | null | undefined;
  priceList?: number | null | undefined;
  priceNote?: string | null;
  contextText?: string | null;
  stockStatus?: string | null;
  condition?: "new" | "used" | "refurbished" | string | null;
}

const BUNDLE_RE = /(chỉ bán kèm|chỉ bán build|kèm build|kèm pc|mua kèm|kèm theo pc|bundle|combo|nguyên bộ)/i;
const INSTALLMENT_RE = /(trả góp|tra gop|góp từ|\/\s*tháng|mỗi tháng|hàng tháng|trả trước)/i;
const DEPOSIT_RE = /(đặt cọc|dat coc|tiền cọc)/i;
const CONTACT_RE = /(liên hệ|lien he|call|hỏi giá)/i;

/** Phân loại một dòng giá theo quy tắc nghiệp vụ chung. */
export function classifyPrice(input: ClassifyPriceInput): PriceClassification {
  const note = `${input.priceNote ?? ""} ${input.contextText ?? ""}`;
  const stock = (input.stockStatus ?? "unknown").toLowerCase();
  const cond = (input.condition ?? "new").toLowerCase();

  if (BUNDLE_RE.test(note)) {
    return { kind: "bundle", marketEligible: false, displayPrice: null, reason: "Chỉ bán kèm build PC — không phải giá GPU rời" };
  }
  if (INSTALLMENT_RE.test(note)) {
    return { kind: "installment", marketEligible: false, displayPrice: null, reason: "Giá trả góp/tháng — không phải giá bán" };
  }
  if (DEPOSIT_RE.test(note)) {
    return { kind: "deposit", marketEligible: false, displayPrice: null, reason: "Giá đặt cọc — không phải giá bán" };
  }
  if (CONTACT_RE.test(note) && (input.priceSale == null || input.priceSale <= 0)) {
    return { kind: "contact", marketEligible: false, displayPrice: null, reason: "Giá liên hệ" };
  }

  const sale = input.priceSale != null && input.priceSale > 0 ? input.priceSale : null;
  const list = input.priceList != null && input.priceList > 0 ? input.priceList : null;

  if (stock === "out_of_stock") {
    return { kind: "out_of_stock", marketEligible: false, displayPrice: sale ?? list, reason: "Hết hàng — không dùng cho giá thị trường hiện tại" };
  }
  if (sale == null) {
    if (list != null) {
      return { kind: "list_only", marketEligible: false, displayPrice: list, reason: "Chỉ có giá niêm yết, không có giá bán thực tế" };
    }
    return { kind: "invalid", marketEligible: false, displayPrice: null, reason: "Không có giá hợp lệ" };
  }
  if (stock !== "in_stock") {
    return { kind: "unknown_stock", marketEligible: false, displayPrice: sale, reason: "Chưa xác nhận còn hàng" };
  }
  if (!["new", "used", "refurbished"].includes(cond)) {
    return { kind: "invalid", marketEligible: false, displayPrice: sale, reason: "Tình trạng hàng không hợp lệ" };
  }
  // Giá bán phải nằm trong khoảng hợp lệ VND
  if (sale < 300_000 || sale > 1_500_000_000) {
    return { kind: "invalid", marketEligible: false, displayPrice: null, reason: "Giá ngoài khoảng hợp lệ (300k–1,5 tỷ)" };
  }
  return { kind: "retail", marketEligible: true, displayPrice: sale, reason: cond === "new" ? "Giá bán lẻ hợp lệ" : `Giá bán lẻ hợp lệ (${cond === "used" ? "hàng cũ" : "tân trang"})` };
}

/** Ngày theo múi giờ Việt Nam (Asia/Ho_Chi_Minh) dạng YYYY-MM-DD — không phụ thuộc múi giờ máy chạy. */
export function vnDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "00";
  const day = parts.find((p) => p.type === "day")?.value ?? "00";
  return `${y}-${m}-${day}`;
}

export interface MarketListingSample {
  listingId: number;
  retailerId: number;
  condition: "new" | "used" | "refurbished";
  priceSale: number | null;
  stockStatus: string;
  priceKind?: PriceKind | string | null;
  observedAt: string | null; // thời điểm ghi nhận giá hợp lệ (price_updated_at)
}

export interface MarketSnapshotResult {
  /** null nếu không còn nguồn hợp lệ → snapshot phải bị vô hiệu hoá */
  stats: PriceStats | null;
  /** các nguồn thực sự được sử dụng sau khi lọc (mỗi retailer 1 giá) */
  usedSources: { retailerId: number; price: number }[];
  /** outlier bị gắn nhãn (giữ lại để đối soát, không dùng làm giá hợp lệ tốt nhất) */
  outliers: { retailerId: number; price: number }[];
  /** nguồn bị loại kèm lý do */
  excluded: { listingId: number; retailerId: number; price: number | null; reason: string }[];
  newestObservedAt: string | null;
  /** true nếu mọi nguồn đều quá hạn (>72h) */
  allStale: boolean;
}

/**
 * Tính snapshot thị trường thống nhất cho một (variant, condition):
 * - chỉ condition khớp
 * - priceKind retail (hoặc chưa có priceKind → chỉ nhận nếu priceSale>0 & in_stock)
 * - stockStatus === 'in_stock'
 * - observedAt ≤ 72h (dùng price_updated_at, không phải last_seen_at)
 * - mỗi nhà bán lẻ lấy giá thấp nhất
 * - MAD outlier: giữ lại để đối soát, không dùng để tính median/min/max/avg
 * - nếu không còn nguồn hợp lệ → stats=null (vô hiệu hoá snapshot)
 */
export function computeMarketSnapshot(samples: MarketListingSample[], condition: "new" | "used" | "refurbished", now: Date = new Date()): MarketSnapshotResult {
  const excluded: MarketSnapshotResult["excluded"] = [];
  const eligible: { retailerId: number; price: number; observedAt: string; listingId: number }[] = [];
  let anyFresh = false;
  let anyStale = false;

  for (const s of samples) {
    if (s.condition !== condition) continue;
    const price = s.priceSale;
    if (price == null || price <= 0) {
      excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price: price ?? null, reason: "Không có giá bán hợp lệ" });
      continue;
    }
    const kind = (s.priceKind ?? null) as PriceKind | null;
    if (kind && kind !== "retail") {
      excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price, reason: `Loại giá không hợp lệ: ${kind}` });
      continue;
    }
    if (kind == null) {
      const cls = classifyPrice({ priceSale: s.priceSale, stockStatus: s.stockStatus, condition: s.condition });
      if (!cls.marketEligible) {
        excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price, reason: cls.reason });
        continue;
      }
    } else if (s.stockStatus !== "in_stock") {
      excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price, reason: `Tồn kho: ${s.stockStatus}` });
      continue;
    }
    if (!s.observedAt) {
      excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price, reason: "Không có thời điểm quan sát giá" });
      continue;
    }
    const ageH = (now.getTime() - new Date(s.observedAt).getTime()) / 3_600_000;
    if (ageH > 72) {
      anyStale = true;
      excluded.push({ listingId: s.listingId, retailerId: s.retailerId, price, reason: `Giá quá 72h (${Math.round(ageH)}h) — không còn là giá hiện tại` });
      continue;
    }
    anyFresh = true;
    eligible.push({ retailerId: s.retailerId, price, observedAt: s.observedAt, listingId: s.listingId });
  }

  if (eligible.length === 0) {
    return { stats: null, usedSources: [], outliers: [], excluded, newestObservedAt: null, allStale: anyStale && !anyFresh };
  }

  // mỗi nhà bán 1 giá thấp nhất (nếu trùng retailer, lấy giá mới nhất/ thấp nhất — xác định, không phụ thuộc thứ tự)
  const byRetailer = new Map<number, { price: number; observedAt: string }>();
  for (const e of eligible) {
    const cur = byRetailer.get(e.retailerId);
    if (!cur || e.price < cur.price || (e.price === cur.price && e.observedAt > cur.observedAt)) {
      byRetailer.set(e.retailerId, { price: e.price, observedAt: e.observedAt });
    }
  }
  const entries = [...byRetailer.entries()].map(([retailerId, v]) => ({ retailerId, ...v })).sort((a, b) => a.retailerId - b.retailerId);
  const prices = entries.map((e) => e.price);
  const flags = detectOutliers(prices);
  const usedSources: { retailerId: number; price: number }[] = [];
  const outliers: { retailerId: number; price: number }[] = [];
  entries.forEach((e, i) => {
    if (flags[i]) outliers.push({ retailerId: e.retailerId, price: e.price });
    else usedSources.push({ retailerId: e.retailerId, price: e.price });
  });
  const statPrices = usedSources.map((u) => u.price);
  const stats = priceStats(statPrices.length ? statPrices : prices);
  const newestObservedAt = entries.reduce((m, e) => (e.observedAt > m ? e.observedAt : m), "");
  return { stats, usedSources: usedSources.length ? usedSources : entries.map((e) => ({ retailerId: e.retailerId, price: e.price })), outliers, excluded, newestObservedAt, allStale: false };
}
