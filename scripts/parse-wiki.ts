/**
 * Phân tích các bảng HTML Wikipedia -> catalog JSON (chipset + variant).
 * Chỉ trích xuất dữ liệu có trong bảng; trường thiếu => null (không bịa).
 */
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";

const RAW = path.resolve(process.cwd(), "data/raw");
const OUT = path.resolve(process.cwd(), "data");

type Row = Record<string, string>;

function cleanText(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#160;/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\[[^\]]*\]/g, "")
    .trim();
}

function num(s: string | undefined): number | null {
  if (!s) return null;
  const m = s.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const v = parseFloat(m[0]);
  return Number.isFinite(v) ? v : null;
}

function expandTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<any>): { headers: string[]; rows: string[][] } {
  // Đọc rows, mở rộng rowspan/colspan thành grid 2 chiều
  const trs = table.find("tr").toArray();
  const grid: (string | undefined)[][] = [];
  const headerRowFlags: boolean[] = [];

  trs.forEach((tr, r) => {
    if (!grid[r]) grid[r] = [];
    const cells = $(tr).children("th,td").toArray();
    const isHeaderRow = cells.length > 0 && cells.every((c) => (c as any).tagName?.toLowerCase() === "th");
    headerRowFlags[r] = isHeaderRow;
    let c = 0;
    for (const cell of cells) {
      const el = $(cell);
      while (grid[r][c] !== undefined) c++;
      const text = cleanText(el.html() || el.text());
      const colspan = parseInt(el.attr("colspan") || "1", 10) || 1;
      const rowspan = parseInt(el.attr("rowspan") || "1", 10) || 1;
      for (let dc = 0; dc < colspan; dc++) {
        for (let dr = 0; dr < rowspan; dr++) {
          if (!grid[r + dr]) grid[r + dr] = [];
          grid[r + dr][c + dc] = text;
        }
      }
      c += colspan;
    }
  });

  const width = Math.max(...grid.map((g) => g.length));

  // header = tất cả các hàng liền nhau từ đầu mà mọi ô đều là th
  let headerEnd = 0;
  while (headerEnd < grid.length && headerRowFlags[headerEnd]) headerEnd++;
  if (headerEnd === 0) headerEnd = 1; // fallback

  // Gộp các hàng header thành tên cột duy nhất
  const headers: string[] = [];
  for (let c = 0; c < width; c++) {
    const parts: string[] = [];
    for (let r = 0; r < headerEnd; r++) {
      const v = (grid[r]?.[c] || "").trim();
      if (v && !parts.includes(v)) parts.push(v);
    }
    headers.push(parts.join(" / ") || `col${c}`);
  }

  const rows = grid.slice(headerEnd).map((g) => Array.from({ length: width }, (_, i) => g[i] ?? ""));
  return { headers, rows };
}

function findCol(headers: string[], re: RegExp): number {
  return headers.findIndex((h) => re.test(h));
}

interface ParsedGpu {
  name: string;
  rawHeaders: string[];
  cells: Row;
}

function tableToRecords(headers: string[], rows: string[][]): ParsedGpu[] {
  const out: ParsedGpu[] = [];
  for (const row of rows) {
    const first = row[0] || "";
    if (!first || /^\s*$/.test(first)) continue;
    const cells: Row = {};
    headers.forEach((h, i) => (cells[h || `c${i}`] = row[i] || ""));
    out.push({ name: first, rawHeaders: headers, cells });
  }
  return out;
}

/** Duyệt DOM theo thứ tự tài liệu: gán mỗi table cho heading gần nhất phía trước. */
function tablesWithHeadings($: cheerio.CheerioAPI, content: cheerio.Cheerio<any>): { table: cheerio.Cheerio<any>; heading: string }[] {
  const out: { table: cheerio.Cheerio<any>; heading: string }[] = [];
  const nodes = content.find("h2,h3,h4,h5,table.wikitable").toArray();
  let heading = "";
  for (const n of nodes) {
    const tag = n.tagName.toLowerCase();
    if (tag.startsWith("h")) heading = cleanText($(n).text());
    else out.push({ table: $(n), heading });
  }
  return out;
}

function main() {
  const result: Record<string, ParsedGpu[]> = {};

  // ---------- NVIDIA
  if (fs.existsSync(path.join(RAW, "wiki-nv.html"))) {
    const $ = cheerio.load(fs.readFileSync(path.join(RAW, "wiki-nv.html"), "utf8"));
    const content = $("div.mw-parser-output").first();
    const all = tablesWithHeadings($, content);
    console.log("NV tables with heading:", all.length, "sample:", all.slice(0, 4).map((t) => t.heading).join(" | "));
    const recs: ParsedGpu[] = [];
    for (const { table, heading } of all) {
      if (!/GeForce|RTX|Quadro|Tesla|Data Center|Workstation|Professional/i.test(heading)) continue;
      if (/Mobile|Laptop|Notebook|Go\b/i.test(heading)) continue;
      const { headers, rows } = expandTable($, table);
      for (const r of tableToRecords(headers, rows)) {
        recs.push({ ...r, cells: { __section: heading, ...r.cells } });
      }
    }
    result.nvidia = recs;
    console.log("NVIDIA records:", recs.length);
  }

  // ---------- AMD RX templates
  for (const key of ["amd-rx5000", "amd-rx6000", "amd-rx7000", "amd-rx9000", "amd-pro-w7000"]) {
    const file = path.join(RAW, `wiki-${key}.html`);
    if (!fs.existsSync(file)) continue;
    const $ = cheerio.load(fs.readFileSync(file, "utf8"));
    const recs: ParsedGpu[] = [];
    const tables = $("table.wikitable").toArray();
    for (const t of tables) {
      const { headers, rows } = expandTable($, $(t));
      for (const r of tableToRecords(headers, rows)) {
        recs.push({ ...r, cells: { __section: key, ...r.cells } });
      }
    }
    result[key] = recs;
    console.log(key, "records:", recs.length);
  }

  // ---------- Intel Arc
  if (fs.existsSync(path.join(RAW, "wiki-intel-arc.html"))) {
    const $ = cheerio.load(fs.readFileSync(path.join(RAW, "wiki-intel-arc.html"), "utf8"));
    const recs: ParsedGpu[] = [];
    for (const t of $("table.wikitable").toArray()) {
      const heading = $(t).prevAll("h2,h3,h4").first().text() || "";
      const { headers, rows } = expandTable($, $(t));
      for (const r of tableToRecords(headers, rows)) {
        recs.push({ ...r, cells: { __section: heading, ...r.cells } });
      }
    }
    result.intel = recs;
    console.log("Intel records:", recs.length);
  }

  fs.writeFileSync(path.join(OUT, "wiki-tables.json"), JSON.stringify(result, null, 1), "utf8");
  console.log("written data/wiki-tables.json");
  void findCol;
  void num;
  void OUT;
}
main();
