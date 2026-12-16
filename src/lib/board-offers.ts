import type { ListingDetail } from "@/server/queries";

/** Dimensions (L × W × H, mm) and default boost/core, not software OC modes.
 * The lookup key includes the catalog variant, maker and full edition. */
interface Reference {
  code: string;
  mhz: number;
  dimensions: [number, number, number];
  url: string;
}

function msi(model: string, code: string, mhz: number, dimensions: Reference["dimensions"]): Reference {
  return { code, mhz, dimensions, url: "https://www.msi.com/Graphics-Card/GeForce-RTX-" + model + "/Specification" };
}
function gigabyte(code: string, mhz: number, dimensions: Reference["dimensions"]): Reference {
  return { code, mhz, dimensions, url: "https://www.gigabyte.com/Graphics-Card/" + code.replaceAll(" ", "-") + "/sp" };
}

const references: Record<string, Reference> = {
  "rtx-5090-32gb/MSI VENTUS 3X OC": msi("5090-32G-VENTUS-3X-OC", "G5090-32V3C", 2437, [325, 139, 67]),
  "rtx-5090-32gb/GIGABYTE WINDFORCE OC": gigabyte("GV-N5090WF3OC-32GD", 2467, [342, 150, 65]),
  "rtx-5080-16gb/MSI VENTUS 3X OC": msi("5080-16G-VENTUS-3X-OC", "G5080-16V3C", 2640, [303, 121, 49]),
  "rtx-5080-16gb/GIGABYTE WINDFORCE OC SFF": gigabyte("GV-N5080WF3OC-16GD", 2670, [304, 126, 50]),
  "rtx-5070-ti-16gb/MSI VENTUS 3X OC": msi("5070-Ti-16G-VENTUS-3X-OC", "G507T-16V3C", 2482, [303, 121, 49]),
  "rtx-5070-ti-16gb/GIGABYTE WINDFORCE OC SFF": gigabyte("GV-N507TWF3OC-16GD", 2497, [304, 126, 50]),
  "rtx-5070-12gb/MSI VENTUS 2X OC": msi("5070-12G-VENTUS-2X-OC", "G5070-12V2C", 2542, [236, 126, 50]),
  "rtx-5070-12gb/GIGABYTE WINDFORCE OC SFF": gigabyte("GV-N5070WF3OC-12GD", 2542, [282, 110, 50]),
  "rtx-5060-ti-16gb/MSI VENTUS 2X OC PLUS": msi("5060-Ti-16G-VENTUS-2X-OC-PLUS", "G506T-16V2CP", 2602, [227, 126, 41]),
  "rtx-5060-ti-16gb/GIGABYTE WINDFORCE MAX OC": gigabyte("GV-N506TWF2MAX OC-16GD", 2587, [208, 120, 40]),
  "rtx-5060-ti-8gb/MSI VENTUS 2X OC PLUS": msi("5060-Ti-8G-VENTUS-2X-OC-PLUS", "G506T-8V2CP", 2602, [227, 126, 41]),
  "rtx-5060-ti-8gb/GIGABYTE WINDFORCE OC": gigabyte("GV-N506TWF2OC-8GD", 2587, [208, 120, 40]),
  "rtx-5060-8gb/MSI VENTUS 2X OC": msi("5060-8G-VENTUS-2X-OC", "G5060-8V2C", 2527, [197, 120, 41]),
  "rtx-5060-8gb/MSI VENTUS 2X OC V1": msi("5060-8G-VENTUS-2X-OC-V1", "G5060-8V2CV1", 2527, [197, 120, 41]),
  "rtx-5060-8gb/GIGABYTE WINDFORCE OC": gigabyte("GV-N5060WF2OC-8GD", 2512, [199, 116, 40]),
  "radeon-rx-9070-xt-16gb/ASUS PRIME OC": {
    code: "PRIME-RX9070XT-O16G", mhz: 3010, dimensions: [312, 130, 50],
    url: "https://www.asus.com/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/",
  },
  "radeon-rx-9070-xt-16gb/GIGABYTE GAMING OC": gigabyte("GV-R9070XTGAMING OC-16GD", 3060, [288, 132, 56]),
};

const manufacturer = /\b(MSI|GIGABYTE|ASUS|ASROCK|SPARKLE|SAPPHIRE|PALIT|COLORFUL|LEADTEK|PNY|INNO3D|ZOTAC|POWERCOLOR|GAINWARD|UNIKA|MAXSUN|OCPC|ARKTEK|T-WOLF|SIMORCHIP|XFX|GALAX)\b/;
const codePattern = /\b(?:(?:GV-)?[NR]\d{3,4}[A-Z0-9]+(?: [A-Z]+)?-\d+GD|(?:PRIME|DUAL|PROART|MS|ROG-[A-Z-]+|TUF)-R(?:TX|X)\d+[A-Z]*-[A-Z0-9-]+|G\d{3,4}T?-\d+V\w+|(?:ZT-|NE\d|VCG\d)[A-Z0-9-]+)\b/;
const codeKey = (code: string) => code.replace(/^GV-/, "").replace(/[ -]/g, "");

export function boardIdentity(slug: string, rawTitle: string) {
  const title = rawTitle.toUpperCase().replace(/[™®]/g, "").replace(/\s+/g, " ").trim();
  const maker = title.match(manufacturer)?.[1] ?? (/\bROG ASTRAL\b/.test(title) ? "ASUS" : null);
  const code = title.match(codePattern)?.[0] ?? "";
  // One chipset+VRAM per page. Only remove repeated catalog information, never
  // sort away edition tokens such as MAX, V1/V2, WHITE, SFF, 2X/3X, OC or PLUS.
  const edition = title.split("|")[0].replace(code, " ")
    .replace(/\b(?:CARD MÀN HÌNH|CARD ĐỒ HỌA|VGA|AMD|INTEL|NVIDIA|GEFORCE|RADEON)\b/g, " ")
    .replace(manufacturer, " ").replace(manufacturer, " ")
    .replace(/\b(?:RTX|GTX|RX)\s?\d{3,4}(?:\s?TI)?(?:\s?(?:SUPER|XT[X]?|GRE))?\b|\bARC\s?[AB]\d{3}\b/g, " ")
    .replace(/\b(?:\d{1,3}\s?G[BD]?|G?DDR\dX?)\b/g, " ")
    .replace(/\([^)]*(?:-BIT|HDMI|\bDP\b)[^)]*\)/g, (part) => /\bOC\b/.test(part) ? " OC " : " ")
    .replace(/[(),]/g, " ").replace(/-(?=\s|$)/g, " ").replace(/\s+/g, " ").trim()
    .replace(/\bOC EDITION\b(?!\s*\d)/g, "OC").replace(/\bVENTUS 2X PLUS OC\b/g, "VENTUS 2X OC PLUS")
    .replace(/\bWINDFORCE (?:OC )?SFF OC\b/g, "WINDFORCE OC SFF");
  const name = [maker, edition].filter(Boolean).join(" ");
  const candidate = references[slug + "/" + name];
  const ref = candidate && (!code || codeKey(code) === codeKey(candidate.code)) ? candidate : null;
  return { maker, edition, name, ref, code };
}

export interface BoardGroup {
  key: string;
  label: string;
  ref: Reference | null;
  maker: string | null;
  offers: ListingDetail[];
  best: ListingDetail | null;
}

/** Input is scoped by getListingsForVariant, never a merge across sibling VRAM capacities.
 * Do not equate different explicit part codes or merge generic manufacturer-only listings. */
export function groupBoards(slug: string, listings: ListingDetail[]): BoardGroup[] {
  const rows = listings.filter((l) => l.condition === "new").map((offer) => ({
    ...boardIdentity(slug, offer.rawTitle), offer,
  }));
  const codes = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!codes.has(row.name)) codes.set(row.name, new Set());
    if (row.code) codes.get(row.name)!.add(codeKey(row.code));
  }
  const groups = new Map<string, BoardGroup>();
  for (const row of rows) {
    const { name, maker, edition, offer, ref, code } = row;
    const ambiguous = !maker || !edition;
    const split = codes.get(name)!.size > 1;
    const key = ambiguous ? String(offer.id) : name + (split ? "/" + (codeKey(code) || offer.id) : "");
    let group = groups.get(key);
    if (!group) {
      const label = ambiguous ? offer.rawTitle.replace(/^(?:card màn hình|vga)\s+/i, "") + " · " + offer.retailerName
        : name + (split ? " · " + (code || offer.retailerName) : "");
      group = { key, label, maker, ref, best: null, offers: [] };
      groups.set(key, group);
    }
    group.offers.push(offer);
    if (!ref) group.ref = null;
  }
  const price = (l: ListingDetail | null) => l?.isCurrentOffer && l.priceSale ? l.priceSale : Infinity;
  for (const group of groups.values()) {
    group.offers.sort((a, b) => price(a) - price(b));
    group.best = Number.isFinite(price(group.offers[0])) ? group.offers[0] : null;
  }
  return [...groups.values()].sort((a, b) => price(a.best) - price(b.best));
}
