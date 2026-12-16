import { pageMetadata } from "@/server/seo";
import { getVariantsWithPrices } from "@/server/queries";
import { AiClient } from "@/components/ai-client";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/ai");

export default async function AiPage() {
  const variants = getVariantsWithPrices();
  const data = variants
    .filter((v) => v.ai.score > 0)
    .map((v) => ({
      slug: v.slug, name: v.name, brand: v.brand, segment: v.segment, series: v.series, vramGb: v.vramGb,
      memoryBandwidthGbs: v.memoryBandwidthGbs, fp16Tflops: v.fp16Tflops, fp8Tflops: v.fp8Tflops, tdpW: v.tdpW,
      architecture: v.architecture, imageUrl: v.imageUrl,
      ai: v.ai, priceNew: v.newPrice?.medianPrice ?? null, sampleCount: v.newPrice?.sampleCount ?? 0, pricePerGb: v.pricePerGb,
      launchDate: v.launchDate,
    }));
  return <AiClient data={data} />;
}
