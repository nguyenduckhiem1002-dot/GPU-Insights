export type Brand = "nvidia" | "amd" | "intel" | "unknown";

export interface ParsedGpuName {
  brand: Brand;
  family: string | null;
  /** Tên chipset chuẩn hoá: "GeForce RTX 4060 Ti" | "Radeon RX 9070 XT" | ... */
  chipset: string | null;
  /** Model gốc không GVN: "RTX 4060 Ti", "RX 9070 XT", "Arc B580" */
  model: string | null;
  vramGb: number | null;
  memoryType: string | null;
  conditionHint: "new" | "used" | "refurbished" | null;
  isLaptop: boolean;
  isDesktop: boolean;
  isBundle: boolean;
  isAccessory: boolean;
}

const NON_GPU_WORDS = [
  "laptop",
  "pc-gaming",
  "pc gaming",
  "máy tính",
  "build pc",
  "mainboard",
  "bo mạch",
  "nguồn",
  "psu",
  "ssd",
  "ram",
  "chuột",
  "bàn phím",
  "tai nghe",
  "loa",
  "keo tản nhiệt",
  "tản nhiệt cpu",
  "vga riser",
  "dựng vga",
  "giá đỡ",
  "bracket",
  "cable",
  "cáp ",
  "hub",
  "thẻ nhớ",
  "usb",
  "router",
  "switch",
  "card mạng",
  "card wifi",
  "card âm thanh",
  "card chuyển đổi",
  "card đồng bộ",
];

function clean(s: string): string {
  return s
    .replace(/\u00a0/g, " ")
    .replace(/[^\p{L}\p{N}\s.+]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectBrand(text: string): Brand {
  const t = text.toLowerCase();
  const hasNv = /\b(nvidia|geforce|rtx|gtx|quadro|tesla)\b|rtx\s?a\d{4}|a100|h100|h200|b200|l40s?\b|\bl4\b/.test(t);
  const hasAmd = /\b(amd|radeon|instinct|firepro)\b|\brx\s?\d{4}\b/.test(t);
  const hasIntel = /\b(intel|arc\s?[ab]\d{3}|arc pro|iris)\b/.test(t);
  if (hasNv && !hasAmd) return "nvidia";
  if (hasAmd) return "amd";
  if (hasIntel) return "intel";
  return "unknown";
}

/**
 * Chuẩn hoá tên GPU từ tên sản phẩm thương mại của nhà bán lẻ.
 * VD: "VGA ASUS DUAL GeForce RTX 4060 Ti 8GB OC" -> chipset "GeForce RTX 4060 Ti", vram 8
 */
export function parseGpuName(rawTitle: string): ParsedGpuName {
  const original = rawTitle.trim();
  const lower = original.toLowerCase();
  const t = clean(original);
  const tl = t.toLowerCase();

  const isLaptop = /\b(laptop|notebook)\b/.test(lower);
  const conditionHint: ParsedGpuName["conditionHint"] = /(hàng cũ|hàng lướt|secondhand|second hand|like new|trưng bày|đã qua sử dụng|\bused\b)/.test(
    lower,
  )
    ? "used"
    : /(refurb|tân trang)/.test(lower)
      ? "refurbished"
      : null;

  let isAccessory = false;
  for (const w of NON_GPU_WORDS) {
    if (lower.includes(w)) isAccessory = true;
  }
  const hasGpuToken =
    /\b(rtx\s?\d{3,4}|gtx\s?\d{3,4}|gt\s?\d{3,4}|rx\s?\d{3,4}|arc\s?[ab]\d{3}|quadro|tesla|instinct|firepro)\b|(rtx|gtx|rx)\s?\d{3,4}\s?(ti\s?super|ti|super|xtx|xt|gre)|rtx\s?a\d{3,4}\b|rtx\s?pro\s?\d{0,4}|ada generation|rtx\s?\d{4}\s?(ada|sff)|radeon\s?ai\s?pro/i.test(
      tl,
    );
  if (!hasGpuToken) isAccessory = true;
  if (/\blaptop\b/.test(lower)) isAccessory = true;
  const isBundle = /\b(pc gaming|máy tính|build pc|bộ máy|combo)\b/.test(lower);
  if (isBundle) isAccessory = true;

  const brand = detectBrand(t);
  let family: string | null = null;
  let chipset: string | null = null;
  let model: string | null = null;

  // NVIDIA Workstation / datacenter — kiểm tra trước khi match consumer (tránh "RTX 4000 SFF Ada" bị hiểu là RTX 4000 GeForce)
  const isWorkstationName = /\bada\b|sff\s+ada|rtx\s?a\d{3,4}\b|rtx\s?pro\s?\d|quadro\s?rtx|t1000|t600|t400\b|a100|h100|h200|b200|l40|l4\b|tesla \b|a40\b|a30\b|a10\b/i.test(tl);

  if (brand === "nvidia" && isWorkstationName) {
    const ada = tl.match(/rtx\s?(\d{4})\s?(sff)?\s?ada(?:\s?generation)?/);
    const aSeries = tl.match(/rtx\s?(a\d{3,4})\b/);
    const quadro = tl.match(/quadro\s?rtx\s?(\d{4})/);
    const pro = tl.match(/rtx\s?pro\s?(\d{4}|[a-z]?\d{3})/);
    const dc = tl.match(/\b(a100|h100|h200|b200|l40s?|l4|t4|a40|a30|a10|t1000|t600|t400)\b/);
    if (ada) {
      const sff = ada[2] ? " SFF" : "";
      model = `RTX ${ada[1]}${sff} Ada Generation`;
      family = "Workstation";
      chipset = model;
    } else if (quadro) {
      model = `Quadro RTX ${quadro[1]}`;
      family = "Workstation";
      chipset = model;
    } else if (aSeries) {
      model = `RTX ${aSeries[1].toUpperCase()}`;
      family = "Workstation";
      chipset = model;
    } else if (pro) {
      model = `RTX PRO ${pro[1].toUpperCase()}`;
      family = "Workstation";
      chipset = model;
    } else if (dc) {
      const raw = dc[1].toUpperCase();
      model = raw;
      family = /^(T400|T600|T1000)$/.test(raw) ? "Workstation" : "Data Center";
      chipset = raw;
    }
  } else if (brand === "nvidia") {
    const nv = tl.match(/\b(rtx|gtx|gt)\s?(\d{3,4})\s?(ti\s?super|ti|super)?/);
    if (nv) {
      const prefix = nv[1].toUpperCase();
      const numPart = nv[2];
      let suf = (nv[3] || "").replace(/\s+/g, " ").toUpperCase();
      if (suf === "TI SUPER") suf = "Ti Super";
      else if (suf === "TI") suf = "Ti";
      else if (suf === "SUPER") suf = "SUPER";
      const modelName = `${prefix} ${numPart}${suf ? " " + suf : ""}`;
      model = modelName;
      family = "GeForce";
      chipset = `GeForce ${modelName}`;
    }
  }

  if (!chipset && brand === "amd") {
    const aipro = /\br9700\b/.test(tl);
    const ax = tl.match(/\b(rx)\s?(\d{4})\s?(xtx|xt|gre|m|le)?/);
    const inst = tl.match(/\b(instinct|mi)\s?(\d{2,3}[a-z]?)\b/);
    const rp = tl.match(/\b(radeon\s?pro|firepro)\s?([a-z0-9]+)\b/);
    if (aipro) {
      model = "Radeon AI PRO R9700";
      family = "Radeon Pro";
      chipset = "Radeon AI PRO R9700";
    } else if (ax) {
      const suffix = (ax[3] || "").toUpperCase();
      const mn = `RX ${ax[2]}${suffix ? " " + suffix : ""}`;
      model = mn;
      family = "Radeon";
      chipset = `Radeon ${mn}`;
    } else if (inst) {
      family = "Instinct";
      model = `Instinct ${inst[2].toUpperCase()}`;
      chipset = `Instinct ${inst[2].toUpperCase()}`;
    } else if (rp) {
      family = "Radeon Pro";
      model = `Radeon Pro ${rp[2].toUpperCase()}`;
      chipset = `Radeon Pro ${rp[2].toUpperCase()}`;
    }
  }

  if (!chipset && brand === "intel") {
    const it = tl.match(/\barc\s?([ab])\s?(\d{3})\b/);
    if (it) {
      model = `Arc ${it[1].toUpperCase()}${it[2]}`;
      family = "Arc";
      chipset = `Arc ${it[1].toUpperCase()}${it[2]}`;
    } else {
      const ip = tl.match(/\b(arc\s?pro\s?[a-z]?\d{0,3})\b/);
      if (ip) {
        model = ip[1].toUpperCase();
        family = "Arc Pro";
        chipset = model;
      }
    }
  }

  // VRAM: "8GB" / "16 GB" / "8G"
  let vramGb: number | null = null;
  const vm = tl.match(/(\d{1,2})\s?gb\b/);
  if (vm) vramGb = parseInt(vm[1], 10);
  if (vramGb === null) {
    const vm2 = tl.match(/(\d{1,2})\s?g\b/);
    if (vm2 && /(rtx|gtx|rx|arc|quadro|pro|tesla)/i.test(tl)) vramGb = parseInt(vm2[1], 10);
  }

  let memoryType: string | null = null;
  const mt = tl.match(/\b(gddr\d?x?|hbm\d?e?)\b/);
  if (mt) memoryType = mt[1].toUpperCase();

  return {
    brand,
    family,
    chipset: chipset ? chipset.replace(/\s+/g, " ").trim() : null,
    model,
    vramGb,
    memoryType,
    conditionHint,
    isLaptop,
    isDesktop: !isLaptop && !isAccessory,
    isBundle,
    isAccessory,
  };
}

export function normalizeKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function slugify(s: string): string {
  return normalizeKey(s).replace(/\s+/g, "-");
}
