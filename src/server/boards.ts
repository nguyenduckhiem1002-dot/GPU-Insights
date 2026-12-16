import { existsSync } from "node:fs";
import { join } from "node:path";

// Each catalog slug represents a chip + memory size, not a unique board design.
// Never substitute a different AIB model, even if the GPU chip matches.
const boards = [
  { slug: "rtx-5090-32gb", key: "msi-rtx-5090-ventus-3x-oc", sku: "MSI RTX 5090 VENTUS 3X OC 32G", ext: "png", source: "MSI", image: "https://storage-asset.msi.com/global/picture/image/feature/vga/NVIDIA/new-gen/GB202-300-ventus-oc/msi-xx90-ventus-3x-kv.png", link: "https://www.msi.com/Graphics-Card/GeForce-RTX-5090-32G-VENTUS-3X-OC" },
  { slug: "radeon-rx-9070-xt-16gb", key: "asus-prime-rx-9070-xt-oc", sku: "ASUS PRIME-RX9070XT-O16G", ext: "png", source: "ASUS", image: "https://dlcdnwebimgs.asus.com/files/media/e1de8382-9ddb-4eb0-916c-615f9f357f7a/v1/img/kv/pd.png", link: "https://dlcdnwebimgs.asus.com/files/media/e1de8382-9ddb-4eb0-916c-615f9f357f7a/v1/img/kv/pd.png" },
  { slug: "arc-b580-12gb", key: "sparkle-arc-b580-twinstar-oc", sku: "SPARKLE Arc B580 TWINSTAR OC 12GB", ext: "jpg", source: "GearVN", image: "https://cdn.hstatic.net/products/200000722513/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6-1_acd5165b13394983b3a4ed918d4f5485.jpg", link: "https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6" },
];

export const featuredSlugs = boards.map((board) => board.slug);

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
