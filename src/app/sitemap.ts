import type { MetadataRoute } from "next";
import { getAllVariants } from "@/server/queries";
import { absolute, gpuPath, publicPages } from "@/server/seo";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  // Hardware details remain useful even if prices expire. Never invent a lastmod.
  const details = getAllVariants().map(({ slug }) => gpuPath(slug));
  return [...Object.keys(publicPages), ...details].map(path => ({ url: absolute(path) }));
}
