import { getVariantsWithPrices, getPriceHistory, getMarketHistory, getStats } from "@/server/queries";
import { PricesClient } from "@/components/prices-client";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Biến động giá GPU",
  description: "Lịch sử giá GPU thực tế từ các nhà bán lẻ Việt Nam — chỉ lưu điểm đo thật, không có lịch sử giá giả.",
};

export default async function PricesPage() {
  const variants = getVariantsWithPrices();
  const priced = variants.filter((v) => v.newPrice || v.usedPrice);
  const list = priced.map((v) => ({
    slug: v.slug, name: v.name, brand: v.brand, series: v.series, segment: v.segment, vramGb: v.vramGb,
    architecture: v.architecture, memoryBandwidthGbs: v.memoryBandwidthGbs, aiScore: v.ai.score, tdpW: v.tdpW,
    priceNew: v.newPrice?.medianPrice ?? null, priceUsed: v.usedPrice?.medianPrice ?? null,
    minNew: v.newPrice?.minPrice ?? null, maxNew: v.newPrice?.maxPrice ?? null,
    sampleCount: v.newPrice?.sampleCount ?? 0, freshness: v.newPrice?.freshness ?? "unknown",
    imageUrl: v.imageUrl,
    history: getPriceHistory(v.id, null),
  }));
  const stats = getStats();
  return <PricesClient variants={list} historyPoints={stats.historyPoints} variantsWithPrice={stats.variantsWithPrice} />;
}
