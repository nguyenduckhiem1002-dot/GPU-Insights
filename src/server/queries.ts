import { getDb } from "./db";
import { computeAiCapability, type AiCapability } from "../lib/ai";
import { forecastGpu, type ForecastResult, type ForecastGpu } from "../lib/forecast";
import { priceConfidence, freshness, vnDayKey, detectOutliers, priceStats, classifyPrice, computeMarketSnapshot } from "../lib/pricing";

export interface VariantRow {
  id: number;
  slug: string;
  name: string;
  vramGb: number;
  memoryType: string | null;
  memoryBusBits: number | null;
  memoryBandwidthGbs: number | null;
  memoryClockMhz: number | null;
  formFactor: string;
  variantNote: string | null;
  chipId: number;
  chipSlug: string;
  chipName: string;
  brand: string;
  family: string;
  series: string;
  segment: string;
  architecture: string | null;
  launchDate: string | null;
  processNm: string | null;
  cudaCores: number | null;
  streamProcessors: number | null;
  xeCores: number | null;
  tensorCores: number | null;
  rtCores: number | null;
  baseClockMhz: number | null;
  boostClockMhz: number | null;
  fp32Tflops: number | null;
  fp16Tflops: number | null;
  bf16Tflops: number | null;
  fp8Tflops: number | null;
  int8Tops: number | null;
  tdpW: number | null;
  psuRecommendedW: number | null;
  pcie: string | null;
  supportsCuda: number;
  supportsRocm: number;
  supportsOneapi: number;
  cudaSupport: string | null;
  rocmSupport: string | null;
  oneapiSupport: string | null;
  frameworkSourceUrl: string | null;
  specSourceUrl: string;
  specSourceName: string;
  specVerifiedAt: string;
  notes: string | null;
}

export interface MarketPrice {
  condition: string;
  medianPrice: number;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;
  sampleCount: number;
  computedAt: string;
  confidence: number;
  freshness: "fresh" | "needs_refresh" | "stale" | "unknown";
}

export interface VariantWithPrice extends VariantRow {
  newPrice: MarketPrice | null;
  usedPrice: MarketPrice | null;
  ai: AiCapability;
  pricePerGb: number | null;
  bestOffer: { retailerName: string; retailerSlug: string; price: number; url: string; condition: string } | null;
  listingCount: number;
  /** URL ảnh thật mẫu lấy từ listing của variant (ưu tiên listing có giá còn hàng) */
  imageUrl: string | null;
  imageSource: string | null;
}

export function getAllVariants(): VariantRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT v.id, v.slug, v.name, v.vram_gb as vramGb, v.memory_type as memoryType, v.memory_bus_bits as memoryBusBits,
              v.memory_bandwidth_gbs as memoryBandwidthGbs, v.memory_clock_mhz as memoryClockMhz, v.form_factor as formFactor,
              v.variant_note as variantNote, c.id as chipId, c.slug as chipSlug, c.name as chipName, c.brand, c.family,
              c.series, c.segment, c.architecture, c.launch_date as launchDate, c.process_nm as processNm,
              c.cuda_cores as cudaCores, c.stream_processors as streamProcessors, c.xe_cores as xeCores,
              c.tensor_cores as tensorCores, c.rt_cores as rtCores, c.base_clock_mhz as baseClockMhz, c.boost_clock_mhz as boostClockMhz,
              c.fp32_tflops as fp32Tflops, c.fp16_tflops as fp16Tflops, c.bf16_tflops as bf16Tflops, c.fp8_tflops as fp8Tflops,
              c.int8_tops as int8Tops, c.tdp_w as tdpW, c.psu_recommended_w as psuRecommendedW, c.pcie,
              c.supports_cuda as supportsCuda, c.supports_rocm as supportsRocm, c.supports_oneapi as supportsOneapi,
              c.cuda_support as cudaSupport, c.rocm_support as rocmSupport, c.oneapi_support as oneapiSupport, c.framework_source_url as frameworkSourceUrl,
              c.spec_source_url as specSourceUrl, c.spec_source_name as specSourceName, c.spec_verified_at as specVerifiedAt, c.notes
       FROM gpu_variants v JOIN gpu_chips c ON c.id = v.chip_id
       WHERE v.form_factor = 'desktop'
       ORDER BY c.brand, c.segment, v.vram_gb DESC, v.name`,
    )
    .all() as VariantRow[];
}

export function variantToAi(v: VariantRow): AiCapability {
  return computeAiCapability({
    vramGb: v.vramGb,
    memoryBandwidthGbs: v.memoryBandwidthGbs,
    fp16Tflops: v.fp16Tflops,
    fp8Tflops: v.fp8Tflops,
    brand: v.brand as "nvidia" | "amd" | "intel" | "unknown",
    supportsCuda: !!v.supportsCuda,
    supportsRocm: !!v.supportsRocm,
    supportsOneapi: !!v.supportsOneapi,
    cudaSupport: (v.cudaSupport as "official" | "community" | "none" | "unverified" | null) ?? null,
    rocmSupport: (v.rocmSupport as "official" | "community" | "none" | "unverified" | null) ?? null,
    oneapiSupport: (v.oneapiSupport as "official" | "community" | "none" | "unverified" | null) ?? null,
    architecture: v.architecture,
    launchYear: v.launchDate ? parseInt(v.launchDate.slice(0, 4), 10) : null,
    tdpW: v.tdpW,
  });
}

export function variantToForecast(v: VariantRow): ForecastResult {
  const g: ForecastGpu = {
    vramGb: v.vramGb,
    memoryBandwidthGbs: v.memoryBandwidthGbs,
    fp16Tflops: v.fp16Tflops,
    launchYear: v.launchDate ? parseInt(v.launchDate.slice(0, 4), 10) : null,
    architecture: v.architecture,
    brand: v.brand as ForecastGpu["brand"],
    supportsCuda: !!v.supportsCuda,
    supportsRocm: !!v.supportsRocm,
    supportsOneapi: !!v.supportsOneapi,
    tdpW: v.tdpW,
  };
  return forecastGpu(g);
}

// Các bản RTX PRO 6000 Workstation 600 W không phải Max-Q 300 W. Không gán
// lại mã trong lúc đọc: bỏ liên kết chưa xác minh khỏi cả giá, lịch sử và ảnh.
const EXACT_EDITION = `matches_vram(l.raw_title, v.vram_gb) = 1 AND (v.slug <> 'rtx-pro-6000-blackwell-max-q-workstation-edition-96gb'
  OR lower(replace(replace(l.raw_title, '-', ''), ' ', '')) LIKE '%maxq%')`;

// Ngoại lệ kiểm chứng trên chính trang sản phẩm, chỉ áp dụng cho hai lượt đo
// 10:55–11:00 giờ VN ngày 16/12/2026. Không chặn quan sát mới ở cùng URL.
const capturedRestrictions = new Map<string, "bundle" | "preorder">([
  ["https://hacom.vn/card-man-hinh-gigabyte-aorus-geforce-rtx-5070-infinity-12gb-gddr7-vggi0745", "bundle"],
  ["https://hacom.vn/card-man-hinh-nvidia-rtx-a5500-24gb-gddr6-leadtek", "preorder"],
  ["https://hacom.vn/card-man-hinh-nvidia-rtx-5880-ada-48gb-gddr6", "preorder"],
  ["https://hacom.vn/vga-leadtek-nvidia-rtx-pro-5000-48gb", "preorder"],
  ["https://hacom.vn/card-man-hinh-leadtek-nvidia-rtx-pro-5000-blackwell-72gb-vgle0088", "preorder"],
  ["https://hacom.vn/vga-leadtek-nvidia-rtx-pro-6000-96gb-max-q", "preorder"],
]);

function observedRestriction(url: string, observedAt: string) {
  const observed = Date.parse(observedAt);
  if (observed >= Date.UTC(2026, 11, 16, 3, 55) && observed < Date.UTC(2026, 11, 16, 4, 1)) {
    return capturedRestrictions.get(url);
  }
}

// Ví dụ lỗi dính số GDDR7 vào giá 15.490.000 → 715.490.000.
// Chỉ cách ly chênh lệch cực lớn; tuyệt đối không lấy giá gạch ngang thay giá bán.
function inconsistentSale(sale: number | null, list: number | null) {
  return sale != null && list != null && list > 0 && sale > list * 5;
}

// KCCShop trả đường dẫn /media/product/... theo website của nhà bán,
// không phải đường dẫn trên máy chủ GPU Insights.
function listingImageUrl(value: string | null, website: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, website);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

type OfferRow = ListingDetail & { variantId: number; retailerId: number; condition: "new" | "used" | "refurbished" };

/** Một nguồn cho số liệu, liên kết và trạng thái. Snapshot lưu sẵn có thể còn
 * chứa giá bị loại hoặc đã cũ dù một nhà bán khác vừa được cập nhật. */
function getCurrentMarket(variantId?: number) {
  const now = new Date();
  const rows = getDb().prepare(
    `SELECT l.id, l.variant_id AS variantId, r.id AS retailerId, r.name AS retailerName,
            r.slug AS retailerSlug, r.website AS retailerWebsite, l.raw_title AS rawTitle,
            l.url, l.image_url AS imageUrl, l.price_sale AS priceSale, l.price_list AS priceList,
            l.condition, l.stock_status AS stockStatus, l.warranty_months AS warrantyMonths,
            l.last_seen_at AS lastSeenAt, l.verified_at AS verifiedAt, l.price_note AS priceNote,
            l.price_kind AS priceKind,
            CASE WHEN l.price_kind IS NULL AND l.price_updated_at IS NULL THEN (
              SELECT MAX(ph.observed_at) FROM price_history ph WHERE ph.listing_id = l.id
                AND ph.price = l.price_sale AND ph.is_valid = 1 AND ph.price_kind = 'retail'
            ) ELSE l.price_updated_at END AS priceUpdatedAt
     FROM listings l JOIN retailers r ON r.id = l.retailer_id JOIN gpu_variants v ON v.id = l.variant_id
     WHERE v.form_factor = 'desktop' AND ${EXACT_EDITION}
       AND (l.price_sale IS NOT NULL OR l.price_list IS NOT NULL OR l.price_kind IS NOT NULL)
       ${variantId == null ? "" : "AND l.variant_id = ?"}
     ORDER BY l.price_sale IS NULL, l.price_sale ASC, priceUpdatedAt DESC, l.id ASC`,
  ).all(...(variantId == null ? [] : [variantId])) as OfferRow[];

  const groups = new Map<string, OfferRow[]>();
  for (const row of rows) {
    row.isCurrentOffer = false;
    if (variantId != null) row.imageUrl = listingImageUrl(row.imageUrl, row.retailerWebsite);
    // DB cũ chưa phân loại: chỉ dùng thời điểm của đúng giá, không dùng lần
    // quét trang (last_seen_at) để gia hạn một giá mất dấu.
    const classification = classifyPrice({ ...row, contextText: row.rawTitle });
    if (!row.priceKind || row.priceKind === "retail") row.priceKind = classification.kind;
    const restriction = observedRestriction(row.url, row.priceUpdatedAt ?? row.lastSeenAt);
    if (restriction === "preorder") {
      row.priceKind = "unknown_stock";
      row.stockStatus = "preorder";
      row.priceNote = "Đặt trước, giao sau";
    } else if (restriction === "bundle") {
      row.priceKind = "bundle";
      row.priceNote = "Chỉ bán kèm PC lắp ráp";
    }
    if (inconsistentSale(row.priceSale, row.priceList)) row.priceKind = "invalid";
    if (!classification.marketEligible || row.priceKind !== "retail" || !row.priceUpdatedAt) continue;
    const age = now.getTime() - Date.parse(row.priceUpdatedAt);
    if (!Number.isFinite(age) || age < 0 || age > 72 * 3_600_000) continue;
    const key = `${row.variantId}|${row.condition}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }

  const prices = new Map<string, MarketPrice>();
  const bestByVariant = new Map<number, NonNullable<VariantWithPrice["bestOffer"]>>();
  const countMap = new Map<number, number>();
  for (const [key, group] of groups) {
    const { condition, variantId: id } = group[0];
    const { stats, usedSources } = computeMarketSnapshot(group.map((r) => ({
      listingId: r.id, retailerId: r.retailerId, stockStatus: r.stockStatus, priceKind: r.priceKind,
      condition, priceSale: r.priceSale, observedAt: r.priceUpdatedAt,
    })), condition, now);
    if (!stats) continue;
    const used = new Map(usedSources.map((s) => [s.retailerId, s.price]));
    const offers = group.filter((r) => used.has(r.retailerId));
    for (const offer of offers) offer.isCurrentOffer = true;
    // Chỉ nguồn tham gia trung vị mới được cập nhật độ mới, không dùng
    // timestamp của outlier hoặc của SKU đắt hơn tại cùng cửa hàng.
    const winners = offers.filter((r) => used.get(r.retailerId) === r.priceSale);
    const newest = new Date(Math.max(...winners.map((r) => Date.parse(r.priceUpdatedAt!)))).toISOString();
    prices.set(key, {
      condition, medianPrice: stats.median, minPrice: stats.min, maxPrice: stats.max,
      avgPrice: stats.avg, sampleCount: stats.count, computedAt: newest,
      confidence: priceConfidence(stats.count, newest, now), freshness: freshness(newest, now),
    });
    if (condition !== "new") continue;
    const { retailerName, retailerSlug, url } = winners[0]; // ORDER BY price ASC
    bestByVariant.set(id, { retailerName, retailerSlug, url, condition, price: stats.min });
    countMap.set(id, offers.length);
  }
  return { rows, prices, bestByVariant, countMap };
}

/** A variant's price for a condition, chasing the chip-level fallback (same chipset, another variant) is NOT done — only exact variant. */
export function getVariantsWithPrices(): VariantWithPrice[] {
  const db = getDb();
  const variants = getAllVariants();
  const { prices, bestByVariant, countMap } = getCurrentMarket();
  const imageRows = db
    .prepare(
      `SELECT variant_id as variantId, image_url as imageUrl, image_source as imageSource, r.website AS retailerWebsite
       FROM listings l JOIN gpu_variants v ON v.id = l.variant_id JOIN retailers r ON r.id = l.retailer_id
       WHERE ${EXACT_EDITION} AND image_url IS NOT NULL AND image_url != ''
         AND image_url NOT LIKE 'data:%'
         AND lower(image_url) NOT LIKE '%appbuyxgety%' AND lower(image_url) NOT LIKE '%icon%'
         AND lower(image_url) NOT LIKE '%logo%' AND lower(image_url) NOT LIKE '%banner%'
         AND lower(image_url) NOT LIKE '%placeholder%' AND lower(image_url) NOT LIKE '%gift%'
       ORDER BY CASE WHEN stock_status != 'out_of_stock' AND price_sale IS NOT NULL THEN 0 ELSE 1 END, price_sale ASC`,
    )
    .all() as { variantId: number; imageUrl: string; imageSource: string | null; retailerWebsite: string }[];
  const imageMap = new Map<number, { url: string; source: string | null }>();
  for (const r of imageRows) {
    if (imageMap.has(r.variantId)) continue;
    const url = listingImageUrl(r.imageUrl, r.retailerWebsite);
    if (url) imageMap.set(r.variantId, { url, source: r.imageSource });
  }

  return variants.map((v) => {
    const np = prices.get(`${v.id}|new`) ?? null;
    const up = prices.get(`${v.id}|used`) ?? null;
    const ai = variantToAi(v);
    const img = imageMap.get(v.id);
    return {
      ...v,
      newPrice: np,
      usedPrice: up,
      ai,
      pricePerGb: np ? Math.round(np.medianPrice / Math.max(1, v.vramGb)) : null,
      bestOffer: bestByVariant.get(v.id) ?? null,
      listingCount: countMap.get(v.id) ?? 0,
      imageUrl: img?.url ?? null,
      imageSource: img?.source ?? null,
    };
  });
}

/** Histogram of actual current retail listings, NOT a time series. Last bin is open. */
export function getOfferBins(variants: Pick<VariantRow, "id" | "brand">[]) {
  const brands = new Map(variants.map((v) => [v.id, v.brand]));
  const bins = new Map([...new Set(brands.values())].map((b) => [b, Array<number>(31).fill(0)]));
  for (const row of getCurrentMarket().rows) {
    if (row.isCurrentOffer && row.condition === "new" && row.priceSale) {
      const counts = bins.get(brands.get(row.variantId) ?? "");
      if (counts) counts[Math.min(30, Math.floor(row.priceSale / 2_000_000))]++;
    }
  }
  return [...bins].map(([brand, bins]) => ({ brand, bins }));
}

export function getVariantBySlug(slug: string): VariantWithPrice | null {
  return getVariantsWithPrices().find((v) => v.slug === slug || v.chipSlug === slug) ?? null;
}

export function getVariantById(id: number): VariantWithPrice | null {
  return getVariantsWithPrices().find((v) => v.id === id) ?? null;
}

export interface ListingDetail {
  id: number;
  retailerName: string;
  retailerSlug: string;
  retailerWebsite: string;
  rawTitle: string;
  url: string;
  imageUrl: string | null;
  priceSale: number | null;
  priceList: number | null;
  condition: string;
  stockStatus: string;
  warrantyMonths: number | null;
  lastSeenAt: string;
  verifiedAt: string | null;
  priceNote: string | null;
  /** loại giá theo phân loại thống nhất */
  priceKind: string | null;
  /** thời điểm ghi nhận giá hợp lệ gần nhất */
  priceUpdatedAt: string | null;
  /** Giá bán lẻ đúng phiên bản, còn hạn và không bị cách ly. */
  isCurrentOffer: boolean;
}

export function getListingsForVariant(variantId: number): ListingDetail[] {
  return getCurrentMarket(variantId).rows.sort((a, b) => Number(b.isCurrentOffer) - Number(a.isCurrentOffer));
}

export interface HistoryPoint {
  date: string;
  price: number;
  retailerName: string;
  retailerSlug: string;
  condition: string;
  url: string;
}

// Chỉ áp dụng ghi chú của listing cũ cho phép đo cùng ngày, cùng giá.
// Không xóa lịch sử bán lẻ trước đó khi hôm nay nhà bán hết hàng / bán kèm.
function getRetailHistory(variantId?: number) {
  const rows = getDb().prepare(
    `SELECT l.variant_id AS variantId, ph.price, ph.observed_at AS observedAt,
            l.retailer_id AS retailerId, l.url, l.price_kind AS priceKind, l.price_note AS priceNote,
            l.last_seen_at AS lastSeenAt, l.price_list AS priceList, l.price_sale AS priceSale
     FROM price_history ph JOIN listings l ON l.id = ph.listing_id JOIN gpu_variants v ON v.id = l.variant_id
     WHERE v.form_factor = 'desktop' AND ${EXACT_EDITION} AND l.condition = 'new'
       AND ph.is_valid = 1 AND ph.price_kind = 'retail' AND ph.price BETWEEN 300000 AND 1500000000
       ${variantId == null ? "" : "AND l.variant_id = ?"}
     ORDER BY ph.observed_at ASC, ph.id ASC`,
  ).all(...(variantId == null ? [] : [variantId])) as {
    variantId: number; retailerId: number; price: number; observedAt: string; url: string;
    priceKind: string | null; priceNote: string | null; lastSeenAt: string;
    priceList: number | null; priceSale: number | null;
  }[];
  return rows.filter((r) => {
    if (!Number.isFinite(Date.parse(r.observedAt)) || observedRestriction(r.url, r.observedAt)) return false;
    if (r.price === r.priceSale && inconsistentSale(r.price, r.priceList)) return false;
    if (r.priceKind != null || !r.priceNote || (r.price !== r.priceSale && r.price !== r.priceList)) return true;
    if (vnDayKey(r.observedAt) !== vnDayKey(r.lastSeenAt)) return true;
    return classifyPrice({ priceSale: r.price, priceNote: r.priceNote, stockStatus: "in_stock" }).marketEligible;
  });
}

/**
 * Lịch sử giá thực tế — thống nhất với giá thị trường:
 * - chỉ điểm đo hợp lệ (is_valid = 1, giá retail)
 * - gom theo NGÀY tại múi giờ Việt Nam (Asia/Ho_Chi_Minh)
 * - mỗi ngày, mỗi nhà bán lấy giá hợp lệ THẤP NHẤT (xác định, không phụ thuộc thứ tự đọc SQLite)
 * - loại outlier theo cùng quy tắc MAD
 * - không nội suy ngày thiếu; không tạo lịch sử giả
 */
export function getPriceHistory(variantId: number, days: number | null): { date: string; median: number; min: number; max: number; count: number; outliers: number }[] {
  const rows = getRetailHistory(variantId);

  // Gom theo ngày VN — không dùng substr(observed_at,1,10) (đó là ngày UTC).
  // Mỗi (ngày, retailer): lấy giá thấp nhất (nếu trùng giá, xác định theo retailerId).
  const byDay = new Map<string, Map<number, number>>();
  for (const r of rows) {
    if (!r.price || r.price <= 0) continue;
    const day = vnDayKey(r.observedAt);
    if (!byDay.has(day)) byDay.set(day, new Map());
    const m = byDay.get(day)!;
    const cur = m.get(r.retailerId);
    if (cur === undefined || r.price < cur) m.set(r.retailerId, r.price);
  }
  const cutoff = days ? new Date(Date.now() - Math.max(1, Math.floor(days)) * 86_400_000) : null;
  const cutoffDay = cutoff ? vnDayKey(cutoff.toISOString()) : null;
  const out: { date: string; median: number; min: number; max: number; count: number; outliers: number }[] = [];
  for (const [date, m] of [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (cutoffDay && date < cutoffDay) continue;
    const entries = [...m.entries()].sort((a, b) => a[0] - b[0]);
    const prices = entries.map((e) => e[1]);
    const flags = detectOutliers(prices);
    const clean = prices.filter((_, i) => !flags[i]);
    const used = clean.length ? clean : prices;
    const st = priceStats(used);
    if (!st) continue;
    out.push({ date, median: st.median, min: st.min, max: st.max, count: st.count, outliers: flags.filter(Boolean).length });
  }
  return out;
}

export interface RetailerInfo {
  id: number;
  slug: string;
  name: string;
  website: string;
  listings: number;
  matched: number;
  withPrice: number;
  lastSeen: string | null;
}

export function getRetailers(): RetailerInfo[] {
  const counts = new Map<number, number>();
  for (const row of getCurrentMarket().rows) {
    if (row.isCurrentOffer) counts.set(row.retailerId, (counts.get(row.retailerId) ?? 0) + 1);
  }
  const rows = getDb().prepare(
    `SELECT r.id, r.slug, r.name, r.website,
            COUNT(l.id) as listings,
            SUM(CASE WHEN l.variant_id IS NOT NULL THEN 1 ELSE 0 END) as matched,
            MAX(l.last_seen_at) as lastSeen
     FROM retailers r LEFT JOIN listings l ON l.retailer_id = r.id
     GROUP BY r.id ORDER BY r.name`,
  ).all() as Omit<RetailerInfo, "withPrice">[];
  return rows.map((r) => ({ ...r, withPrice: counts.get(r.id) ?? 0 }));
}

export interface Stats {
  chips: number;
  variants: number;
  variantsWithPrice: number;
  variantsWithListings: number;
  listings: number;
  listingsMatched: number;
  listingsWithPrice: number;
  listingsWithImage: number;
  retailers: number;
  retailersActive: number;
  historyPoints: number;
  with3Sources: number;
  byBrand: { brand: string; variants: number; withPrice: number }[];
  bySegment: { segment: string; variants: number }[];
  lastCollect: { startedAt: string; finishedAt: string | null; status: string; listingsSeen: number; listingsMatched: number } | null;
  totalMarketValue: number | null;
}

export function getStats(): Stats {
  const db = getDb();
  const one = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
  const chips = one("SELECT COUNT(*) c FROM gpu_chips");
  const variants = one("SELECT COUNT(*) c FROM gpu_variants WHERE form_factor='desktop'");
  const { prices, rows, bestByVariant } = getCurrentMarket();
  const newPrices = [...prices.values()].filter((v) => v.condition === "new");
  const variantsWithPrice = newPrices.length;
  const variantsWithListings = one("SELECT COUNT(DISTINCT variant_id) c FROM listings WHERE variant_id IS NOT NULL");
  const listings = one("SELECT COUNT(*) c FROM listings");
  const listingsMatched = one("SELECT COUNT(*) c FROM listings WHERE variant_id IS NOT NULL");
  const listingsWithPrice = rows.filter((r) => r.isCurrentOffer).length;
  const listingsWithImage = one("SELECT COUNT(*) c FROM listings WHERE image_url IS NOT NULL AND image_url != ''");
  const retailers = one("SELECT COUNT(*) c FROM retailers");
  const retailersActive = one("SELECT COUNT(DISTINCT l.retailer_id) c FROM listings l WHERE l.last_seen_at IS NOT NULL");
  const historyPoints = getRetailHistory().length;
  const with3Sources = newPrices.filter((v) => v.sampleCount >= 3).length;

  const coverage = new Map<string, { brand: string; variants: number; withPrice: number }>();
  for (const { id, brand } of getAllVariants()) {
    const entry = coverage.get(brand) ?? { brand, variants: 0, withPrice: 0 };
    entry.variants++;
    if (bestByVariant.has(id)) entry.withPrice++;
    coverage.set(brand, entry);
  }
  const byBrand = [...coverage.values()];
  const bySegment = db
    .prepare(
      `SELECT c.segment, COUNT(DISTINCT v.id) as variants FROM gpu_chips c JOIN gpu_variants v ON v.chip_id = c.id WHERE v.form_factor='desktop' GROUP BY c.segment ORDER BY variants DESC`,
    )
    .all() as { segment: string; variants: number }[];
  const run = db.prepare("SELECT started_at as startedAt, finished_at as finishedAt, status, listings_seen as listingsSeen, listings_matched as listingsMatched FROM collect_runs ORDER BY id DESC LIMIT 1").get() as Stats["lastCollect"];
  // total market value = tổng median của các variant mới có giá (chỉ để tham khảo, không phải metric chính)
  const totalMarketValue = newPrices.length ? newPrices.reduce((sum, v) => sum + v.medianPrice, 0) : null;

  return {
    chips, variants, variantsWithPrice, variantsWithListings,
    listings, listingsMatched, listingsWithPrice, listingsWithImage,
    retailers, retailersActive, historyPoints, with3Sources,
    byBrand, bySegment, lastCollect: run ?? null, totalMarketValue,
  };
}

/** Giá tổng hợp theo chipset: gom tất cả variant của cùng chip (nếu có nhiều bản VRAM). */
export function getChipsetAggregate(chipId: number): { variantId: number; variantName: string; vramGb: number; median: number | null; sampleCount: number }[] {
  const { prices } = getCurrentMarket();
  return getAllVariants().filter((v) => v.chipId === chipId).map((v) => {
    const p = prices.get(`${v.id}|new`);
    return { variantId: v.id, variantName: v.name, vramGb: v.vramGb, median: p?.medianPrice ?? null, sampleCount: p?.sampleCount ?? 0 };
  });
}

export interface AiModelRow {
  id: number;
  slug: string;
  name: string;
  family: string;
  totalParamsB: number;
  activeParamsB: number | null;
  layers: number;
  hiddenSize: number;
  numKvHeads: number;
  numAttentionHeads: number;
  headDim: number;
  nativeContext: number;
  sourceUrl: string | null;
}

export function getAiModels(): AiModelRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, slug, name, family, total_params_b as totalParamsB, active_params_b as activeParamsB, layers,
              hidden_size as hiddenSize, num_kv_heads as numKvHeads, num_attention_heads as numAttentionHeads,
              head_dim as headDim, native_context as nativeContext, source_url as sourceUrl
       FROM ai_models ORDER BY total_params_b ASC`,
    )
    .all() as AiModelRow[];
}

/** Lịch sử giá toàn thị trường: median theo ngày của tất cả variant (cho trang biến động). */
export function getMarketHistory(days: number | null): { date: string; variantsTracked: number; avgChangePct: number | null; points: number }[] {
  const cutoff = days ? vnDayKey(new Date(Date.now() - Math.max(1, Math.floor(days)) * 86_400_000).toISOString()) : null;
  const byDay = new Map<string, { variants: Set<number>; points: number }>();
  for (const r of getRetailHistory()) {
    const day = vnDayKey(r.observedAt);
    if (cutoff && day < cutoff) continue;
    const bucket = byDay.get(day) ?? { variants: new Set<number>(), points: 0 };
    bucket.variants.add(r.variantId);
    bucket.points++;
    byDay.set(day, bucket);
  }
  return [...byDay].map(([date, b]) => ({ date, variantsTracked: b.variants.size, avgChangePct: null, points: b.points }));
}

export interface SeriesCoverage {
  series: string;
  brand: string;
  variants: number;
  withPrice: number;
  withoutPrice: { slug: string; name: string; vramGb: number }[];
}

/** Báo cáo độ bao phủ theo series + danh sách phiên bản chưa có giá (để minh bạch phần thiếu dữ liệu). */
export function getCoverageBySeries(): SeriesCoverage[] {
  const variants = getVariantsWithPrices();
  const map = new Map<string, SeriesCoverage>();
  for (const v of variants) {
    const key = `${v.brand}|${v.series}`;
    if (!map.has(key)) map.set(key, { series: v.series, brand: v.brand, variants: 0, withPrice: 0, withoutPrice: [] });
    const s = map.get(key)!;
    s.variants++;
    if (v.newPrice) s.withPrice++;
    else s.withoutPrice.push({ slug: v.slug, name: v.name, vramGb: v.vramGb });
  }
  return [...map.values()].sort((a, b) => a.brand.localeCompare(b.brand) || b.variants - a.variants);
}

export function getLastCollectTime(): string | null {
  const db = getDb();
  const r = db.prepare("SELECT MAX(last_seen_at) as t FROM listings").get() as { t: string | null };
  return r?.t ?? null;
}

export function getDbReady(): boolean {
  try {
    getDb();
    return true;
  } catch {
    return false;
  }
}

export interface BenchmarkRow {
  modelSlug: string; quant: string | null; contextLength: number | null; backend: string | null;
  tokensPerSec: number; config: string | null; sourceUrl: string; measuredAt: string | null;
}

/** Benchmark tokens/s đã xác minh cho variant (chỉ dữ liệu có nguồn đo thật; hiện trống → UI hiển thị Chưa có benchmark xác minh) */
export function getBenchmarksForVariant(variantId: number): BenchmarkRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT model_slug as modelSlug, quant, context_length as contextLength, backend, tokens_per_sec as tokensPerSec,
              config, source_url as sourceUrl, measured_at as measuredAt
       FROM benchmarks WHERE variant_id = ? AND source_url IS NOT NULL AND source_url != '' ORDER BY tokens_per_sec DESC`,
    )
    .all(variantId) as BenchmarkRow[];
}
