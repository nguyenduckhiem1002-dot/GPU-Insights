/**
 * Thu thập dữ liệu thô từ Wikipedia (GPU lists + templates) để làm catalog tham chiếu.
 * Xuất HTML đã render: data/raw-wiki-*.html
 * Nguồn được ghi rõ kèm URL từng trang.
 */
import fs from "node:fs";
import path from "node:path";

const UA = "gpu-insights-collector/1.0 (research; Vietnamese GPU pricing project)";
const OUT = path.resolve(process.cwd(), "data/raw");
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function wikiHtml(page: string): Promise<string> {
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2&redirects=1`;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        signal: AbortSignal.timeout(60000),
      });
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after")) || 5 * (attempt + 1);
        await sleep(retry * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`wiki ${page}: HTTP ${res.status}`);
      const j = (await res.json()) as { parse?: { text?: string; title?: string } };
      if (!j.parse?.text) throw new Error(`wiki ${page}: no parse`);
      return j.parse.text;
    } catch (e) {
      lastErr = e;
      await sleep(2000 * (attempt + 1));
    }
  }
  throw lastErr;
}

const pages: [string, string][] = [
  ["nv", "List of Nvidia graphics processing units"],
  ["amd", "List of AMD graphics processing units"],
  ["amd-rx5000", "Template:AMD Radeon RX 5000"],
  ["amd-rx6000", "Template:AMD Radeon RX 6000"],
  ["amd-rx7000", "Template:AMD Radeon RX 7000"],
  ["amd-rx9000", "Template:AMD Radeon RX 9000"],
  ["amd-pro-w7000", "Template:AMD Radeon Pro W7000"],
  ["amd-instinct", "Template:AMD Instinct"],
  ["intel-arc", "Intel Arc"],
];

async function main() {
  for (const [key, page] of pages) {
    const file = path.join(OUT, `wiki-${key}.html`);
    if (fs.existsSync(file) && fs.statSync(file).size > 5000) {
      console.log("skip (exists)", key);
      continue;
    }
    try {
      const html = await wikiHtml(page);
      fs.writeFileSync(file, html, "utf8");
      console.log("OK", key, page, "len", html.length);
    } catch (e) {
      console.log("FAIL", key, page, String(e).slice(0, 160));
    }
    await sleep(2500);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
