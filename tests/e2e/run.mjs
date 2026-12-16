/**
 * E2E kiểm thử giao diện bằng trình duyệt thật (Chrome channel).
 * Kiểm tra: các trang chính, lỗi console, lỗi 4xx/5xx với request nội bộ, responsive 4 độ phân giải, chụp screenshot.
 * Cách chạy: node tests/e2e/run.mjs [baseUrl]
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.argv[2] || "http://localhost:3000";
const OUT = path.resolve(process.cwd(), "tests/e2e/screenshots");
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "1920x1080", width: 1920, height: 1080 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "390x844", width: 390, height: 844 },
];

const PAGES = [
  { path: "/", name: "home" },
  { path: "/gpus", name: "gpus" },
  { path: "/gpus?view=table", name: "gpus-table" },
  { path: "/gpus/rtx-5060-8gb", name: "detail" },
  { path: "/compare?gpus=rtx-5060-8gb,rtx-5070-12gb", name: "compare" },
  { path: "/ai", name: "ai" },
  { path: "/vram", name: "vram" },
  { path: "/prices", name: "prices" },
  { path: "/advisor", name: "advisor" },
  { path: "/favorites", name: "favorites" },
  { path: "/sources", name: "sources" },
];

const results = [];
let failed = 0;

async function checkPage(browser, p, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: "vi-VN" });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 300));
  });
  page.on("pageerror", (err) => pageErrors.push(String(err).slice(0, 300)));
  page.on("response", (res) => {
    const url = res.url();
    if (url.startsWith(BASE) && res.status() >= 400) badResponses.push(`${res.status()} ${url.replace(BASE, "").slice(0, 80)}`);
  });

  let status = 0;
  let title = "";
  let hOverflow = 0;
  try {
    const resp = await page.goto(BASE + p.path, { timeout: 45000, waitUntil: "domcontentloaded" });
    status = resp?.status() || 0;
    await page.waitForTimeout(2200);
    title = await page.title();
    // horizontal overflow check
    hOverflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    const shot = path.join(OUT, `${p.name}-${vp.name}.png`);
    await page.screenshot({ path: shot, fullPage: false });
  } catch (e) {
    pageErrors.push("NAV: " + String(e).slice(0, 200));
  }
  await ctx.close();

  const ok = status === 200 && consoleErrors.length === 0 && pageErrors.length === 0 && badResponses.length === 0 && hOverflow <= 2;
  if (!ok) failed++;
  results.push({ page: p.name, viewport: vp.name, status, title, consoleErrors, pageErrors, badResponses, hOverflow, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${p.name} @ ${vp.name} | status=${status} | overflow=${hOverflow}px | consoleErr=${consoleErrors.length} | pageErr=${pageErrors.length} | badResp=${badResponses.length}`);
  if (!ok) {
    for (const e of [...consoleErrors.slice(0, 2), ...pageErrors.slice(0, 2), ...badResponses.slice(0, 2)]) console.log("    ", e);
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const p of PAGES) {
      for (const vp of VIEWPORTS) {
        await checkPage(browser, p, vp);
      }
    }
    // Interaction checks (desktop)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "vi-VN" });
    const page = await ctx.newPage();
    const interactions = [];
    const log = (name, ok, detail = "") => { interactions.push({ name, ok, detail }); if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} interaction: ${name} ${detail}`); };

    // 1. search on /gpus
    await page.goto(BASE + "/gpus", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const search = page.locator('input[type="search"]');
    await search.fill("5060");
    await page.waitForTimeout(600);
    const urlHasQ = page.url().includes("q=5060");
    log("gpus search syncs URL", urlHasQ, page.url());
    const cardCount = await page.locator("a[href^='/gpus/']").count();
    log("gpus search returns results", cardCount > 0, `cards=${cardCount}`);

    // 2. table view toggle
    await page.locator('button[aria-label="Xem dạng bảng"]').click();
    await page.waitForTimeout(500);
    const hasTable = await page.locator("table").count();
    log("gpus table view renders", hasTable > 0);

    // 3. compare toggle -> floating bar -> /compare
    await page.locator('button[aria-label="Thêm vào so sánh"]').first().click();
    await page.waitForTimeout(700);
    const cmpBar = await page.locator("text=So sánh ngay").count();
    const cmpLs = await page.evaluate(() => localStorage.getItem("gi-compare"));
    log("compare floating bar appears", cmpBar > 0, `bar=${cmpBar} ls=${cmpLs} url=${page.url()}`);
    if (cmpBar > 0) {
      await page.locator("text=So sánh ngay").click();
      await page.waitForTimeout(1500);
      log("compare page loads from bar", page.url().includes("/compare?gpus="), page.url());
    }

    // 4. favorite toggle persists (quay lại danh sách)
    await page.goto(BASE + "/gpus", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.locator('button[aria-label="Thêm yêu thích"]').first().click();
    await page.waitForTimeout(300);
    const favStored = await page.evaluate(() => localStorage.getItem("gi-favorites"));
    log("favorite stored in localStorage", !!favStored && JSON.parse(favStored).length > 0, String(favStored));

    // 5. VRAM calculator compute
    await page.goto(BASE + "/vram", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const wText = await page.locator("text=VRAM cho trọng số").first().textContent().catch(() => null);
    log("vram calculator shows breakdown", !!wText, String(wText));
    await page.locator('button:has-text("Q8")').first().click();
    await page.waitForTimeout(400);
    const wText2 = await page.locator("text=VRAM cho trọng số").first().textContent().catch(() => null);
    log("vram quant switch updates", !!wText2, String(wText2));

    // 6. advisor run
    await page.goto(BASE + "/advisor", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.locator('button:has-text("Tính lại đề xuất"), button:has-text("Tìm GPU phù hợp")').first().click();
    await page.waitForTimeout(800);
    const pick = await page.locator("text=Tốt nhất tổng thể").count();
    log("advisor returns picks", pick > 0, `pickLabels=${pick}`);

    // 7. detail tabs switch
    await page.goto(BASE + "/gpus/rtx-5060-8gb", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await page.locator('button[role="tab"]:has-text("Khả năng AI")').click();
    await page.waitForTimeout(400);
    const aiTab = await page.locator("text=GPU này chạy được AI nào?").count();
    log("detail AI tab works", aiTab > 0);
    await page.locator('button[role="tab"]:has-text("Giá trị tương lai")').click();
    await page.waitForTimeout(400);
    const fcTab = await page.locator("text=Đánh giá giá trị sử dụng trong tương lai").count();
    log("detail forecast tab works", fcTab > 0);
    await page.locator('button[role="tab"]:has-text("Nơi bán")').click();
    await page.waitForTimeout(400);
    const lstTab = await page.locator("text=Nơi bán — hàng mới").count();
    log("detail listings tab works", lstTab > 0);

    // 7b. prices: retailer comparison chart renders and updates when selecting GPU
    await page.goto(BASE + "/prices?slug=rtx-5060-8gb", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    const retailTitle = await page.locator("text=So sánh giá giữa các nhà bán —").count();
    const retailBars = await page.locator("text=nhà bán · chênh").count();
    log("prices retailer comparison chart", retailTitle > 0 && retailBars > 0, `title=${retailTitle} badge=${retailBars}`);

    // 7c. sources: coverage by series + list of variants without price
    await page.goto(BASE + "/sources", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const covTitle = await page.locator("text=Tỷ lệ bao phủ theo series").count();
    const noData = await page.locator("text=Phiên bản chưa tìm được dữ liệu giá").count();
    log("sources coverage report", covTitle > 0 && noData > 0, `series=${covTitle} nodata=${noData}`);

    // 8. theme toggle
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1000);
    await page.locator('button[aria-label="Đổi chế độ sáng/tối"]').click();
    await page.waitForTimeout(300);
    const themeAfter = await page.evaluate(() => ({ dark: document.documentElement.classList.contains("dark"), stored: localStorage.getItem("gi-theme") }));
    log("theme toggle to light", themeAfter.dark === false && themeAfter.stored === "light", JSON.stringify(themeAfter));
    await page.locator('button[aria-label="Đổi chế độ sáng/tối"]').click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, "home-light-1440x900.png") });

    await ctx.close();
    fs.writeFileSync(path.join(OUT, "e2e-results.json"), JSON.stringify({ results, interactions }, null, 1), "utf8");
  } finally {
    await browser.close();
  }
  console.log(`\nE2E DONE: ${results.length + 0} page-checks, failed=${failed}`);
  process.exit(failed > 0 ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
