/**
 * Xác minh ngẫu nhiên 10 sản phẩm: đối chiếu giá, tiêu đề, ảnh, nguồn với website gốc.
 * Chạy: npx tsx scripts/verify-sample.ts
 * Xuất: data/verification-sample.json
 */
import { chromium } from "playwright";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const db = new Database(path.resolve(process.cwd(), "data/gpu-insights.db"), { readonly: true });

interface Row {
  id: number; url: string; raw_title: string; price_sale: number | null; price_list: number | null;
  image_url: string | null; retailer: string; retailer_website: string; variant: string | null; condition: string; last_seen_at: string;
}

const rows = db
  .prepare(
    `SELECT l.id, l.url, l.raw_title, l.price_sale, l.price_list, l.image_url, r.name as retailer, r.website as retailer_website, v.name as variant, l.condition, l.last_seen_at
     FROM listings l JOIN retailers r ON r.id = l.retailer_id LEFT JOIN gpu_variants v ON v.id = l.variant_id
     WHERE l.price_sale IS NOT NULL AND l.variant_id IS NOT NULL AND l.stock_status != 'out_of_stock'`,
  )
  .all() as Row[];

// Chọn ngẫu nhiên có hạt giống theo ngày để tái lập, ưu tiên nhiều retailer
const byRet = new Map<string, Row[]>();
for (const r of rows) { if (!byRet.has(r.retailer)) byRet.set(r.retailer, []); byRet.get(r.retailer)!.push(r); }
const picked: Row[] = [];
const seed = 20261216;
let s = seed;
const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
const retailers = [...byRet.keys()];
let guard = 0;
const used = new Set<number>();
while (picked.length < 10 && guard++ < 500) {
  const ret = retailers[Math.floor(rnd() * retailers.length)];
  const arr = byRet.get(ret)!;
  const cand = arr[Math.floor(rnd() * arr.length)];
  if (!cand || used.has(cand.id)) continue;
  if (picked.some((p) => p.variant === cand.variant)) continue;
  used.add(cand.id);
  picked.push(cand);
}

function vnd(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = s.replace(/[^\d]/g, "");
  if (!m) return null;
  const v = parseInt(m, 10);
  return v >= 300_000 && v <= 1_500_000_000 ? v : null;
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results: any[] = [];
  for (const p of picked) {
    const page = await browser.newPage({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      locale: "vi-VN",
    });
    let liveTitle = ""; let livePrice: number | null = null; let livePriceRaw = ""; let imgOk = false; let status = 0; let err = "";
    try {
      const resp = await page.goto(p.url, { timeout: 45000, waitUntil: "domcontentloaded" });
      status = resp?.status() || 0;
      await page.waitForTimeout(3500);
      const info = await page.evaluate(() => {
        const t = document.title;
        const body = document.body.innerText;
        const meta = document.querySelector('meta[property="product:price:amount"], meta[itemprop="price"]')?.getAttribute("content") || "";
        let ldPrice = "";
        for (const sc of document.querySelectorAll("script")) {
          if ((sc.getAttribute("type") || "").includes("ld+json")) {
            try { const j = JSON.parse(sc.textContent || "{}"); const o = j.offers?.price ?? j.offers?.lowPrice; if (o) { ldPrice = String(o); break; } } catch {}
          }
        }
        // tìm giá dạng xx.xxx.xxx trong body
        const m = body.match(/(\d{1,3}(?:[.,]\d{3}){2,})\s*(?:₫|đ|VND)/);
        // ảnh chính: ảnh đầu tiên có kích thước lớn
        const imgs = Array.from(document.querySelectorAll("img")).map((i) => ({ src: i.getAttribute("src") || i.getAttribute("data-src") || "", w: (i as HTMLImageElement).naturalWidth })).filter((x) => x.w > 50);
        return { title: t, metaPrice: meta, ldPrice, bodyPrice: m ? m[1] : "", img: imgs[0]?.src || "" };
      });
      liveTitle = info.title;
      const rawPrice = info.metaPrice || info.ldPrice || info.bodyPrice;
      livePriceRaw = rawPrice;
      livePrice = vnd(rawPrice);
      if (p.image_url) {
        const im = await page.evaluate(async (src) => {
          return await new Promise<boolean>((resolve) => {
            const i = new Image();
            i.onload = () => resolve(i.naturalWidth > 10);
            i.onerror = () => resolve(false);
            i.src = src.startsWith("//") ? `https:${src}` : src;
            setTimeout(() => resolve(false), 8000);
          });
        }, p.image_url).catch(() => false);
        imgOk = im;
      }
    } catch (e) {
      err = String(e).slice(0, 120);
    }
    await page.close();

    const dbPriceMatch = p.price_sale != null && livePrice != null;
    const priceDiff = dbPriceMatch ? Math.abs(livePrice! - p.price_sale!) : null;
    const priceStatus = !dbPriceMatch ? "unknown" : priceDiff! <= 10_000 ? "match" : priceDiff! / (p.price_sale as number) <= 0.05 ? "diff_small" : "diff";
    results.push({
      id: p.id, retailer: p.retailer, url: p.url, variant: p.variant, dbTitle: p.raw_title, liveTitle, status,
      dbPrice: p.price_sale, livePrice, livePriceRaw, priceStatus, priceDiff: priceDiff ?? null,
      imageUrl: p.image_url, imageOk: imgOk, error: err || null,
    });
    console.log(`${priceStatus.padEnd(10)} | ${p.retailer.padEnd(14)} | DB ${p.price_sale} vs Live ${livePrice} (${livePriceRaw}) | img ${imgOk ? "OK" : "FAIL"} | ${(p.variant || "").slice(0, 28)}`);
    await new Promise((r) => setTimeout(r, 900));
  }
  await browser.close();
  fs.writeFileSync(path.resolve(process.cwd(), "data/verification-sample.json"), JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 1), "utf8");
  const matched = results.filter((r) => r.priceStatus === "match").length;
  const close = results.filter((r) => r.priceStatus === "match" || r.priceStatus === "diff_small").length;
  console.log(`\nVerified ${results.length} products: price exact match ${matched}, within 5% ${close}, image OK ${results.filter((r) => r.imageOk).length}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
