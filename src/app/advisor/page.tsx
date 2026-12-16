import { pageMetadata } from "@/server/seo";
import { getVariantsWithPrices } from "@/server/queries";
import { AdvisorClient, type AdvisorCandidateClient } from "@/components/advisor-client";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/advisor");

export default async function AdvisorPage() {
  const variants = getVariantsWithPrices();
  const candidates: AdvisorCandidateClient[] = [];
  for (const v of variants) {
    const base = {
      slug: v.slug, name: v.name, brand: v.brand as "nvidia" | "amd" | "intel" | "unknown",
      vramGb: v.vramGb, memoryBandwidthGbs: v.memoryBandwidthGbs, fp16Tflops: v.fp16Tflops, fp8Tflops: v.fp8Tflops,
      tdpW: v.tdpW, psURecommendedW: v.psuRecommendedW, architecture: v.architecture,
      launchYear: v.launchDate ? parseInt(v.launchDate.slice(0, 4), 10) : null,
      supportsCuda: !!v.supportsCuda, supportsRocm: !!v.supportsRocm, supportsOneapi: !!v.supportsOneapi,
      bestOffer: v.bestOffer ? { retailerName: v.bestOffer.retailerName, price: v.bestOffer.price, url: v.bestOffer.url } : null,
      imageUrl: v.imageUrl,
    };
    if (v.newPrice) {
      candidates.push({
        ...base, id: v.id, condition: "new", price: v.newPrice.medianPrice, sampleCount: v.newPrice.sampleCount,
        priceFreshness: v.newPrice.freshness, priceUpdatedAt: v.newPrice.computedAt, priceSource: v.bestOffer?.retailerName ?? null,
      });
    }
    if (v.usedPrice) {
      candidates.push({
        ...base, id: v.id * 1000 + 1, condition: "used", price: v.usedPrice.medianPrice, sampleCount: v.usedPrice.sampleCount,
        priceFreshness: v.usedPrice.freshness, priceUpdatedAt: v.usedPrice.computedAt, priceSource: null,
      });
    }
  }
  return <AdvisorClient candidates={candidates} />;
}
