/**
 * Chuyển dữ liệu bảng Wikipedia đã phân tích → catalog JSON chuẩn hoá.
 * Mỗi record gắn nguồn (URL Wikipedia + section) để truy vết.
 * Không suy diễn thông số không có trong bảng.
 */
import fs from "node:fs";
import type { ParsedGpu } from "./types";

const data: Record<string, ParsedGpu[]> = JSON.parse(fs.readFileSync("data/wiki-tables.json", "utf8"));

export interface CatalogChip {
  slug: string;
  name: string;
  brand: "nvidia" | "amd" | "intel";
  family: string;
  series: string;
  segment: "gaming" | "workstation" | "datacenter";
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
  tdpW: number | null
  psuRecommendedW: number | null;
  pcie: string | null;
  supportsCuda: boolean;
  supportsRocm: boolean;
  supportsOneapi: boolean;
  cudaSupport?: "official" | "community" | "none" | "unverified";
  rocmSupport?: "official" | "community" | "none" | "unverified";
  oneapiSupport?: "official" | "community" | "none" | "unverified";
  frameworkSourceUrl?: string | null;
  specSourceUrl: string;
  specSourceName: string;
  notes: string | null;
}

export interface CatalogVariant {
  chipSlug: string;
  slug: string;
  name: string;
  vramGb: number;
  memoryType: string | null;
  memoryBusBits: number | null;
  memoryBandwidthGbs: number | null;
  memoryClockMhz: number | null;
  formFactor: "desktop" | "laptop";
  variantNote: string | null;
}

type Row = Record<string, string>;

function get(r: ParsedGpu, re: RegExp): string {
  for (const k of Object.keys(r.cells)) {
    if (k === "__section") continue;
    if (re.test(k)) return (r.cells[k] || "").trim();
  }
  return "";
}
function num(s: string): number | null {
  if (!s) return null;
  const t = s.replace(/,/g, "").replace(/~/, "");
  const m = t.match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}
function firstParen(s: string): number | null {
  const t = s.replace(/,/g, "");
  const m = t.match(/\((\d+(?:\.\d+)?)\s*\)?/);
  return m ? parseFloat(m[1]) : null;
}
/** "2317(2572)" => [2317, 2572] */
function pair(s: string): [number | null, number | null] {
  const t = s.replace(/,/g, "").replace(/~/g, "");
  const m = t.match(/(\d+(?:\.\d+)?)\s*\((\d+(?:\.\d+)?)\)/);
  if (m) return [parseFloat(m[1]), parseFloat(m[2])];
  const v = num(t);
  return [v, null];
}
function stripRefs(s: string): string {
  return s.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
}
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function parseNvModelName(rawName: string): { chipName: string; vram?: number; } | null {
  let s = stripRefs(rawName);
  // bỏ chú thích trong ngoặc
  s = s.replace(/\([^)]*\)/g, "").trim();
  // "GeForce RTX 4060 Ti 16 GB" -> prefix RTX, num 4060, suffix Ti, gb 16
  const m = s.match(
    /^(?:GeForce\s+)?(RTX|GTX|GT)\s?(\d{2,4})\s?(Ti\s?Super|Ti|Super|SUPER|super)?\s?(D\s?V2|D)?\s?(\d{1,2})?\s?(?:GB|G)?\b/i,
  );
  if (m) {
    const prefix = m[1].toUpperCase();
    const numPart = m[2];
    let suf = (m[3] || "").replace(/\s+/g, " ").toUpperCase();
    if (suf === "TI SUPER") suf = "Ti Super";
    else if (suf === "TI") suf = "Ti";
    else if (suf === "SUPER") suf = "SUPER";
    const dv = (m[4] || "").replace(/\s+/g, "").toUpperCase();
    const gb = m[5] ? parseInt(m[5], 10) : undefined;
    const name = `${prefix} ${numPart}${suf ? " " + suf : ""}${dv ? " " + dv : ""}`;
    return { chipName: name, vram: gb !== undefined && Number.isFinite(gb) ? gb : undefined };
  }
  return null;
}

function launchDateToIso(s: string): string | null {
  // "July1, 2025" | "January 30, 2025" | "April2024" | "Aug 28, 2020"
  const m = s.match(/([A-Za-z]+)\s*(\d{1,2})?,?\s*(\d{4})/);
  if (!m) return null;
  const months: Record<string, string> = {
    jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03", apr: "04", april: "04",
    may: "05", jun: "06", june: "06", jul: "07", july: "07", aug: "08", august: "08",
    sep: "09", sept: "09", september: "09", oct: "10", october: "10", nov: "11", november: "11",
    dec: "12", december: "12",
  };
  const mo = months[m[1].toLowerCase()];
  if (!mo) return null;
  const day = m[2] ? m[2].padStart(2, "0") : "01";
  return `${m[3]}-${mo}-${day}`;
}

// ================= NVIDIA =================
const chips: CatalogChip[] = [];
const variants: CatalogVariant[] = [];

const nvSections: { re: RegExp; segment: CatalogChip["segment"]; family: string; series: string }[] = [
  { re: /RTX 50 series/, segment: "gaming", family: "GeForce", series: "RTX 50 Series" },
  { re: /RTX 40 series/, segment: "gaming", family: "GeForce", series: "RTX 40 Series" },
  { re: /RTX 30 series/, segment: "gaming", family: "GeForce", series: "RTX 30 Series" },
  { re: /RTX 20 series/, segment: "gaming", family: "GeForce", series: "RTX 20 Series" },
  { re: /GTX 16 series/, segment: "gaming", family: "GeForce", series: "GTX 16 Series" },
  { re: /Ada Generation/, segment: "workstation", family: "RTX Workstation", series: "RTX Ada" },
  { re: /RTX PRO Blackwell/, segment: "workstation", family: "RTX Workstation", series: "RTX PRO Blackwell" },
  { re: /RTX Ax000 series/, segment: "workstation", family: "RTX Workstation", series: "RTX A" },
  { re: /Quadro RTX x000/, segment: "workstation", family: "Quadro RTX", series: "Quadro RTX" },
  { re: /Tesla/, segment: "datacenter", family: "Data Center", series: "Tesla / Data Center" },
];

const nvSeen = new Set<string>();
for (const r of data.nvidia || []) {
  const sec = r.cells.__section || "";
  const map = nvSections.find((s) => s.re.test(sec));
  if (!map) continue;
  const modelRaw = get(r, /^Model/i);
  if (!modelRaw) continue;
  let chipName: string | null = null;
  let vramFromName: number | undefined;

  if (map.segment === "gaming") {
    const p = parseNvModelName(modelRaw);
    if (!p) continue;
    chipName = p.chipName;
    vramFromName = p.vram;
  } else {
    chipName = stripRefs(modelRaw).replace(/\([^)]*\)/g, "").trim().replace(/\s+/g, " ");
    if (!chipName) continue;
    // workstation names like "RTX A4000" / "Quadro RTX 8000" / "Tesla T4"
    if (/laptop|mobile/i.test(chipName)) continue;
    if (map.segment === "datacenter") {
      // Chỉ giữ GPU AI/data-center hiện đại (từ Pascal trở đi)
      if (!/T4|P4|P40|P100|V100|A100|H100|H200|B200|L4\b|L40|A40|A30|A10|A2\b|A16|L2\b|T4/i.test(chipName)) continue;
    }
    if (map.segment === "workstation") {
      // Bỏ Quadro cũ (trước 2016: Mxxx/Pxxx/Kxxx)
      if (/^(Quadro\s)?[KMP]\d{3}/i.test(chipName) || /NVS/i.test(chipName)) continue;
      if (!/RTX|T400|T600|T1000|A\d{3,4}|Ada/i.test(chipName)) continue;
    }
  }
  if (!chipName) continue;
  // Không lấy bản laptop
  if (/Laptop|Mobile/i.test(modelRaw)) continue;

  const sizeRaw = get(r, /Memory Configuration \/ Size|Memory \/ Size|^Size\s*\(/i);
  let vram = vramFromName ?? num(sizeRaw);
  if (vram != null && /MB/i.test(sizeRaw) && vram > 100) vram = Math.round(vram / 1024);
  // special: RTX 5090 D V2 -> 24GB was caught by name
  const memTypeRaw = get(r, /BusType|Bus Type|DRAMType|DRAM Type|Memory \/ Bus type|Memory type/i);
  const busRaw = get(r, /BusWidth|Bus Width|Memory \/ Bus width/i);
  const bwRaw = get(r, /Bandwidth/i);
  const clockRaw = get(r, /Clock Rate \/ Base|Base\s*\(Boost\)|BaseBoost|Base\s+Boost|Core clock.*MHz|Base clock/i);
  const coreRaw = get(r, /^CoreConfig|Core Config|Core config/i);
  const tdpRaw = get(r, /^TDP\s*\(Watts\)|^TDP$|^TDP\(Watts\)$/i);
  const pcieRaw = get(r, /BusInterface|Bus Interface|Bus interface/i);
  const codeRaw = get(r, /CodeName|Code name/i);
  const launchRaw = get(r, /LaunchDate|Launch Date|^Launch/i);
  const fp16Raw = get(r, /Half\s*prec|HalfPrecision/i);
  const fp32Raw = get(r, /Single\s*prec|SinglePrecision/i);
  const tensorFp16 = get(r, /Tensor.*FP16|Tensor.*Half/i);
  // Dense FP8: cột "Sparse FP16 (2:4) Dense FP8 (1:1)" hoặc "FP8 Dense1:1 (2x)"; lấy giá trị dense (không phải sparse)
  const fp8Raw = get(r, /Dense ?FP8|FP8 Dense/i);
  const fp8Dense = fp8Raw ? (() => {
    const t = fp8Raw.replace(/,/g, "");
    const dm = t.match(/Dense\s*FP8[^0-9]*(\d+(?:\.\d+)?)/i);
    if (dm) return parseFloat(dm[1]);
    const pairM = t.match(/^(\d+(?:\.\d+)?)\s*\((\d+(?:\.\d+)?)\)/);
    return pairM ? parseFloat(pairM[1]) : num(t);
  })() : null;

  const [base, boost] = pair(clockRaw);

  // core config: "2560:80:32:20:80:20" = ShadingUnits:TMUs:ROPs:SMs:TCs:RTCs
  let cuda: number | null = null;
  let tensor: number | null = null;
  let rt: number | null = null;
  const cc = coreRaw.replace(/\s+/g, "").split(":").map((x) => parseInt(x, 10));
  if (cc.length >= 2 && Number.isFinite(cc[0])) {
    cuda = cc[0];
    if (cc.length >= 5 && Number.isFinite(cc[4])) tensor = cc[4];
    if (cc.length >= 6 && Number.isFinite(cc[5])) rt = cc[5];
  }

  // architecture from section or code name
  const archMap: [RegExp, string][] = [
    [/RTX 50|Blackwell/i, "Blackwell"],
    [/RTX 40|Ada/i, "Ada Lovelace"],
    [/RTX 30|Ampere/i, "Ampere"],
    [/RTX 20|Turing/i, "Turing"],
    [/GTX 16/i, "Turing"],
  ];
  let architecture: string | null = null;
  for (const [re, a] of archMap) if (re.test(sec) || re.test(codeRaw)) { architecture = a; break; }

  // process: from code name: GB202, AD102, TU117, GA104 -> TSMC 4N/5nm/8nm/12nm
  let processNm: string | null = null;
  if (/GB2\d\d/.test(codeRaw)) processNm = "TSMC 4N";
  else if (/AD\d\d\d/.test(codeRaw)) processNm = "TSMC 4N";
  else if (/GA\d\d\d/.test(codeRaw)) processNm = "Samsung 8nm";
  else if (/TU\d\d\d/.test(codeRaw)) processNm = "TSMC 12nm";
  if (!processNm) {
    const fabRaw = get(r, /^Fab\s*\(nm\)/i);
    if (fabRaw) processNm = fabRaw.replace(/\s+/g, " ");
  }

  const chipSlug = slug(chipName);
  if (!nvSeen.has(chipSlug)) {
    nvSeen.add(chipSlug);
    chips.push({
      slug: chipSlug,
      name: chipName,
      brand: "nvidia",
      family: map.family,
      series: map.series,
      segment: map.segment,
      architecture,
      launchDate: launchDateToIso(launchRaw),
      processNm,
      cudaCores: cuda,
      streamProcessors: null,
      xeCores: null,
      tensorCores: tensor,
      rtCores: rt,
      baseClockMhz: base,
      boostClockMhz: boost,
      fp32Tflops: num(fp32Raw),
      fp16Tflops: num(fp16Raw),
      bf16Tflops: null, // Không suy diễn BF16 từ FP16 — chỉ điền khi có nguồn riêng
      fp8Tflops: fp8Dense,
      int8Tops: null,
      tdpW: num(tdpRaw),
      psuRecommendedW: null,
      pcie: pcieRaw ? pcieRaw.replace(/\s+/g, " ") : null,
      supportsCuda: true,
      supportsRocm: false,
      supportsOneapi: false,
      specSourceUrl: `https://en.wikipedia.org/wiki/List_of_Nvidia_graphics_processing_units#${slug(sec)}`,
      specSourceName: "Wikipedia – List of Nvidia graphics processing units",
      notes: tensorFp16 ? `Tensor FP16 dense: ${tensorFp16}` : null,
    });
  }

  if (vram != null && Number.isFinite(vram)) {
    // Hỗ trợ nhiều biến thể VRAM trong 1 ô, vd "48 or 72"
    let vramList: number[] = [vram];
    const multi = sizeRaw.match(/(\d{1,2})\s*(?:or|,|\/)\s*(\d{1,2})/i);
    if (multi) vramList = [...new Set([parseInt(multi[1], 10), parseInt(multi[2], 10)])].filter((x) => x > 0);
    for (const v of vramList) {
      const vSlug = `${chipSlug}-${v}gb`;
      if (!variants.some((x) => x.slug === vSlug)) {
        variants.push({
          chipSlug,
          slug: vSlug,
          name: `${chipName} ${v}GB`,
          vramGb: v,
          memoryType: memTypeRaw ? memTypeRaw.toUpperCase().replace(/\s+/g, "") : null,
          memoryBusBits: vramList.length === 1 ? num(busRaw) : null,
          memoryBandwidthGbs: vramList.length === 1 ? num(bwRaw) : null,
          memoryClockMhz: num(get(r, /Clock Rate \/ Memory|Memory\s*\(MHz\)|Memory clock \(MHz\)/i)),
          formFactor: "desktop",
          variantNote: vramList.length > 1 ? "Nguồn ghi nhiều cấu hình VRAM (48 hoặc 72 GB); thông số tách theo từng bản chưa có" : null,
        });
      }
    }
  }
}

// ================= AMD =================
for (const key of ["amd-rx5000", "amd-rx6000", "amd-rx7000", "amd-rx9000", "amd-pro-w7000"]) {
  const recs = data[key] || [];
  const isPro = key === "amd-pro-w7000";
  for (const r of recs) {
    const nameRaw = get(r, /^Model/i);
    if (!nameRaw) continue;
    const name = stripRefs(nameRaw).replace(/\([^)]*\)/g, "").trim();
    if (!/RX \d|Radeon Pro|Pro W/i.test(name)) continue;
    const launchRaw = get(r, /Release date|Launch date/i).replace(/OEM/i, "").trim();
    const archRaw = get(r, /Architecture/i);
    const coreRaw = get(r, /Core \/ Config/i) || get(r, /Core config/i);
    const clockRaw = get(r, /Core \/ Clock|Clock\s*\(MHz\)/i);
    const memSizeRaw = get(r, /Memory \/ Size|Memory \/ Memory size/i);
    const memBusTypeRaw = get(r, /Memory \/ Bus type|Bus type& width/i);
    const memBwRaw = get(r, /Memory \/ Bandwidth/i);
    const tbpRaw = get(r, /^TBP$/i);
    const fp32Raw = get(r, /Processing power.*\/ Single$|Single\s*\(TFLOPS\)/i);
    const fp16Raw = get(r, /Processing power.*\/ Half$|Half\s*\(TFLOPS\)/i);
    const int8Raw = get(r, /INT8/i);
    const pcieRaw = get(r, /Businterface|Bus\s*interface/i);
    const archMatch = archRaw.match(/RDNA\s?\d(?:\.\d)?/i);
    const arch = archMatch ? archMatch[0].replace(/RDNA\s?/i, "RDNA ") : null;
    const fabMatch = archRaw.match(/(TSMC\s*N\d+[A-Z]?)/i);
    const processNm = fabMatch ? fabMatch[1].replace(/\s+/g, " ") : null;
    const spMatch = coreRaw.match(/(\d+)\s*:\s*\d+\s*:\s*\d+/);
    const spCount = spMatch ? parseInt(spMatch[1], 10) : num(coreRaw);
    // bus type & width: "GDDR6 128-bit" hoặc "GDDR6 128-bit& 256-bit"
    const memType = (memBusTypeRaw.match(/GDDR\d+[X]?|HBM\d?[Ee]?/i)?.[0] || "").toUpperCase() || null;
    const busMatch = memBusTypeRaw.match(/(\d+)\s*-?\s*bit/i);
    const memBus = busMatch ? parseInt(busMatch[1], 10) : num(memBusTypeRaw.replace(/GDDR\d+X?|HBM\d?/i, ""));
    // clock: "16701845" -> base+boost concatenated khó tách; lấy số đầu
    const clockDigits = clockRaw.replace(/[^\d.]/g, "");
    const chipSlug = slug(name);
    if (!chips.some((c) => c.slug === chipSlug)) {
      chips.push({
        slug: chipSlug,
        name,
        brand: "amd",
        family: isPro ? "Radeon Pro" : "Radeon",
        series: isPro ? "Radeon Pro" : key.replace("amd-rx", "RX ") + " Series",
        segment: isPro ? "workstation" : "gaming",
        architecture: arch,
        launchDate: launchDateToIso(launchRaw),
        processNm,
        cudaCores: null,
        streamProcessors: spCount,
        xeCores: null,
        tensorCores: null,
        rtCores: null,
        baseClockMhz: null,
        boostClockMhz: null,
        fp32Tflops: num(fp32Raw),
        fp16Tflops: num(fp16Raw),
        bf16Tflops: null,
        fp8Tflops: null,
        int8Tops: num(int8Raw),
        tdpW: num(tbpRaw),
        psuRecommendedW: null,
        pcie: pcieRaw ? pcieRaw.replace(/\s+/g, " ") : null,
        supportsCuda: false,
        supportsRocm: true,
        supportsOneapi: false,
        specSourceUrl: `https://en.wikipedia.org/wiki/${isPro ? "Template:AMD_Radeon_Pro_W7000" : "Template:AMD_Radeon_" + key.replace("amd-rx", "RX ").replace(/\s+/g, "_")}`,
        specSourceName: "Wikipedia – AMD graphics processing unit tables",
        notes: clockDigits ? `Clock raw: ${clockRaw}` : null,
      });
    }
    // Có thể có nhiều biến thể VRAM trong cùng 1 row (vd "4 GB8 GB" cho RX 9050)
    const vramMatches = [...memSizeRaw.matchAll(/(\d{1,2})\s*GB/ig)].map((x) => parseInt(x[1], 10));
    const vramList = vramMatches.length > 0 ? [...new Set(vramMatches)].filter((x) => x > 0) : num(memSizeRaw) != null && num(memSizeRaw)! > 0 ? [num(memSizeRaw)!] : [];
    // bandwidth "144288" = 144 và 288 chưa tách được → chỉ gán khi có đúng 1 giá trị
    const bwSingle = vramList.length === 1 ? num(memBwRaw) : null;
    for (const vram of vramList) {
      const vSlug = `${chipSlug}-${vram}gb`;
      if (!variants.some((v) => v.slug === vSlug)) {
        variants.push({
          chipSlug,
          slug: vSlug,
          name: `${name} ${vram}GB`,
          vramGb: vram,
          memoryType: memType,
          memoryBusBits: vramList.length === 1 ? memBus : null,
          memoryBandwidthGbs: bwSingle,
          memoryClockMhz: vramList.length === 1 ? num(get(r, /Memory \/ Clock|Clock\s*\(MT\/s\)/i)) : null,
          formFactor: "desktop",
          variantNote: vramList.length > 1 ? "Bảng nguồn gộp nhiều biến thể trong một dòng; bus/bandwidth chưa tách được" : null,
        });
      }
    }
  }
}

// ================= Intel =================
for (const r of data.intel || []) {
  const nameRaw = get(r, /Branding and Model|^Model/i);
  if (!nameRaw) continue;
  const rawName = stripRefs(nameRaw).replace(/\([^)]*\)/g, "").trim();
  // Chỉ nhận desktop Arc A/B (loại A350M laptop...)
  if (/^\d+$/.test(rawName) === false && !/^Arc/i.test(rawName) && !/^[AB]\d{3}/i.test(rawName)) continue;
  if (/M$/i.test(rawName) || /Pro/i.test(rawName)) continue;
  if (!/^[AB]\d{3}$/i.test(rawName) && !/^Arc/i.test(rawName)) continue;
  const arcName = /^Arc/i.test(rawName) ? rawName : `Arc ${rawName}`;
  const launchRaw = get(r, /^Launch$/i);
  const codeRaw = get(r, /Code name/i);
  const procRaw = get(r, /^Process$/i);
  const coreCfg = get(r, /Core config/i);
  const clockRaw = get(r, /Clock rate/i);
  const memSizeRaw = get(r, /Memory \/ Size|Memory \/ Memory size/i);
  const memTypeRaw = get(r, /Memory \/ Type|^Memory$/i);
  const memBusRaw = get(r, /Memory \/ Bus width|Bus width/i);
  const memBwRaw = get(r, /Memory \/ Bandwidth|Bandwidth/i);
  const tdpRaw = get(r, /^TDP$/i);
  const pcieRaw = get(r, /Bus interface/i);
  const fp32Raw = get(r, /Single precision/i);
  const xeCount = num(coreCfg.match(/(\d+)\s*Xe/i)?.[1] || "");
  const shaders = num(coreCfg.match(/(\d+):\d+:\d+/)?.[1] || "");
  const chipSlug = slug(arcName);
  if (!chips.some((c) => c.slug === chipSlug)) {
    const arch = /BMG|Battlemage|B\d{3}/i.test(codeRaw + arcName) ? "Xe2 (Battlemage)" : "Xe (Alchemist)";
    const series = /^Arc\s?B/i.test(arcName) ? "Arc B Series" : "Arc A Series";
    const fab = procRaw.match(/(N\d+|nm)/i)?.[0] || null;
    const clockParts = clockRaw.trim().split(/\s+/);
    chips.push({
      slug: chipSlug,
      name: arcName,
      brand: "intel",
      family: "Arc",
      series,
      segment: "gaming",
      architecture: arch,
      launchDate: launchDateToIso(launchRaw),
      processNm: fab ? `TSMC ${fab}` : null,
      cudaCores: null,
      streamProcessors: shaders,
      xeCores: xeCount,
      tensorCores: null,
      rtCores: null,
      baseClockMhz: num(clockParts[0] || ""),
      boostClockMhz: clockParts.length > 1 ? num(clockParts[1]) : null,
      fp32Tflops: num(fp32Raw),
      fp16Tflops: null,
      bf16Tflops: null,
      fp8Tflops: null,
      int8Tops: null,
      tdpW: num(tdpRaw),
      psuRecommendedW: null,
      pcie: pcieRaw || null,
      supportsCuda: false,
      supportsRocm: false,
      supportsOneapi: true,
      specSourceUrl: "https://en.wikipedia.org/wiki/Intel_Arc",
      specSourceName: "Wikipedia – Intel Arc",
      notes: null,
    });
  }
  const vram = num(memSizeRaw);
  if (vram != null && vram > 0) {
    const vSlug = `${chipSlug}-${vram}gb`;
    if (!variants.some((v) => v.slug === vSlug)) {
      variants.push({
        chipSlug,
        slug: vSlug,
        name: `${arcName} ${vram}GB`,
        vramGb: vram,
        memoryType: memTypeRaw ? memTypeRaw.toUpperCase().replace(/\s+/g, "") : null,
        memoryBusBits: num(memBusRaw),
        memoryBandwidthGbs: num(memBwRaw),
        memoryClockMhz: num(get(r, /Memory \/ Clock|Memory Clock/i)),
        formFactor: "desktop",
        variantNote: null,
      });
    }
  }
}


// ================= Phase 2 — Hỗ trợ framework: phân biệt official / community / none / unverified =================
// Nguồn xác minh: AMD ROCm docs (system requirements), NVIDIA CUDA docs, Intel oneAPI.
const ROCM_OFFICIAL = new Set([
  "radeon ai pro r9700", "radeon pro w7900 dual slot", "radeon pro w7900", "radeon pro w7800 48gb", "radeon pro w7800",
  "radeon pro w7700", "radeon rx 9070 xt", "radeon rx 9070 gre", "radeon rx 9070", "radeon rx 9060 xt lp", "radeon rx 9060 xt",
  "radeon rx 9060", "radeon rx 7900 xtx", "radeon rx 7900 xt", "radeon rx 7900 gre", "radeon rx 7800 xt", "radeon rx 7700 xt",
  "radeon rx 7700",
]);
const FRAMEWORK_SOURCE = {
  nvidia: "https://docs.nvidia.com/cuda/cuda-installation-guide-linux/index.html",
  amd: "https://rocm.docs.amd.com/projects/install-on-linux/en/latest/reference/system-requirements.html",
  intel: "https://www.intel.com/content/www/us/en/developer/tools/oneapi/gpu-support.html",
};
function normalizeSupportName(n: string): string {
  return n.toLowerCase().replace(/\s+/g, " ").trim();
}
function applyFrameworkSupport(c: CatalogChip) {
  const norm = normalizeSupportName(c.name);
  if (c.brand === "nvidia") {
    c.cudaSupport = "official";
    c.rocmSupport = "none";
    c.oneapiSupport = "none";
    c.frameworkSourceUrl = FRAMEWORK_SOURCE.nvidia;
  } else if (c.brand === "amd") {
    c.cudaSupport = "none";
    c.oneapiSupport = "none";
    if (ROCM_OFFICIAL.has(norm)) {
      c.rocmSupport = "official";
    } else if (/^rdna|^radeon ai pro|^radeon pro/.test((c.architecture ?? "") + " " + norm.replace(/^radeon (pro|ai pro).*/, "radeon pro")) || /\bRX 7[0-9]{3}\b|\bRX 9[0-9]{3}\b/.test(norm) || /RDNA/i.test(c.architecture ?? "")) {
      // AMD ghi chú: GPU không nằm trong bảng chính thức "might be community-enabled through TheRock nightly builds"
      c.rocmSupport = "community";
    } else {
      c.rocmSupport = "unverified";
    }
    c.frameworkSourceUrl = FRAMEWORK_SOURCE.amd;
  } else if (c.brand === "intel") {
    c.cudaSupport = "none";
    c.rocmSupport = "none";
    c.oneapiSupport = "official";
    c.frameworkSourceUrl = FRAMEWORK_SOURCE.intel;
  } else {
    c.cudaSupport = "unverified";
    c.rocmSupport = "unverified";
    c.oneapiSupport = "unverified";
    c.frameworkSourceUrl = null;
  }
  // Boolean hiện có = hỗ trợ CHÍNH THỨC (dùng cho điểm hệ sinh thái)
  c.supportsCuda = c.cudaSupport === "official";
  c.supportsRocm = c.rocmSupport === "official";
  c.supportsOneapi = c.oneapiSupport === "official";
}
for (const c of chips) applyFrameworkSupport(c);
const manualSupportFixes: CatalogChip[] = [];
void manualSupportFixes;

// ================= Manual official entries (nguồn: trang sản phẩm chính thức của hãng) =================
const manualChips: CatalogChip[] = [
  {
    slug: "radeon-ai-pro-r9700",
    name: "Radeon AI PRO R9700",
    brand: "amd",
    family: "Radeon Pro",
    series: "Radeon AI PRO R9000",
    segment: "workstation",
    architecture: "RDNA 4",
    launchDate: null,
    processNm: null,
    cudaCores: null,
    streamProcessors: 4096,
    xeCores: null,
    tensorCores: null,
    rtCores: 64,
    baseClockMhz: 2350,
    boostClockMhz: 2920,
    fp32Tflops: 47.8,
    fp16Tflops: 47.8,
    bf16Tflops: null,
    fp8Tflops: 383,
    int8Tops: 383,
    tdpW: 300,
    psuRecommendedW: 750,
    pcie: "PCIe 5.0 x16",
    supportsCuda: false,
    supportsRocm: true,
    supportsOneapi: false,
    cudaSupport: "none",
    rocmSupport: "official",
    oneapiSupport: "none",
    frameworkSourceUrl: FRAMEWORK_SOURCE.amd,
    specSourceUrl: "https://www.amd.com/en/products/graphics/workstations/radeon-ai-pro/ai-9000-series/amd-radeon-ai-pro-r9700.html",
    specSourceName: "AMD – Radeon AI PRO R9700 (trang sản phẩm chính thức)",
    notes: "FP16 Matrix 191 TFLOPS, FP8 Matrix 383 TFLOPS, INT8 Matrix 383 TOPS (dense). 128 AI Accelerators. Thông số lấy từ trang sản phẩm AMD (truy cập 2026-12-16).",
  },
];
const manualVariants: CatalogVariant[] = [
  {
    chipSlug: "radeon-ai-pro-r9700",
    slug: "radeon-ai-pro-r9700-32gb",
    name: "Radeon AI PRO R9700 32GB",
    vramGb: 32,
    memoryType: "GDDR6",
    memoryBusBits: 256,
    memoryBandwidthGbs: 640,
    memoryClockMhz: null,
    formFactor: "desktop",
    variantNote: null,
  },
];
for (const mc of manualChips) { if (!chips.some((c) => c.slug === mc.slug)) { applyFrameworkSupport(mc); chips.push(mc); } }
for (const mv of manualVariants) if (!variants.some((v) => v.slug === mv.slug)) variants.push(mv);

fs.writeFileSync("data/catalog.json", JSON.stringify({ chips, variants }, null, 1), "utf8");
console.log("chips:", chips.length, "variants:", variants.length);
console.log("by brand:", chips.reduce((a: Record<string, number>, c) => ((a[c.brand] = (a[c.brand] || 0) + 1), a), {}));
console.log("by series:", chips.reduce((a: Record<string, number>, c) => ((a[c.series] = (a[c.series] || 0) + 1), a), {}));
console.log("\nSample chips:");
for (const c of chips.slice(0, 8)) console.log(" ", c.slug, "|", c.name, "|", c.architecture, c.launchDate, c.cudaCores ?? c.streamProcessors ?? c.xeCores, c.tdpW);
console.log("\nAMD samples:");
for (const c of chips.filter((c) => c.brand === "amd").slice(0, 10)) console.log(" ", c.slug, "|", c.name, "|", c.architecture, c.launchDate, c.streamProcessors, c.tdpW);
console.log("\nIntel samples:");
for (const c of chips.filter((c) => c.brand === "intel").slice(0, 10)) console.log(" ", c.slug, "|", c.name, "|", c.architecture, c.launchDate, c.xeCores, c.tdpW);
console.log("\nVariants sample:");
for (const v of variants.slice(0, 6)) console.log(" ", v.slug, "|", v.name, v.vramGb, v.memoryType, v.memoryBandwidthGbs);
