import { NextResponse } from "next/server";
import { getVariantsWithPrices } from "@/server/queries";

export const dynamic = "force-dynamic";

export interface ApiGpu {
  id: number;
  slug: string;
  name: string;
  brand: string;
  family: string;
  series: string;
  segment: string;
  architecture: string | null;
  launchDate: string | null;
  vramGb: number;
  memoryType: string | null;
  memoryBandwidthGbs: number | null;
  memoryBusBits: number | null;
  cudaCores: number | null;
  streamProcessors: number | null;
  xeCores: number | null;
  tdpW: number | null;
  fp32Tflops: number | null;
  fp16Tflops: number | null;
  fp8Tflops: number | null;
  aiScore: number;
  aiTier: string;
  priceNew: number | null;
  priceUsed: number | null;
  minNew: number | null;
  maxNew: number | null;
  avgNew: number | null;
  sampleCount: number;
  pricePerGb: number | null;
  confidence: number;
  freshness: string;
  computedAt: string | null;
  bestOffer: { retailerName: string; retailerSlug: string; price: number; url: string } | null;
  listingCount: number;
}

export async function GET() {
  try {
    const variants = getVariantsWithPrices();
    const data: ApiGpu[] = variants.map((v) => ({
      id: v.id,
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
      priceNew: v.newPrice?.medianPrice ?? null,
      priceUsed: v.usedPrice?.medianPrice ?? null,
      minNew: v.newPrice?.minPrice ?? null,
      maxNew: v.newPrice?.maxPrice ?? null,
      avgNew: v.newPrice?.avgPrice ?? null,
      sampleCount: v.newPrice?.sampleCount ?? 0,
      pricePerGb: v.pricePerGb,
      confidence: v.newPrice?.confidence ?? 0,
      freshness: v.newPrice?.freshness ?? "unknown",
      computedAt: v.newPrice?.computedAt ?? null,
      bestOffer: v.bestOffer ? { retailerName: v.bestOffer.retailerName, retailerSlug: v.bestOffer.retailerSlug, price: v.bestOffer.price, url: v.bestOffer.url } : null,
      listingCount: v.listingCount,
    }));
    return NextResponse.json({ data, count: data.length }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ error: "Không tải được danh sách GPU", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
