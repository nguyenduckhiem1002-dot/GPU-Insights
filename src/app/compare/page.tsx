import Link from "next/link";
import { pageMetadata } from "@/server/seo";
import { getVariantsWithPrices } from "@/server/queries";
import { CompareClient } from "@/components/compare-client";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata("/compare");

export default async function ComparePage() {
  const variants = getVariantsWithPrices();
  const data = variants.map((v) => ({
    slug: v.slug, name: v.name, brand: v.brand, family: v.family, series: v.series, segment: v.segment,
    architecture: v.architecture, launchDate: v.launchDate, vramGb: v.vramGb, memoryType: v.memoryType,
    memoryBusBits: v.memoryBusBits, memoryBandwidthGbs: v.memoryBandwidthGbs,
    cudaCores: v.cudaCores, streamProcessors: v.streamProcessors, xeCores: v.xeCores,
    tensorCores: v.tensorCores, rtCores: v.rtCores, baseClockMhz: v.baseClockMhz, boostClockMhz: v.boostClockMhz,
    fp32Tflops: v.fp32Tflops, fp16Tflops: v.fp16Tflops, bf16Tflops: v.bf16Tflops, fp8Tflops: v.fp8Tflops, int8Tops: v.int8Tops,
    tdpW: v.tdpW, psuRecommendedW: v.psuRecommendedW, pcie: v.pcie,
    supportsCuda: !!v.supportsCuda, supportsRocm: !!v.supportsRocm, supportsOneapi: !!v.supportsOneapi,
    aiScore: v.ai.score, aiLabel: v.ai.label, aiBreakdown: v.ai.breakdown,
    aiTasks: Object.fromEntries(Object.entries(v.ai.tasks).map(([k, t]) => [k, { level: t.level, label: t.label, reason: t.reason }])),
    priceNew: v.newPrice?.medianPrice ?? null, minNew: v.newPrice?.minPrice ?? null, maxNew: v.newPrice?.maxPrice ?? null,
    sampleCount: v.newPrice?.sampleCount ?? 0, pricePerGb: v.pricePerGb, freshness: v.newPrice?.freshness ?? "unknown",
    imageUrl: v.imageUrl, listingCount: v.listingCount,
  }));
  return <>
    <div className="mx-auto mt-5 max-w-[1400px] px-4 sm:px-6">
      <Link href="/so-sanh" className="inline-flex text-sm font-semibold text-[var(--accent)] hover:underline">Đọc hướng dẫn chọn giữa từng cặp GPU →</Link>
    </div>
    <CompareClient gpus={data} />
  </>;
}
