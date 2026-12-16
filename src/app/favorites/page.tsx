import { getVariantsWithPrices } from "@/server/queries";
import { FavoritesClient } from "@/components/favorites-client";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "GPU yêu thích",
  description: "Danh sách GPU bạn đã lưu trên thiết bị này.",
  robots: { index: false, follow: true },
};

export default async function FavoritesPage() {
  const variants = getVariantsWithPrices();
  const data = variants.map((v) => ({
    slug: v.slug, name: v.name, brand: v.brand, series: v.series, segment: v.segment, architecture: v.architecture,
    vramGb: v.vramGb, memoryType: v.memoryType, memoryBandwidthGbs: v.memoryBandwidthGbs, tdpW: v.tdpW,
    aiScore: v.ai.score, aiLabel: v.ai.label,
    priceNew: v.newPrice?.medianPrice ?? null, minNew: v.newPrice?.minPrice ?? null, maxNew: v.newPrice?.maxPrice ?? null,
    sampleCount: v.newPrice?.sampleCount ?? 0, pricePerGb: v.pricePerGb, freshness: v.newPrice?.freshness ?? "unknown",
    imageUrl: v.imageUrl, bestOfferUrl: v.bestOffer?.url ?? null, bestOfferRetailer: v.bestOffer?.retailerName ?? null,
  }));
  return <FavoritesClient gpus={data} />;
}
