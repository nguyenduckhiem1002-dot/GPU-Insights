import { pageMetadata } from "@/server/seo";
import { getAiModels, getVariantsWithPrices } from "@/server/queries";
import { VramClient } from "@/components/vram-client";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/vram");

export default async function VramPage() {
  const models = getAiModels();
  const variants = getVariantsWithPrices();
  const gpus = variants.map((v) => ({ slug: v.slug, name: v.name, vramGb: v.vramGb, brand: v.brand, imageUrl: v.imageUrl }));
  return <VramClient models={models} gpus={gpus} />;
}
