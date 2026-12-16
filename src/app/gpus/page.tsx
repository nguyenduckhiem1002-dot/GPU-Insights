import { catalogMetadata } from "@/server/seo";
import { cache, Suspense } from "react";
import { getVariantsWithPrices } from "@/server/queries";
import { GpuBrowser, type BrowserGpu } from "@/components/gpu-browser";
import { Skeleton } from "@/components/ui";

export const dynamic = "force-dynamic";

const getCatalog = cache(getVariantsWithPrices);

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const variants = getCatalog();
  const priced = variants.filter(v => v.newPrice && v.listingCount > 0);
  return catalogMetadata(await searchParams, priced.length || variants.length);
}

export default async function GpusPage() {
  const variants = getCatalog();
  const data: BrowserGpu[] = variants.map((v) => ({
    slug: v.slug,
    name: v.name,
    brand: v.brand,
    family: v.family,
    series: v.series,
    segment: v.segment,
    architecture: v.architecture,
    launchDate: v.launchDate,
    vramGb: v.vramGb,
    memoryType: v.memoryType,
    memoryBandwidthGbs: v.memoryBandwidthGbs,
    memoryBusBits: v.memoryBusBits,
    cudaCores: v.cudaCores,
    streamProcessors: v.streamProcessors,
    xeCores: v.xeCores,
    tdpW: v.tdpW,
    fp32Tflops: v.fp32Tflops,
    fp16Tflops: v.fp16Tflops,
    fp8Tflops: v.fp8Tflops,
    aiScore: v.ai.score,
    aiTier: v.ai.tier,
    aiLabel: v.ai.label,
    priceNew: v.newPrice?.medianPrice ?? null,
    priceUsed: v.usedPrice?.medianPrice ?? null,
    minNew: v.newPrice?.minPrice ?? null,
    maxNew: v.newPrice?.maxPrice ?? null,
    sampleCount: v.newPrice?.sampleCount ?? 0,
    pricePerGb: v.pricePerGb,
    confidence: v.newPrice?.confidence ?? 0,
    freshness: v.newPrice?.freshness ?? "unknown",
    computedAt: v.newPrice?.computedAt ?? null,
    bestOfferUrl: v.bestOffer?.url ?? null,
    bestOfferRetailer: v.bestOffer?.retailerName ?? null,
    imageUrl: v.imageUrl,
    imageSource: v.imageSource,
    listingCount: v.listingCount,
    psuRecommendedW: v.psuRecommendedW,
    pcie: v.pcie,
    chipSlug: v.chipSlug,
  }));

  return (
    <Suspense fallback={<div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6"><Skeleton className="h-10 w-64" /><div className="mt-6 grid gap-4 sm:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div></div>}>
      <GpuBrowser gpus={data} />
    </Suspense>
  );
}
