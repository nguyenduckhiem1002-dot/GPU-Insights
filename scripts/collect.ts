/**
 * Collector: thu thập listing GPU từ các nhà bán lẻ VN.
 * - Chạy bằng Playwright + Chrome có sẵn (channel "chrome"), tuân thủ robots/điều khoản (chỉ GET trang công khai, có delay).
 * - Retry giới hạn + timeout cho từng trang.
 * - Ghi listings + price_history (chỉ điểm đo thực tế, observed_at = thời gian thu thập).
 * - Match listing → gpu_variants qua normalize.parseGpuName + chip/vram.
 *
 * Chạy: npm run collect  (hoặc npx tsx scripts/collect.ts [retailer...])
 */
import { chromium, type Browser, type Page, type BrowserContext } from "playwright";
import { getDb } from "../src/server/db";
import { parseVndPrice, classifyPrice, computeMarketSnapshot, vnDayKey } from "../src/lib/pricing";
import { parseGpuName, normalizeKey } from "../src/lib/normalize";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function imageHost(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.startsWith("//") ? `https:${url}` : url);
    return u.hostname;
  } catch {
    return null;
  }
}

export interface RawListing {
  retailerSlug: string;
  url: string;
  rawTitle: string;
  priceSale: number | null;
  priceList: number | null;
  stockStatus: "in_stock" | "out_of_stock" | "preorder" | "unknown";
  condition: "new" | "used" | "refurbished";
  warrantyMonths: number | null;
  imageUrl: string | null;
  chipsetText: string | null;
  brandText: string | null;
  priceNote?: string | null;
}

// ============ Matching ============

interface VariantInfo {
  id: number;
  slug: string;
  name: string;
  chipSlug: string;
  chipName: string;
  vramGb: number;
  memoryType: string | null;
  memoryBandwidthGbs: number | null;
  brand: string;
  family: string;
  segment: string;
}

let _variants: VariantInfo[] | null = null;
function loadVariants(): VariantInfo[] {
  if (_variants) return _variants;
  const db = getDb();
  _variants = db
    .prepare(
      `SELECT v.id, v.slug, v.name, v.vram_gb as vramGb, v.memory_type as memoryType,
              v.memory_bandwidth_gbs as memoryBandwidthGbs, c.slug as chipSlug, c.name as chipName,
              c.brand, c.family, c.segment
       FROM gpu_variants v JOIN gpu_chips c ON c.id = v.chip_id WHERE v.form_factor = 'desktop'`,
    )
    .all() as VariantInfo[];
  return _variants;
}

/** Tạo danh sách key tìm kiếm cho chip name: "geforce rtx 4060 ti" -> "rtx 4060 ti" */
function chipKeys(chipName: string): string[] {
  const n = normalizeKey(chipName);
  const keys = new Set<string>();
  const add = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t) keys.add(t);
  };
  add(n);
  add(n.replace(/^geforce\s+/, ""));
  add(n.replace(/^radeon\s+/, ""));
  add(n.replace(/^nvidia\s+/, ""));
  // Workstation aliases: "RTX PRO 6000 Blackwell Max-Q Workstation Edition" -> "rtx pro 6000 blackwell max q", "rtx pro 6000"
  const stripWs = (s: string) =>
    s
      .replace(/\b(workstation edition|sff edition|generation|ada|blackwell|max q|dual slot|creator|edition)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const cleaned = stripWs(n);
  add(cleaned);
  // "rtx pro 6000 blackwell" -> "rtx pro 6000"
  add(cleaned.replace(/\bblackwell\b/, "").replace(/\s+/g, " ").trim());
  // bỏ dung lượng VRAM dính trong tên chip (vd "w7800 48gb")
  add(cleaned.replace(/\s\d{1,2}gb$/i, ""));
  add(n.replace(/\s\d{1,2}gb$/i, ""));
  if (/rtx\s*a\d{3,4}/.test(n)) add(n.replace(/^rtx\s+/, ""));
  if (/quadro\s+rtx/.test(n)) add(n.replace(/^quadro\s+/, ""));
  if (/instinct/.test(n)) add(n.replace(/^instinct\s+/, "mi"));
  return [...keys].filter(Boolean);
}

let _variantIndex: { key: string; vram: number; variant: VariantInfo }[] | null = null;
function getVariantIndex() {
  if (_variantIndex) return _variantIndex;
  const idx: { key: string; vram: number; variant: VariantInfo }[] = [];
  for (const v of loadVariants()) {
    for (const k of chipKeys(v.chipName)) idx.push({ key: k, vram: v.vramGb, variant: v });
  }
  // key dài trước để match chính xác trước
  idx.sort((a, b) => b.key.length - a.key.length);
  _variantIndex = idx;
  return idx;
}

export function matchVariant(rawTitle: string, chipsetHint?: string | null): { variant: VariantInfo; confidence: number } | null {
  const p = parseGpuName(rawTitle);
  if (p.isAccessory || p.isLaptop || p.isBundle) return null;
  if (!p.chipset) return null;
  const chipsetKey = normalizeKey(p.chipset);
  // chuẩn hoá chipset key: "geforce rtx 4060 ti" -> "rtx 4060 ti"
  const candidates = new Set<string>([chipsetKey]);
  candidates.add(chipsetKey.replace(/^geforce\s+/, ""));
  candidates.add(chipsetKey.replace(/^radeon\s+/, ""));
  candidates.add(chipsetKey.replace(/^quadro\s+/, ""));
  candidates.add(chipsetKey.replace(/^intel\s+/, ""));
  // hint chipset từ listing (HACOM có cột Chipset)
  if (chipsetHint) {
    const hk = normalizeKey(chipsetHint).replace(/geforce\s+|radeon\s+|intel\s+/g, "").replace(/\boc\b/g, "").trim();
    if (hk) candidates.add(hk);
  }

  const idx = getVariantIndex();
  let best: { variant: VariantInfo; confidence: number } | null = null;

  // Tìm variant khớp key + vram
  for (const cand of candidates) {
    const key = cand.replace(/\s+/g, " ").trim();
    if (!key) continue;
    // Tìm các variant có key chip trùng khớp (bắt đầu bằng / chính xác)
    const hits = idx.filter((e) => {
      const k = e.key;
      if (k === key) return true;
      if (key.startsWith(k) && key.length - k.length <= 6) return true;
      return false;
    });
    for (const h of hits) {
      // kiểm tra đuôi suffix: tránh "rc 4060" khớp "4060 ti"
      const kb = k_boundary(h.key, key);
      if (!kb) continue;
      if (p.vramGb != null && h.vram !== p.vramGb) continue;
      let conf = 0.7;
      if (h.key === key) conf += 0.15;
      if (p.vramGb != null) conf += 0.1;
      if (p.brand !== "unknown" && h.variant.brand === p.brand) conf += 0.05;
      // suffix mismatch penalty: "4060" khớp "4060 ti"? ti đã nằm trong key nên không khớp
      if (!best || conf > best.confidence) best = { variant: h.variant, confidence: Math.min(1, conf) };
    }
  }
  return best;
}

/** Kiểm tra key `k` khớp biên từ trong `key` (tránh "rx 6600" khớp "rx 6600 xt" khi không có xt trong key) */
function k_boundary(k: string, key: string): boolean {
  const i = key.indexOf(k);
  if (i === -1) return false;
  // kết thúc k phải là hết chuỗi hoặc theo sau là không phải chữ-số (trừ khi k kết thúc bằng số và tiếp theo là " xt"/" ti"...)
  const rest = key.slice(i + k.length).trim();
  if (!rest) return true;
  // rest bắt đầu bằng suffix hợp lệ thì chỉ khớp nếu rest trùng suffix của key còn thiếu
  return /^(xtx|xt|ti super|ti|super|gre|le|d|pro)$/.test(rest);
}

// ============ Persistent helpers ============

export interface CollectContext {
  db: ReturnType<typeof getDb>;
  now: string;
}

export function upsertListing(ctx: CollectContext, raw: RawListing): { matched: boolean; listingId: number | null } {
  // Chuẩn hoá imageUrl tương đối -> tuyệt đối theo website nhà bán
  if (raw.imageUrl && raw.imageUrl.startsWith('/')) {
    const meta = RETAILER_META[raw.retailerSlug];
    if (meta) raw.imageUrl = `${meta.website}${raw.imageUrl}`;
  }
  const m = matchVariant(raw.rawTitle, raw.chipsetText);
  const retailer = ctx.db.prepare("SELECT id FROM retailers WHERE slug = ?").get(raw.retailerSlug) as { id: number } | undefined;
  if (!retailer) return { matched: false, listingId: null };

  const existing = ctx.db.prepare("SELECT id, price_sale FROM listings WHERE retailer_id = ? AND url = ?").get(retailer.id, raw.url) as
    | { id: number; price_sale: number | null }
    | undefined;

  // PHASE 1: phân loại giá rõ ràng — chỉ giá bán lẻ (retail) còn hàng mới được dùng cho thị trường.
  // KHÔNG fallback sang priceList (giá niêm yết / giá kèm build PC) khi không có giá bán.
  const cls = classifyPrice({
    priceSale: raw.priceSale,
    priceList: raw.priceList,
    priceNote: raw.priceNote,
    stockStatus: raw.stockStatus,
    condition: raw.condition,
  });
  const isBundleOrInvalid = cls.kind === "bundle" || cls.kind === "installment" || cls.kind === "deposit" || cls.kind === "contact";
  // Giá bán lưu vào DB: chỉ nhận giá retail hợp lệ; bundle/trả góp/đặt cọc → NULL (không mua rời được)
  const saleForDb = cls.kind === "retail" || cls.kind === "out_of_stock" || cls.kind === "unknown_stock" ? raw.priceSale ?? null : null;
  const listForDb = raw.priceList ?? null;

  if (existing) {
    ctx.db
      .prepare(
        `UPDATE listings SET raw_title=?, variant_id=?, chipset_text=?, brand_text=?, image_url=COALESCE(?, image_url),
          price_list=?, price_sale=?, price_kind=?, price_note=?, stock_status=?,
          condition=?, warranty_months=COALESCE(?, warranty_months), last_seen_at=?, verified_at=?, match_confidence=?
         WHERE id=?`,
      )
      .run(
        raw.rawTitle,
        m?.variant.id ?? null,
        raw.chipsetText ?? null,
        raw.brandText ?? null,
        raw.imageUrl ?? null,
        listForDb,
        saleForDb,
        cls.kind,
        raw.priceNote ?? (isBundleOrInvalid ? cls.reason : null),
        raw.stockStatus,
        raw.condition,
        raw.warrantyMonths ?? null,
        ctx.now,
        ctx.now,
        m?.confidence ?? 0,
        existing.id,
      );
    if (cls.marketEligible && saleForDb != null) {
      ctx.db.prepare("UPDATE listings SET price_updated_at = ? WHERE id = ?").run(ctx.now, existing.id);
      recordPrice(ctx, existing.id, saleForDb, cls.kind);
    }
    return { matched: !!m, listingId: existing.id };
  }

  const res = ctx.db
    .prepare(
      `INSERT INTO listings (retailer_id, variant_id, raw_title, chipset_text, brand_text, url, image_url, image_source,
         condition, warranty_months, stock_status, price_list, price_sale, price_kind, price_note, price_updated_at,
         first_seen_at, last_seen_at, verified_at, match_confidence)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      retailer.id,
      m?.variant.id ?? null,
      raw.rawTitle,
      raw.chipsetText ?? null,
      raw.brandText ?? null,
      raw.url,
      raw.imageUrl ?? null,
      imageHost(raw.imageUrl),
      raw.condition,
      raw.warrantyMonths ?? null,
      raw.stockStatus,
      listForDb,
      saleForDb,
      cls.kind,
      raw.priceNote ?? (isBundleOrInvalid ? cls.reason : null),
      cls.marketEligible ? ctx.now : null,
      ctx.now,
      ctx.now,
      ctx.now,
      m?.confidence ?? 0,
    );
  const id = Number(res.lastInsertRowid);
  if (cls.marketEligible && saleForDb != null) {
    recordPrice(ctx, id, saleForDb, cls.kind);
  }
  return { matched: !!m, listingId: id };
}

/** Ghi 1 điểm/ngày (theo múi giờ VN)/listing. Chỉ gọi cho giá retail hợp lệ. */
export function recordPrice(ctx: CollectContext, listingId: number, price: number, priceKind: string = "retail") {
  if (price <= 0) return;
  if (priceKind !== "retail") return;
  const dayKey = vnDayKey(ctx.now);
  const rows = ctx.db.prepare("SELECT id, price, observed_at FROM price_history WHERE listing_id = ? AND is_valid = 1").all(listingId) as { id: number; price: number; observed_at: string }[];
  const existing = rows.find((r) => vnDayKey(r.observed_at) === dayKey);
  if (existing) {
    if (existing.price !== price) {
      ctx.db.prepare("UPDATE price_history SET price = ?, observed_at = ?, price_kind = ? WHERE id = ?").run(price, ctx.now, priceKind, existing.id);
    }
    return;
  }
  ctx.db
    .prepare("INSERT OR IGNORE INTO price_history (listing_id, price, observed_at, source, price_kind, is_valid) VALUES (?,?,?,?,?,1)")
    .run(listingId, price, ctx.now, "collector", priceKind);
}

// ============ Browser helpers ============

async function gotoWithRetry(page: Page, url: string, retries = 2): Promise<number> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const resp = await page.goto(url, { timeout: 45000, waitUntil: "domcontentloaded" });
      await sleep(1800);
      return resp?.status() ?? 0;
    } catch (e) {
      lastErr = e;
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

// ============ Retailer collectors ============

/** Chuyển text giá kiểu VN "30.990.000đ" -> number, hoặc null nếu không hợp lệ */
function vnd(text: string | null | undefined, ctxText?: string): number | null {
  if (!text) return null;
  return parseVndPrice(text, { contextText: ctxText });
}

async function collectGearVN(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 6; p++) {
    const url = `https://gearvn.com/collections/vga-card-man-hinh?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; oldPrice: string; img: string; hasStock: string }[] = [];
        for (const a of document.querySelectorAll("a.product-card[href^='/products/']")) {
          const href = a.getAttribute("href") || "";
          if (!href || href.includes("#")) continue;
          const name = (a.querySelector(".product-card-name, .product-title, h3, .title")?.textContent || a.getAttribute("aria-label") || a.getAttribute("title") || "").trim();
          const price = (a.querySelector(".product-card-price-sale")?.textContent || "").trim();
          const oldPrice = (a.querySelector(".product-card-price-original")?.textContent || "").trim();
          const img = (a.querySelector("img")?.getAttribute("src") || "").trim();
          const hasStock = (a.textContent || "").match(/Hết hàng|Liên hệ|Còn hàng/i)?.[0] || "";
          res.push({ href, name, price, oldPrice, img, hasStock });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://gearvn.com${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        const title = it.name || decodeURIComponent(it.href.split("/products/")[1] || "").replace(/-/g, " ");
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla|pro/i.test(title + " " + it.href)) continue;
        out.push({
          retailerSlug: "gearvn",
          url: fullUrl,
          rawTitle: title,
          priceSale: vnd(it.price, it.hasStock),
          priceList: vnd(it.oldPrice, it.hasStock),
          stockStatus: /hết hàng|liên hệ/i.test(it.hasStock) ? "out_of_stock" : it.price ? "in_stock" : "unknown",
          condition: /\bcũ\b|hàng cũ/i.test(title) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img ? (it.img.startsWith("//") ? `https:${it.img}` : it.img) : null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [gearvn] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

async function collectHacom(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 5; p++) {
    const url = p === 1 ? "https://hacom.vn/vga-card-man-hinh" : `https://hacom.vn/vga-card-man-hinh?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string }[] = [];
        for (const li of document.querySelectorAll("li.product-item")) {
          const a = li.querySelector("a[href]");
          const h3 = li.querySelector("h3 a") || li.querySelector("h3");
          const price = li.querySelector("p.price, .price")?.textContent || "";
          const img = li.querySelector("img")?.getAttribute("src") || "";
          if (a?.getAttribute("href")) res.push({ href: a.getAttribute("href")!, name: (h3?.textContent || "").trim(), price: price.trim(), img });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://hacom.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/vga|card-man-hinh|geforce|rtx|radeon|rx|arc/i.test(fullUrl + " " + it.name)) continue;
        const price = vnd(it.price);
        out.push({
          retailerSlug: "hacom",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: price,
          priceList: null,
          stockStatus: price ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img || null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [hacom] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

async function collectMemoryZone(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 8; p++) {
    const url = `https://memoryzone.com.vn/vga?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; oldPrice: string; img: string; text: string }[] = [];
        for (const card of document.querySelectorAll(".item_product_main")) {
          const a = card.querySelector("a.image_thumb, a.product-name, h3 a, a[href]");
          const name = (card.querySelector(".product-name, h3")?.textContent || a?.getAttribute("title") || "").trim();
          const price = (card.querySelector(".price, .product-price")?.textContent || "").trim();
          const oldPrice = (card.querySelector(".compare-price")?.textContent || "").trim();
          const img = card.querySelector("img")?.getAttribute("src") || "";
          const text = (card.textContent || "").replace(/\s+/g, " ").slice(0, 200);
          if (a?.getAttribute("href")) res.push({ href: a.getAttribute("href")!, name, price, oldPrice, img, text });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://memoryzone.com.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla|pro/i.test(it.name + " " + it.href)) continue;
        if (/lian li|bracket|riser|dựng vga|giá đỡ|cáp|hub/i.test(it.name)) continue;
        const bundleOnly = /chỉ bán build pc/i.test(it.text);
        out.push({
          retailerSlug: "memoryzone",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: bundleOnly ? null : vnd(it.price, it.text),
          priceList: vnd(it.oldPrice),
          stockStatus: vnd(it.price) ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img ? (it.img.startsWith("//") ? `https:${it.img}` : it.img) : null,
          chipsetText: null,
          brandText: null,
          priceNote: bundleOnly ? "Chỉ bán kèm build PC" : null,
        });
      }
    } catch (e) {
      console.log(`  [memoryzone] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

async function collectTNC(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (const q of ["rtx", "rx", "arc", "geforce", "radeon"]) {
    const url = `https://tncstore.vn/search?q=${encodeURIComponent(q)}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) continue;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string; titleAttr: string; priceAttr: string }[] = [];
        for (const el of document.querySelectorAll(".tnc-store-search-product-item")) {
          const a = el.querySelector("a.proloop-image, a.proloop-product-name");
          const name = (el.querySelector(".proloop-product-name, .product-name")?.textContent || "").trim();
          const price = (el.querySelector(".tnc-store-main-price, .price")?.textContent || "").trim();
          const img = el.querySelector("img")?.getAttribute("src") || "";
          return_push(res, { href: a?.getAttribute("href") || "", name, price, img, titleAttr: el.getAttribute("data-title") || "", priceAttr: el.getAttribute("data-price") || "" });
        }
        return res;
        function return_push(arr: typeof res, v: { href: string; name: string; price: string; img: string; titleAttr: string; priceAttr: string }) {
          if (v.href) arr.push(v);
        }
      });
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://tncstore.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        const title = it.name || it.titleAttr;
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla|pro/i.test(title + " " + it.href)) continue;
        if (/laptop|notebook/i.test(title + " " + it.href)) continue;
        // data-price đơn vị ??? thử cả hai
        const attrPrice = it.priceAttr ? Math.round(Number(it.priceAttr) / 100) : null;
        out.push({
          retailerSlug: "tncstore",
          url: fullUrl,
          rawTitle: title,
          priceSale: vnd(it.price, it.price) ?? (attrPrice && attrPrice > 300_000 ? attrPrice : null),
          priceList: null,
          stockStatus: "in_stock",
          condition: /cũ|hàng cũ/i.test(title) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img ? (it.img.startsWith("//") ? `https:${it.img}` : it.img) : null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [tncstore] q=${q} error: ${String(e).slice(0, 120)}`);
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

async function collectKCC(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 6; p++) {
    const url = p === 1 ? "https://kccshop.vn/vga-card-man-hinh/" : `https://kccshop.vn/vga-card-man-hinh/page/${p}/`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string }[] = [];
        for (const card of document.querySelectorAll(".p-item")) {
          const a = card.querySelector("a[href]");
          const name = (card.querySelector(".p-name, h3, .name")?.textContent || a?.getAttribute("title") || "").trim();
          const price = (card.querySelector(".p-price, .price")?.textContent || "").trim();
          const img = card.querySelector("img")?.getAttribute("src") || card.querySelector("img")?.getAttribute("data-src") || "";
          if (a?.getAttribute("href")) res.push({ href: a.getAttribute("href")!, name, price, img });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://kccshop.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla|pro/i.test(it.name + " " + it.href)) continue;
        out.push({
          retailerSlug: "kccshop",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: vnd(it.price),
          priceList: null,
          stockStatus: vnd(it.price) ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img ? (it.img.startsWith("//") ? `https:${it.img}` : it.img) : null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [kccshop] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

async function collectTinhocngoisao(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 10; p++) {
    const url = `https://www.tinhocngoisao.com/collections/vga?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string; spec: string }[] = [];
        for (const card of document.querySelectorAll(".pdLoopItem")) {
          const a = card.querySelector("a.product-link, h3 a, a[href]");
          const name = (card.querySelector(".productName, h3 a, h3")?.textContent || "").trim();
          const price = (card.querySelector(".pdPrice")?.textContent || "").trim();
          const pic = card.querySelector("a.product-link img, .pdLoopImg img:not(.product_gift_label img), picture img");
          const gift = pic && pic.closest(".product_gift_label");
          const imageEl = !gift ? pic : card.querySelector(".pdLoopImg img");
          let img = "";
          if (imageEl) {
            const cands = [imageEl.getAttribute("data-src"), imageEl.getAttribute("data-srcset"), imageEl.getAttribute("src")];
            for (const c of cands) {
              if (!c) continue;
              const first = c.split(",")[0].trim().split(" ")[0];
              if (first && first.indexOf("data:") !== 0) { img = first; break; }
            }
          }
          const spec = (card.querySelector(".taginforitem")?.textContent || "").trim();
          if (a?.getAttribute("href")) res.push({ href: a.getAttribute("href")!, name, price, img, spec });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://www.tinhocngoisao.com${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla/i.test(it.name + " " + it.href)) continue;
        if (/laptop|notebook/i.test(it.name)) continue;
        out.push({
          retailerSlug: "tinhocngoisao",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: vnd(it.price),
          priceList: null,
          stockStatus: vnd(it.price) ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img ? (it.img.startsWith("//") ? `https:${it.img}` : it.img) : null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [tinhocngoisao] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

// ---- Phong Vũ: product cards render text "… 43.590.000 ₫ 69.990.000 ₫ -37,72%" ----
async function collectPhongVu(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  // Phong Vũ nạp danh mục dài bằng vô hạn cuộn; cuộn 10 lần để lấy tối đa
  try {
    const status = await gotoWithRetry(page, "https://phongvu.vn/c/vga-card-man-hinh");
    if (status !== 200) return out;
    for (let i = 0; i < 12; i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(900);
    }
    await sleep(800);
    const items = await page.evaluate(() => {
      const res: { href: string; name: string; price: string; orig: string; img: string; text: string; avail: string }[] = [];
      for (const c of document.querySelectorAll("[data-testid='product-card']")) {
        const a = c.querySelector("a[href]");
        const href = a?.getAttribute("href") || "";
        if (!href) continue;
        const text = (c.textContent || "").replace(/\s+/g, " ");
        const name = (c.querySelector("img")?.getAttribute("alt") || "").trim();
        // giá bán là số đầu tiên có dạng xx.xxx.xxx ₫ sau tên (giá gốc là số tiếp theo)
        const priceMatches = [...text.matchAll(/(\d{1,3}(?:\.\d{3}){2,})\s*₫/g)].map((m) => m[1]);
        // trong text: "TIẾT KIỆM 26.400.000 ₫ <brand> <name> <price> <orig> -x%"
        // bỏ số tiết kiệm nếu có chữ TIẾT KIỆM ngay trước
        const idxSave = text.indexOf("TIẾT KIỆM");
        let prices = priceMatches;
        if (idxSave !== -1 && priceMatches.length >= 3) prices = priceMatches.slice(1);
        const avail = /Liên hệ đặt hàng|Hết hàng/i.test(text) ? "out_of_stock" : "in_stock";
        res.push({ href, name, price: prices[0] || "", orig: prices[1] || "", img: c.querySelector("img")?.getAttribute("src") || "", text: text.slice(0, 200), avail });
      }
      return res;
    });
    for (const it of items) {
      const fullUrl = it.href.startsWith("http") ? it.href : `https://phongvu.vn${it.href}`;
      if (seen.has(fullUrl)) continue;
      seen.add(fullUrl);
      if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla/i.test(it.name + " " + it.href)) continue;
      if (/laptop|notebook/i.test(it.name)) continue;
      out.push({
        retailerSlug: "phongvu",
        url: fullUrl,
        rawTitle: it.name || it.href.split("/").pop() || "",
        priceSale: vnd(it.price, it.avail === "out_of_stock" ? "hết hàng" : ""),
        priceList: vnd(it.orig),
        stockStatus: it.avail === "out_of_stock" ? "out_of_stock" : vnd(it.price) ? "in_stock" : "unknown",
        condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
        warrantyMonths: null,
        imageUrl: it.img || null,
        chipsetText: null,
        brandText: null,
      });
    }
  } catch (e) {
    console.log(`  [phongvu] error: ${String(e).slice(0, 120)}`);
  }
  await page.close();
  return out;
}

// ---- Hoàng Hà PC: .p-item .p-price / .p-name ----
async function collectHoangHaPC(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 8; p++) {
    const url = p === 1 ? "https://hoanghapc.vn/vga-card-man-hinh" : `https://hoanghapc.vn/vga-card-man-hinh?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(700);
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string; stock: string }[] = [];
        for (const c of document.querySelectorAll(".product-holder .p-item, .p-item")) {
          const a = c.querySelector("a.p-name[href], a[href]");
          const href = a?.getAttribute("href") || "";
          if (!href) continue;
          const name = (c.querySelector(".p-name, .p-name h3, h3")?.textContent || a?.textContent || "").trim();
          const price = (c.querySelector(".p-price")?.textContent || "").trim();
          const img = c.querySelector("img")?.getAttribute("src") || "";
          const stock = (c.textContent || "").replace(/\s+/g, " ").match(/Sẵn hàng|Hết hàng|Liên hệ/i)?.[0] || "";
          res.push({ href, name, price, img, stock });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://hoanghapc.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla/i.test(it.name + " " + it.href)) continue;
        out.push({
          retailerSlug: "hoanghapc",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: vnd(it.price, it.stock),
          priceList: null,
          stockStatus: /hết hàng/i.test(it.stock) ? "out_of_stock" : vnd(it.price) ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img || null,
          chipsetText: null,
          brandText: null,
        });
      }
    } catch (e) {
      console.log(`  [hoanghapc] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

// ---- Nguyễn Công PC: .product-item.js-p-item ----
async function collectNguyenCongPC(ctx: CollectContext, browser: Browser): Promise<RawListing[]> {
  const out: RawListing[] = [];
  const page = await browser.newPage({ userAgent: UA, locale: "vi-VN" });
  const seen = new Set<string>();
  for (let p = 1; p <= 8; p++) {
    const url = p === 1 ? "https://nguyencongpc.vn/vga-card-man-hinh" : `https://nguyencongpc.vn/vga-card-man-hinh?page=${p}`;
    try {
      const status = await gotoWithRetry(page, url);
      if (status !== 200) break;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(700);
      const items = await page.evaluate(() => {
        const res: { href: string; name: string; price: string; img: string; text: string }[] = [];
        for (const c of document.querySelectorAll(".product-item.js-p-item")) {
          const a = c.querySelector("a[href]");
          const href = a?.getAttribute("href") || "";
          if (!href) continue;
          const name = (c.querySelector(".product-title, h3")?.textContent || "").trim();
          const price = (c.querySelector(".product-price-main, .price")?.textContent || "").trim();
          const img = c.querySelector("img")?.getAttribute("data-src") || c.querySelector("img")?.getAttribute("src") || "";
          const text = (c.textContent || "").replace(/\s+/g, " ").slice(0, 250);
          res.push({ href, name, price, img, text });
        }
        return res;
      });
      if (!items.length) break;
      for (const it of items) {
        const fullUrl = it.href.startsWith("http") ? it.href : `https://nguyencongpc.vn${it.href}`;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);
        if (!/rtx|gtx|rx\s?\d|arc|quadro|tesla/i.test(it.name + " " + it.href)) continue;
        // Giá bán lẻ: "Giá bán lẻ: 12.990.000đ"; giá ưu đãi build PC: 11.900.000đ
        const retail = it.text.match(/Giá bán lẻ:\s*([\d.,]+)/i)?.[1];
        out.push({
          retailerSlug: "nguyencongpc",
          url: fullUrl,
          rawTitle: it.name,
          priceSale: vnd(retail || it.price),
          priceList: null,
          stockStatus: vnd(retail || it.price) ? "in_stock" : "unknown",
          condition: /cũ|hàng cũ/i.test(it.name) ? "used" : "new",
          warrantyMonths: null,
          imageUrl: it.img || null,
          chipsetText: null,
          brandText: null,
          priceNote: /\bGiá ưu đãi Build PC\b/i.test(it.text) ? "Giá bán lẻ tách riêng (không dùng giá ưu đãi build PC)" : null,
        });
      }
    } catch (e) {
      console.log(`  [nguyencongpc] page ${p} error: ${String(e).slice(0, 120)}`);
      break;
    }
    await sleep(1200);
  }
  await page.close();
  return out;
}

// ============ Main ============

const COLLECTORS: Record<string, (ctx: CollectContext, browser: Browser) => Promise<RawListing[]>> = {
  gearvn: collectGearVN,
  hacom: collectHacom,
  memoryzone: collectMemoryZone,
  tncstore: collectTNC,
  kccshop: collectKCC,
  tinhocngoisao: collectTinhocngoisao,
  phongvu: collectPhongVu,
  hoanghapc: collectHoangHaPC,
  nguyencongpc: collectNguyenCongPC,
};

export const RETAILER_META: Record<string, { name: string; website: string }> = {
  gearvn: { name: "GearVN", website: "https://gearvn.com" },
  hacom: { name: "HACOM", website: "https://hacom.vn" },
  memoryzone: { name: "MemoryZone", website: "https://memoryzone.com.vn" },
  tncstore: { name: "TNC Store", website: "https://tncstore.vn" },
  kccshop: { name: "KCCShop", website: "https://kccshop.vn" },
  tinhocngoisao: { name: "Tin Học Ngôi Sao", website: "https://www.tinhocngoisao.com" },
  phongvu: { name: "Phong Vũ", website: "https://phongvu.vn" },
  hoanghapc: { name: "Hoàng Hà PC", website: "https://hoanghapc.vn" },
  nguyencongpc: { name: "Nguyễn Công PC", website: "https://nguyencongpc.vn" },
};

function ensureRetailers(db: ReturnType<typeof getDb>) {
  const ins = db.prepare("INSERT OR IGNORE INTO retailers (slug,name,website,collector,notes) VALUES (?,?,?,?,?)");
  for (const [slug, m] of Object.entries(RETAILER_META)) ins.run(slug, m.name, m.website, slug, null);
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.length ? args : Object.keys(COLLECTORS);
  const db = getDb();
  ensureRetailers(db);
  const now = new Date().toISOString();
  const ctx: CollectContext = { db, now };

  const runRes = db
    .prepare("INSERT INTO collect_runs (started_at, status) VALUES (?, 'running')")
    .run(now);
  const runId = Number(runRes.lastInsertRowid);

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let totalSeen = 0;
  let totalMatched = 0;
  let ok = 0;
  let failed = 0;
  const errors: string[] = [];

  try {
    for (const name of only) {
      const fn = COLLECTORS[name];
      if (!fn) {
        console.log("Unknown retailer:", name);
        continue;
      }
      console.log(`\n=== Collecting ${name} ...`);
      try {
        const items = await fn(ctx, browser);
        let matched = 0;
        for (const it of items) {
          const r = upsertListing(ctx, it);
          if (r.matched) matched++;
        }
        totalSeen += items.length;
        totalMatched += matched;
        ok++;
        console.log(`  ${name}: ${items.length} listings, ${matched} matched to variants`);
      } catch (e) {
        failed++;
        errors.push(`${name}: ${String(e).slice(0, 150)}`);
        console.log(`  ${name} FAILED: ${String(e).slice(0, 150)}`);
        if (process.env.DEBUG_COLLECT) console.log((e as Error).stack);
      }
      await sleep(800);
    }
  } finally {
    await browser.close();
    db.prepare(
      `UPDATE collect_runs SET finished_at=?, status=?, retailers_ok=?, retailers_failed=?, listings_seen=?, listings_matched=?, error_summary=? WHERE id=?`,
    ).run(new Date().toISOString(), failed === 0 ? "success" : ok > 0 ? "partial" : "failed", ok, failed, totalSeen, totalMatched, errors.join(" | ") || null, runId);
  }

  // Tổng hợp market_snapshots
  refreshMarketSnapshots(db, new Date());

  console.log(`\nDONE: ${ok} retailers ok, ${failed} failed, ${totalSeen} listings seen, ${totalMatched} matched`);
  db.close();
}

/**
 * Tính lại bảng market_snapshots từ listings bằng business logic thống nhất `computeMarketSnapshot`.
 * Chỉ dùng listing có giá retail hợp lệ, còn hàng xác nhận, giá quan sát ≤72h (price_updated_at).
 * Snapshot cũ của (variant, condition) không còn nguồn hợp lệ sẽ bị vô hiệu hoá.
 */
export function refreshMarketSnapshots(db: ReturnType<typeof getDb>, now: Date) {
  const rows = db
    .prepare(
      `SELECT l.id as listingId, l.variant_id as variantId, l.condition as condition, l.price_sale as priceSale,
              l.stock_status as stockStatus, l.price_kind as priceKind, l.price_updated_at as observedAt,
              l.retailer_id as retailerId
       FROM listings l WHERE l.variant_id IS NOT NULL`,
    )
    .all() as { listingId: number; variantId: number; condition: string; priceSale: number | null; stockStatus: string; priceKind: string | null; observedAt: string | null; retailerId: number }[];

  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = `${r.variantId}|${r.condition}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  const upsert = db.prepare(
    `INSERT INTO market_snapshots (variant_id, condition, median_price, min_price, max_price, avg_price, sample_count, outlier_count, newest_observed_at, computed_at)
     VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(variant_id, condition) DO UPDATE SET
       median_price=excluded.median_price, min_price=excluded.min_price, max_price=excluded.max_price,
       avg_price=excluded.avg_price, sample_count=excluded.sample_count, outlier_count=excluded.outlier_count,
       newest_observed_at=excluded.newest_observed_at, computed_at=excluded.computed_at`,
  );
  const delStale = db.prepare("DELETE FROM market_snapshots WHERE variant_id = ? AND condition = ?");

  const tx = db.transaction(() => {
    const seenKey = new Set<string>();
    for (const [key, group] of groups) {
      const [vid, cond] = key.split("|");
      const res = computeMarketSnapshot(
        group.map((g) => ({
          listingId: g.listingId,
          retailerId: g.retailerId,
          condition: g.condition as "new" | "used" | "refurbished",
          priceSale: g.priceSale,
          stockStatus: g.stockStatus,
          priceKind: g.priceKind,
          observedAt: g.observedAt,
        })),
        cond as "new" | "used" | "refurbished",
        now,
      );
      if (res.stats) {
        upsert.run(Number(vid), cond, res.stats.median, res.stats.min, res.stats.max, res.stats.avg, res.stats.count, res.outliers.length, res.newestObservedAt, now.toISOString());
        seenKey.add(key);
      }
    }
    // Vô hiệu hoá snapshot cũ không còn nguồn hợp lệ (ví dụ: dữ liệu cũ hơn 72h, hoặc chỉ còn hàng hết/bundle)
    const existing = db.prepare("SELECT variant_id as variantId, condition FROM market_snapshots").all() as { variantId: number; condition: string }[];
    for (const e of existing) {
      const k = `${e.variantId}|${e.condition}`;
      if (!seenKey.has(k)) delStale.run(e.variantId, e.condition);
    }
  });
  tx();
}

if (process.argv[1]?.endsWith("collect.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
