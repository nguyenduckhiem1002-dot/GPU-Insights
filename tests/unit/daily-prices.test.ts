import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { verifyOffer, robotsAllows } from "../../scripts/verify-daily-prices";
import { applyDailyBatches, localPriceDay, offerIdentity, type DailyBatch } from "../../src/server/daily-observations";

const url = "https://gearvn.com/products/ventus-5060-ti-16gb";
const title = "MSI GeForce RTX 5060 Ti VENTUS 2X OC 16GB GDDR7";
const row = { id: 1, variantId: 8, slug: "gearvn", url, rawTitle: title, chipName: "GeForce RTX 5060 Ti", priceSale: 14990000, priceList: null, priceNote: null, vram: 16 };
const now = new Date("2026-12-16T17:05:00.000Z");

function page(overrides: Record<string, unknown> = {}, visible = "Giá bán lẻ: 14.990.000₫", name = title, canonical = url) {
  return `<link rel="canonical" href="${canonical}"><script type="application/ld+json">${JSON.stringify({
    "@type": "Product", name, url, offers: { "@type": "Offer", url, price: 14990000, priceCurrency: "VND",
      availability: "https://schema.org/InStock", ...overrides },
  })}</script><main><h1>${name}</h1><p>${visible}</p></main>`;
}

describe("verified daily retailer observations", () => {
  it("accepts VND with explicit in-stock on the same exact product and visible retail price", () => {
    expect(verifyOffer(page(), row, now)).toEqual([1, offerIdentity(url, 8), "in_stock", 14990000]);
  });
  it("rejects a different canonical/product URL and contradictory capacities", () => {
    expect(verifyOffer(page({}, undefined, title, url + "-other"), row, now)).toBeNull();
    expect(verifyOffer(page({ url: url + "-other" }), row, now)).toBeNull();
    expect(verifyOffer(page({}, undefined, title.replace("16GB", "8GB")), row, now)).toBeNull();
  });
  it("rejects unknown stock, non-VND, hidden/list-only price, expired promotions, and bundles", () => {
    expect(verifyOffer(page({ availability: null }), row, now)).toBeNull();
    expect(verifyOffer(page({ priceCurrency: "USD" }), row, now)).toBeNull();
    expect(verifyOffer(page({}, "<del>14.990.000₫</del> Liên hệ"), row, now)).toBeNull();
    expect(verifyOffer(page({ priceValidUntil: "2026-11-01" }), row, now)).toBeNull();
    expect(verifyOffer(page({}, "14.990.000₫ Chỉ bán kèm PC lắp ráp"), row, now)).toBeNull();
    expect(verifyOffer(page({ price: 149990000 }, "149.990.000₫"), row, now)).toBeNull();
  });
  it("stores explicit out-of-stock/preorder with no current retail price", () => {
    expect(verifyOffer(page({ availability: "https://schema.org/OutOfStock" }), row, now)?.slice(2)).toEqual(["out_of_stock", null]);
    expect(verifyOffer(page({ availability: "https://schema.org/PreOrder" }), row, now)?.slice(2)).toEqual(["preorder", null]);
  });
  it("checks robots path rules and crawl delay", () => {
    const robots = "User-agent: *\nDisallow: /products/*\nAllow: /products/public$\nCrawl-delay: 2\n";
    expect(robotsAllows(robots, new URL(url))).toEqual({ allow: false, delay: 2000 });
    expect(robotsAllows(robots, new URL("https://gearvn.com/products/public"))).toEqual({ allow: true, delay: 2000 });
    expect(robotsAllows("User-agent: *\nDisallow: /*?", new URL(url + "?abc=1")).allow).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /\nUser-agent: GPUInsightsPriceCheck\nAllow: /products/", new URL(url)).allow).toBe(true);
  });
  it("replays one history point/day and rejects stale identity updates", () => {
    const db = new Database(":memory:");
    db.exec(`CREATE TABLE listings(id INTEGER, url TEXT, variant_id INTEGER, verified_at TEXT, condition TEXT, stock_status TEXT,
      price_sale INT, price_kind TEXT, last_seen_at TEXT, price_updated_at TEXT, price_note TEXT);
      CREATE TABLE price_history(listing_id INTEGER,price INT,observed_at TEXT,source TEXT,price_kind TEXT,is_valid INT);
      CREATE TABLE collect_runs(started_at TEXT,finished_at TEXT,status TEXT,retailers_ok INT,retailers_failed INT,listings_seen INT,listings_matched INT);`);
    db.prepare("INSERT INTO listings (id,url,variant_id,condition) VALUES (1,?,8,'new'),(2,?,12,'new')").run(url, url);
    const batch: DailyBatch = {
      version: 1, day: localPriceDay(now), observedAt: now.toISOString(), sources: { gearvn: { checked: 3, verified: 1 } },
      observations: [[1, offerIdentity(url, 8), "in_stock", 14990000], [2, offerIdentity(url, 8), "in_stock", 24990000]],
    };
    expect(batch.day).toBe("2026-12-17");
    applyDailyBatches(db, [batch, batch]);
    expect(db.prepare("SELECT stock_status,price_sale FROM listings ORDER BY id").all()).toEqual([
      { stock_status: "in_stock", price_sale: 14990000 }, { stock_status: null, price_sale: null },
    ]);
    expect(db.prepare("SELECT count(*) as n FROM price_history").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT count(*) as n FROM collect_runs").get()).toEqual({ n: 1 });
    db.close();
  });
});
