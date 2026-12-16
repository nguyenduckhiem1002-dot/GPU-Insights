import { existsSync } from "node:fs";
import { join } from "node:path";

// Each catalog slug represents a chip + memory size, not a unique board design.
// Never substitute a different AIB model, even if the GPU chip matches.
type ModelCredit = {
  author: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  changes: string;
};
type BoardSpec = {
  slug: string; key: string; sku: string; ext: string; source: string; image: string; link: string;
  modelCredit?: ModelCredit; renderPoster?: boolean; detailOnly?: boolean; orbit?: string;
};
const boards: BoardSpec[] = [
  { slug: "rtx-5090-32gb", key: "msi-rtx-5090-ventus-3x-oc", sku: "MSI RTX 5090 VENTUS 3X OC 32G", ext: "png", source: "MSI", image: "https://storage-asset.msi.com/global/picture/image/feature/vga/NVIDIA/new-gen/GB202-300-ventus-oc/msi-xx90-ventus-3x-kv.png", link: "https://www.msi.com/Graphics-Card/GeForce-RTX-5090-32G-VENTUS-3X-OC" },
  { slug: "radeon-rx-9070-xt-16gb", key: "asus-prime-rx-9070-xt-oc", sku: "ASUS PRIME-RX9070XT-O16G", ext: "png", source: "ASUS", image: "https://dlcdnwebimgs.asus.com/files/media/e1de8382-9ddb-4eb0-916c-615f9f357f7a/v1/img/kv/pd.png", link: "https://dlcdnwebimgs.asus.com/files/media/e1de8382-9ddb-4eb0-916c-615f9f357f7a/v1/img/kv/pd.png" },
  { slug: "arc-b580-12gb", key: "sparkle-arc-b580-twinstar-oc", sku: "SPARKLE Arc B580 TWINSTAR OC 12GB", ext: "jpg", source: "GearVN", image: "https://cdn.hstatic.net/products/200000722513/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6-1_acd5165b13394983b3a4ed918d4f5485.jpg", link: "https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6" },
  {
    slug: "rtx-3080-10gb", key: "msi-rtx-3080-gaming-x-trio-10g", sku: "MSI GeForce RTX 3080 GAMING X TRIO 10G",
    ext: "webp", source: "Sketchfab", image: "/hardware/msi-rtx-3080-gaming-x-trio-10g.webp",
    link: "https://sketchfab.com/3d-models/msi-geforce-rtx-3080-gaming-x-trio-now-free-e5356746dcec48f9868164bb9674ab9a",
    detailOnly: true, renderPoster: true, orbit: "29deg 71deg auto", modelCredit: {
      author: "M E U (meu9MM98)",
      sourceUrl: "https://sketchfab.com/3d-models/msi-geforce-rtx-3080-gaming-x-trio-now-free-e5356746dcec48f9868164bb9674ab9a",
      license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      changes: "Đã tối ưu cho web; không phải CAD của hãng.",
    },
  },
  {
    slug: "rtx-3090-24gb", key: "nvidia-rtx-3090-founders-edition-24g", sku: "NVIDIA GeForce RTX 3090 Founders Edition 24GB",
    ext: "webp", source: "Sketchfab", image: "/hardware/nvidia-rtx-3090-founders-edition-24g.webp",
    link: "https://sketchfab.com/3d-models/nvidia-geforce-rtx-3090-founders-edition-free-9558cdaf901143369d8752b9491c41d2",
    detailOnly: true, renderPoster: true, orbit: "-24deg 71deg auto", modelCredit: {
      author: "Kirigami (kirigami318)",
      sourceUrl: "https://sketchfab.com/3d-models/nvidia-geforce-rtx-3090-founders-edition-free-9558cdaf901143369d8752b9491c41d2",
      license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      changes: "Đã tối ưu cho web; không phải CAD của hãng.",
    },
  },
];

export const featuredSlugs = boards.filter((board) => !board.detailOnly).map((board) => board.slug);

export function boardFor(slug: string) {
  const board = boards.find((item) => item.slug === slug);
  if (!board) return null;
  const file = board.key + ".glb";
  const localPoster = "/hardware/" + board.key + "." + board.ext;
  return {
    ...board,
    poster: existsSync(join(process.cwd(), "public", localPoster)) ? localPoster : board.image,
    model: existsSync(join(process.cwd(), "public", "models", file)) ? "/models/" + file : null,
  };
}

export type Board = NonNullable<ReturnType<typeof boardFor>>;
