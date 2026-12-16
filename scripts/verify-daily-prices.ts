/** Recheck already-cataloged product URLs; nothing inferred from search snippets or list prices. */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "cheerio";
import { getDb } from "../src/server/db";
import { parseGpuName, normalizeKey } from "../src/lib/normalize";
import { classifyPrice, parseVndPrice } from "../src/lib/pricing";
import {
  type DailyBatch, type Observation, localPriceDay, observationDir, offerIdentity, validPrice,
} from "../src/server/daily-observations";

const exec = promisify(execFile);
const crawler = "GPUInsightsPriceCheck";
const sources: Record<string, string> = {
  gearvn: "gearvn.com", hacom: "hacom.vn", hoanghapc: "hoanghapc.vn",
  kccshop: "kccshop.vn", phongvu: "phongvu.vn", tncstore: "tncstore.vn",
  tinhocngoisao: "www.tinhocngoisao.com", memoryzone: "memoryzone.com.vn", nguyencongpc: "nguyencongpc.vn",
};
type ProductRow = {
  id: number; variantId: number; slug: string; url: string; rawTitle: string; chipName: string;
  priceSale: number | null; priceList: number | null; priceNote: string | null; vram: number;
};

type Entry = Record<string, unknown>;
const obj = (value: unknown): value is Entry => !!value && typeof value === "object" && !Array.isArray(value);
const nodes = (v: unknown): Entry[] => Array.isArray(v) ? v.flatMap(nodes) :
  obj(v) ? [v, ...nodes(v["@graph"]), ...nodes(v.mainEntity)] : [];
const typeIs = (value: unknown, key: string) =>
  (Array.isArray(value) ? value : [value]).some((t) => t === key || t === `https://schema.org/${key}`);
const ownHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
function identityPath(value: unknown, expected: URL) {
  if (typeof value !== "string" || !value) return false;
  try {
    const got = new URL(value, expected.origin);
    return got.protocol === "https:" && !got.username && !got.password && !got.port &&
      ownHost(got.hostname) === ownHost(expected.hostname) &&
      decodeURI(got.pathname).replace(/\/$/, "") === decodeURI(expected.pathname).replace(/\/$/, "") && !got.search;
  } catch { return false; }
}

function exactGpu(title: string, row: ProductRow) {
  const p = parseGpuName(title);
  const fromCatalog = parseGpuName(row.chipName);
  const fromListing = parseGpuName(row.rawTitle);
  const capacity = (s: string) => /(?:^|[^\p{L}\p{N}])(\d{1,3})\s*(?:gb|gd)(?:$|[^\p{L}\p{N}])/iu.exec(s)?.[1];
  const listed = fromListing.vramGb ?? Number(capacity(row.rawTitle) ?? NaN);
  const inProduct = p.vramGb ?? Number(capacity(title) ?? NaN);
  const badSize = [listed, inProduct].some((n) => Number.isFinite(n) && n !== row.vram);
  const prefixed = (s: string) => normalizeKey(s).replace(/[^a-z0-9]/g, "");
  return !p.isLaptop && !p.isBundle && !p.conditionHint && !badSize &&
    !!fromCatalog.model && !!fromListing.model && !!p.model &&
    prefixed(p.model) === prefixed(fromCatalog.model) && prefixed(p.model) === prefixed(fromListing.model) &&
    (Number.isFinite(inProduct) || Number.isFinite(listed)) &&
    (!/max-q/i.test(row.chipName) || /max[\s-]*q/i.test(title));
}

export function verifyOffer(html: string, row: ProductRow, now: Date): Observation | null {
  const expected = new URL(row.url);
  const $ = load(html);
  if (!identityPath($('link[rel="canonical"]').first().attr("href"), expected)) return null;

  const products: Entry[] = [];
  $('script[type="application/ld+json"]').each((_, script) => {
    try {
      products.push(...nodes(JSON.parse($(script).text())).filter((p) => typeIs(p["@type"], "Product")));
    } catch { /* a marketing tag failed JSON parsing; no fallback to an unrelated product */ }
  });
  if (products.length !== 1) return null;
  const p = products[0];
  if (p.url != null && !identityPath(p.url, expected)) return null;
  if (typeof p.name !== "string") return null;
  const title = load(p.name, {}, false).text();
  if (!exactGpu(title, row)) return null;
  const offer = Array.isArray(p.offers) && p.offers.length === 1 ? p.offers[0] : p.offers;
  if (!obj(offer) || !typeIs(offer["@type"], "Offer")) return null;
  if (offer.url != null && !identityPath(offer.url, expected)) return null;
  if (typeof offer.itemCondition === "string" && !/(^|\/)NewCondition$/.test(offer.itemCondition)) return null;
  if (typeof offer.availability !== "string") return null;
  const identity = offerIdentity(row.url, row.variantId);
  const stock = offer.availability.split("/").at(-1);
  if (stock === "OutOfStock" || stock === "SoldOut" || stock === "Discontinued") return [row.id, identity, "out_of_stock", null];
  if (stock === "PreOrder" || stock === "PreSale" || stock === "BackOrder") return [row.id, identity, "preorder", null];
  if (stock !== "InStock" || offer.priceCurrency !== "VND") return null;
  if (offer.priceValidUntil != null) {
    if (typeof offer.priceValidUntil !== "string") return null;
    const validUntil = Date.parse(offer.priceValidUntil);
    if (!Number.isFinite(validUntil) || validUntil + 86_400_000 <= now.getTime()) return null;
  }
  const rawPrice = String(offer.price);
  if (!/^\d+(?:\.0{1,2})?$/.test(rawPrice)) return null;
  const price = Number(rawPrice);
  if (!validPrice(price)) return null;
  const priceBaseline = [row.priceSale, row.priceList].filter(validPrice).sort((a, b) => a - b)[0];
  if (priceBaseline && (price < priceBaseline * 0.45 || price > priceBaseline * 2)) return null;

  // Require the same price in public, visible markup in the product part of the page.
  // Do not infer a price from Product recommendations, deposits or aggregate offers.
  const root = $("h1").first().closest("main, article, .product-main, .product-detail, #product-detail");
  const scope = root.length ? root.clone() : $("body").clone();
  scope.find("script, style, noscript, template, header, footer, nav, del, s, strike, [hidden], [aria-hidden=true]").remove();
  scope.find("*").each((_, e) => { if ($(e).css("display") === "none") $(e).remove(); });
  const visible = scope.text().replace(/\s+/g, " ");
  const restriction = /chỉ\s+(?:bán|áp dụng)\s+(?:khi\s+)?(?:mua\s+)?(?:kèm|build|lắp|theo bộ)|(?:chỉ|ưu đãi)\s+(?:dành\s+cho\s+)?(?:đơn\s+)?(?:build\s+pc|mua kèm)|giá\s+(?:build\s+pc|khi mua kèm)|giá\s+(?:đặt cọc|trả góp)/iu;
  if (restriction.test(visible) || !classifyPrice({ priceSale: price, priceNote: row.priceNote, stockStatus: "in_stock", condition: "new" }).marketEligible) return null;
  const prices = [...visible.matchAll(/(?<!\d)(\d{1,3}(?:[.,]\d{3}){1,3}|\d{6,10})\s*(?:₫|đ(?=\s|$)|vnđ|vnd)/gi)];
  if (!prices.some(([, text]) => parseVndPrice(text) === price)) return null;
  return [row.id, identity, "in_stock", price];
}

export function robotsAllows(robots: string, url: URL) {
  type Group = { agents: string[]; rules: [boolean, string][]; delay: number };
  const groups: Group[] = [];
  let group: Group | undefined;
  let fields = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(line);
    if (!m) continue;
    const [, field, value] = m;
    const key = field.toLowerCase();
    if (key === "user-agent") {
      if (!group || fields) {
        group = { agents: [], rules: [], delay: 1000 };
        groups.push(group);
        fields = false;
      }
      group.agents.push(value.toLowerCase());
    } else if (group) {
      fields = true;
      if ((key === "disallow" || key === "allow") && value.startsWith("/")) group.rules.push([key === "allow", value]);
      if (key === "crawl-delay" && Number.isFinite(Number(value))) group.delay = Math.max(1000, Number(value) * 1000);
      if (key === "content-signal" && /(?:^|,)\s*search\s*=\s*no\b/i.test(value)) group.rules.push([false, "/"]);
    }
  }
  const named = groups.filter((g) => g.agents.includes(crawler.toLowerCase()));
  const relevant = named.length ? named : groups.filter((g) => g.agents.includes("*"));
  const matches = relevant.flatMap((g) => g.rules).filter(([, rule]) => {
    const escaped = rule.replace(/[$]$/, "").replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp("^" + escaped + (rule.endsWith("$") ? "$" : "")).test(url.pathname + url.search);
  }).sort((a, b) => b[1].replace(/[*$]/g, "").length - a[1].replace(/[*$]/g, "").length || Number(b[0]) - Number(a[0]));
  return { allow: matches[0]?.[0] ?? true, delay: Math.max(1000, ...relevant.map((g) => g.delay)) };
}

async function fetchPage(url: string) {
  const { stdout } = await exec("curl", [
    "--silent", "--show-error", "--max-time", "12", "--max-filesize", "4000000", "--compressed",
    "--proto", "=https", "--user-agent", crawler + "/1.0 (+https://gpu-insights.vercel.app/sources)",
    "--write-out", "\n%{http_code}", "--", url,
  ], { maxBuffer: 5_000_000 });
  const i = stdout.lastIndexOf("\n");
  return { status: Number(stdout.slice(i + 1)), content: stdout.slice(0, i) };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const flags = process.argv.slice(2);
  const preview = flags.includes("--preview");
  const limit = Number(flags.find((f) => f.startsWith("--limit="))?.split("=")[1] || 45);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new Error("Invalid page limit");
  const started = new Date();
  const day = localPriceDay(started);
  const dayNumber = Math.floor(Date.parse(day) / 86_400_000);
  const deadline = started.getTime() + 4 * 60_000;
  const out = join(observationDir, day + ".json");
  if (existsSync(out) && !preview) {
    console.log("A validated batch already exists for", day);
    return;
  }
  const db = getDb();
  const rows = db.prepare(`SELECT l.id, l.variant_id as variantId, r.slug, l.url, l.raw_title as rawTitle, c.name as chipName,
     l.price_sale as priceSale, l.price_list as priceList, l.price_note as priceNote, v.vram_gb as vram
     FROM listings l JOIN retailers r ON r.id=l.retailer_id JOIN gpu_variants v ON v.id=l.variant_id
     JOIN gpu_chips c ON c.id=v.chip_id
     WHERE l.condition='new' AND v.form_factor='desktop' AND l.match_confidence >= 0.85
     ORDER BY l.id`).all() as ProductRow[];
  db.close();
  const batch: DailyBatch = { version: 1, day, observedAt: started.toISOString(), sources: {}, observations: [] };
  await Promise.all(Object.entries(sources).map(async ([slug, host]) => {
    if (flags.some((x) => x.startsWith("--source=")) && !flags.includes("--source="+slug)) return;
    const counts = batch.sources[slug] = { checked: 0, verified: 0 };
    const eligible = rows.filter((r) => r.slug === slug);
    const offset = eligible.length > limit ? (dayNumber * limit) % eligible.length : 0;
    const candidate = [...eligible.slice(offset), ...eligible.slice(0, offset)].slice(0, limit);
    if (!candidate.length) return;
    let robots: string;
    try {
      const response = await fetchPage(`https://${host}/robots.txt`);
      if (response.status !== 200 && response.status !== 404) return;
      robots = response.status === 404 ? "" : response.content;
    } catch { return; }
    let failures = 0;
    for (const row of candidate) {
      if (Date.now() >= deadline) break;
      try {
        const url = new URL(row.url);
        if (url.protocol !== "https:" || url.hostname !== host || url.username || url.password || url.port || url.search || url.hash) continue;
        const rules = robotsAllows(robots, url);
        if (!rules.allow || rules.delay > 60_000) continue;
        await wait(rules.delay);
        counts.checked++;
        const response = await fetchPage(url.href);
        if ([401, 403, 429, 451, 503].includes(response.status)) break;
        if (response.status !== 200) continue;
        const observation = verifyOffer(response.content, row, started);
        if (observation) {
          batch.observations.push(observation);
          counts.verified++;
        }
      } catch {
        if (++failures >= 4) break;
      }
    }
    console.log(slug, counts);
  }));
  batch.observations.sort((a, b) => a[0] - b[0]);
  batch.sources = Object.fromEntries(Object.entries(batch.sources).sort());
  const stock = batch.observations.filter((r) => r[2] === "in_stock").length;
  console.log(JSON.stringify({ day, path: out, verified: batch.observations.length, retail: stock, sources: batch.sources }));
  if (preview) return;
  if (stock < 3) throw new Error("Fewer than three confirmed retail offers; no batch written.");
  mkdirSync(observationDir, { recursive: true });
  writeFileSync(out, JSON.stringify(batch, null, 0) + "\n", { flag: "wx" });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err); process.exitCode = 1; });
}
