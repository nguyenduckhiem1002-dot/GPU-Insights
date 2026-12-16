import { getDb } from "./db";
import { computeAiCapability, type AiCapability } from "../lib/ai";
import { forecastGpu, type ForecastResult, type ForecastGpu } from "../lib/forecast";
import { priceConfidence, freshness, vnDayKey, detectOutliers, median, priceStats } from "../lib/pricing";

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

const PRICE_FRESH_MS = 24 * 3600 * 1000;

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

function getMarketPrices(): Map<string, MarketPrice> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ms.variant_id as variantId, ms.condition, ms.median_price as medianPrice, ms.min_price as minPrice,
              ms.max_price as maxPrice, ms.avg_price as avgPrice, ms.sample_count as sampleCount, ms.computed_at as computedAt,
              ms.newest_observed_at as newestObservedAt
       FROM market_snapshots ms WHERE ms.median_price IS NOT NULL`,
    )
    .all() as (Omit<MarketPrice, "confidence" | "freshness"> & { variantId: number; newestObservedAt: string | null })[];
  const map = new Map<string, MarketPrice>();
  const now = new Date();
  for (const r of rows) {
    // Dùng thời điểm quan sát giá hợp lệ gần nhất (price_updated_at), không phải last_seen_at của lần crawl.
    const newest = r.newestObservedAt ?? r.computedAt;
    const fr = freshness(newest, now);
    // >72h: vô hiệu hoá khỏi giá thị trường hiện tại (collector có thể không chạy nhiều ngày)
    if (fr === "stale") continue;
    map.set(`${r.variantId}|${r.condition}`, {
      condition: r.condition,
      medianPrice: r.medianPrice,
      minPrice: r.minPrice,
      maxPrice: r.maxPrice,
      avgPrice: r.avgPrice,
      sampleCount: r.sampleCount,
      computedAt: r.computedAt,
      confidence: priceConfidence(r.sampleCount, newest, now),
      freshness: fr,
    });
  }
  return map;
}

/** A variant's price for a condition, chasing the chip-level fallback (same chipset, another variant) is NOT done — only exact variant. */
export function getVariantsWithPrices(): VariantWithPrice[] {
  const db = getDb();
  const variants = getAllVariants();
  const prices = getMarketPrices();
  const offerRows = db
    .prepare(
      `SELECT l.variant_id as variantId, r.name as retailerName, r.slug as retailerSlug, l.price_sale as price, l.url, l.condition,
              l.stock_status as stock, l.price_kind as priceKind, l.price_updated_at as priceUpdatedAt, l.image_url as imageUrl
       FROM listings l JOIN retailers r ON r.id = l.retailer_id
       WHERE l.variant_id IS NOT NULL AND l.price_sale IS NOT NULL AND l.price_sale > 0 AND l.stock_status = 'in_stock'
         AND l.condition = 'new' AND (l.price_kind IS NULL OR l.price_kind = 'retail')
       ORDER BY l.price_sale ASC, l.id ASC`,
    )
    .all() as { variantId: number; retailerName: string; retailerSlug: string; price: number; url: string; condition: string; stock: string; priceKind: string | null; priceUpdatedAt: string | null; imageUrl: string | null }[];
  const bestByVariant = new Map<number, { retailerName: string; retailerSlug: string; price: number; url: string; condition: string }>();
  const nowMs = Date.now();
  for (const o of offerRows) {
    if (bestByVariant.has(o.variantId)) continue;
    // link mua tốt nhất chỉ dùng giá còn hạn (≤72h) — không dùng giá quá hạn
    if (o.priceUpdatedAt && nowMs - new Date(o.priceUpdatedAt).getTime() > 72 * 3_600_000) continue;
    bestByVariant.set(o.variantId, { retailerName: o.retailerName, retailerSlug: o.retailerSlug, price: o.price, url: o.url, condition: o.condition });
  }
  const listingCounts = db
    .prepare(
      `SELECT variant_id as variantId, COUNT(*) as n FROM listings
       WHERE variant_id IS NOT NULL AND price_sale IS NOT NULL AND price_sale > 0 AND condition='new' AND stock_status='in_stock'
         AND (price_kind IS NULL OR price_kind = 'retail') GROUP BY variant_id`,
    )
    .all() as { variantId: number; n: number }[];
  const countMap = new Map(listingCounts.map((x) => [x.variantId, x.n]));
  const imageRows = db
    .prepare(
      `SELECT variant_id as variantId, image_url as imageUrl, image_source as imageSource
       FROM listings WHERE variant_id IS NOT NULL AND image_url IS NOT NULL AND image_url != ''
         AND image_url NOT LIKE 'data:%'
         AND lower(image_url) NOT LIKE '%appbuyxgety%' AND lower(image_url) NOT LIKE '%icon%'
         AND lower(image_url) NOT LIKE '%logo%' AND lower(image_url) NOT LIKE '%banner%'
         AND lower(image_url) NOT LIKE '%placeholder%' AND lower(image_url) NOT LIKE '%gift%'
       ORDER BY CASE WHEN stock_status != 'out_of_stock' AND price_sale IS NOT NULL THEN 0 ELSE 1 END, price_sale ASC`,
    )
    .all() as { variantId: number; imageUrl: string; imageSource: string | null }[];
  const imageMap = new Map<number, { url: string; source: string | null }>();
  for (const r of imageRows) if (!imageMap.has(r.variantId)) imageMap.set(r.variantId, { url: r.imageUrl, source: r.imageSource });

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
}

export function getListingsForVariant(variantId: number): ListingDetail[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT l.id, r.name as retailerName, r.slug as retailerSlug, r.website as retailerWebsite, l.raw_title as rawTitle,
              l.url, l.image_url as imageUrl, l.price_sale as priceSale, l.price_list as priceList, l.condition,
              l.stock_status as stockStatus, l.warranty_months as warrantyMonths, l.last_seen_at as lastSeenAt,
              l.verified_at as verifiedAt, l.price_note as priceNote, l.price_kind as priceKind, l.price_updated_at as priceUpdatedAt
       FROM listings l JOIN retailers r ON r.id = l.retailer_id
       WHERE l.variant_id = ? AND (l.price_sale IS NOT NULL OR l.price_list IS NOT NULL OR l.price_kind IS NOT NULL)
       ORDER BY CASE WHEN l.price_kind IS NULL OR l.price_kind = 'retail' THEN 0 ELSE 1 END, COALESCE(l.price_sale, 999999999999) ASC, l.id ASC`,
    )
    .all(variantId) as ListingDetail[];
}

export interface HistoryPoint {
  date: string;
  price: number;
  retailerName: string;
  retailerSlug: string;
  condition: string;
  url: string;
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
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ph.price as price, ph.observed_at as observedAt, r.id as retailerId
       FROM price_history ph JOIN listings l ON l.id = ph.listing_id JOIN retailers r ON r.id = l.retailer_id
       WHERE l.variant_id = ? AND l.condition = 'new' AND COALESCE(ph.is_valid, 1) = 1 AND COALESCE(ph.price_kind, 'retail') = 'retail'
       ORDER BY ph.observed_at ASC, ph.id ASC`,
    )
    .all(variantId) as { price: number; observedAt: string; retailerId: number }[];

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
  const db = getDb();
  return db
    .prepare(
      `SELECT r.id, r.slug, r.name, r.website,
              COUNT(l.id) as listings,
              SUM(CASE WHEN l.variant_id IS NOT NULL THEN 1 ELSE 0 END) as matched,
              SUM(CASE WHEN l.price_sale IS NOT NULL AND l.stock_status != 'out_of_stock' THEN 1 ELSE 0 END) as withPrice,
              MAX(l.last_seen_at) as lastSeen
       FROM retailers r LEFT JOIN listings l ON l.retailer_id = r.id
       GROUP BY r.id ORDER BY r.name`,
    )
    .all() as RetailerInfo[];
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
  const variantsWithPrice = one("SELECT COUNT(DISTINCT variant_id) c FROM market_snapshots WHERE median_price IS NOT NULL");
  const variantsWithListings = one("SELECT COUNT(DISTINCT variant_id) c FROM listings WHERE variant_id IS NOT NULL");
  const listings = one("SELECT COUNT(*) c FROM listings");
  const listingsMatched = one("SELECT COUNT(*) c FROM listings WHERE variant_id IS NOT NULL");
  const listingsWithPrice = one("SELECT COUNT(*) c FROM listings WHERE price_sale IS NOT NULL AND price_sale > 0 AND stock_status != 'out_of_stock'");
  const listingsWithImage = one("SELECT COUNT(*) c FROM listings WHERE image_url IS NOT NULL AND image_url != ''");
  const retailers = one("SELECT COUNT(*) c FROM retailers");
  const retailersActive = one("SELECT COUNT(DISTINCT l.retailer_id) c FROM listings l WHERE l.last_seen_at IS NOT NULL");
  const historyPoints = one("SELECT COUNT(*) c FROM price_history");
  const with3Sources = one("SELECT COUNT(*) c FROM market_snapshots WHERE sample_count >= 3 AND median_price IS NOT NULL");

  const byBrand = db
    .prepare(
      `SELECT c.brand, COUNT(DISTINCT v.id) as variants,
              COUNT(DISTINCT CASE WHEN ms.median_price IS NOT NULL THEN v.id END) as withPrice
       FROM gpu_chips c JOIN gpu_variants v ON v.chip_id = c.id LEFT JOIN market_snapshots ms ON ms.variant_id = v.id AND ms.condition='new'
       WHERE v.form_factor='desktop' GROUP BY c.brand ORDER BY c.brand`,
    )
    .all() as { brand: string; variants: number; withPrice: number }[];
  const bySegment = db
    .prepare(
      `SELECT c.segment, COUNT(DISTINCT v.id) as variants FROM gpu_chips c JOIN gpu_variants v ON v.chip_id = c.id WHERE v.form_factor='desktop' GROUP BY c.segment ORDER BY variants DESC`,
    )
    .all() as { segment: string; variants: number }[];
  const run = db.prepare("SELECT started_at as startedAt, finished_at as finishedAt, status, listings_seen as listingsSeen, listings_matched as listingsMatched FROM collect_runs ORDER BY id DESC LIMIT 1").get() as Stats["lastCollect"];
  // total market value = tổng median của các variant mới có giá (chỉ để tham khảo, không phải metric chính)
  const tv = db.prepare("SELECT SUM(median_price) as s FROM market_snapshots WHERE condition='new' AND median_price IS NOT NULL").get() as { s: number | null };

  return {
    chips, variants, variantsWithPrice, variantsWithListings,
    listings, listingsMatched, listingsWithPrice, listingsWithImage,
    retailers, retailersActive, historyPoints, with3Sources,
    byBrand, bySegment, lastCollect: run ?? null, totalMarketValue: tv.s,
  };
}

/** Giá tổng hợp theo chipset: gom tất cả variant của cùng chip (nếu có nhiều bản VRAM). */
export function getChipsetAggregate(chipId: number): { variantId: number; variantName: string; vramGb: number; median: number | null; sampleCount: number }[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT v.id as variantId, v.name as variantName, v.vram_gb as vramGb, ms.median_price as median, ms.sample_count as sampleCount
       FROM gpu_variants v LEFT JOIN market_snapshots ms ON ms.variant_id = v.id AND ms.condition='new'
       WHERE v.chip_id = ? AND v.form_factor='desktop' ORDER BY v.vram_gb DESC`,
    )
    .all(chipId) as { variantId: number; variantName: string; vramGb: number; median: number | null; sampleCount: number }[];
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
  const db = getDb();
  const where = days ? `AND substr(observed_at,1,10) >= date('now', '-${Math.max(1, Math.floor(days))} days')` : "";
  const rows = db
    .prepare(
      `SELECT substr(observed_at,1,10) as date, COUNT(DISTINCT listing_id) as points
       FROM price_history WHERE 1=1 ${where} GROUP BY date ORDER BY date`,
    )
    .all() as { date: string; points: number }[];
  return rows.map((r) => ({ date: r.date, variantsTracked: r.points, avgChangePct: null, points: r.points }));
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
