import type { MetadataRoute } from "next";
import { getAllVariants } from "@/server/queries";
import { absolute, gpuPath, publicPages } from "@/server/seo";

import { gpuMatchups } from "@/lib/gpu-matchup-guides";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  // Hardware details remain useful even if prices expire. Never invent a lastmod.
  const details = getAllVariants().map(({ slug }) => gpuPath(slug));
  const matchups = gpuMatchups.map(({ slug }) => "/so-sanh/" + slug);
  return [...Object.keys(publicPages), ...details, ...matchups].map(path => ({ url: absolute(path) }));
}
