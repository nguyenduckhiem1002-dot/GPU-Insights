import { NextResponse } from "next/server";
import { getVariantsWithPrices } from "@/server/queries";
import { recommend, type AdvisorInput, type AdvisorCandidate } from "@/lib/advisor";

export const dynamic = "force-dynamic";

function parseInput(body: Record<string, unknown>): AdvisorInput {
  const budget = Number(body.budget);
  return {
    budget: Number.isFinite(budget) ? budget : 0,
    usage: Array.isArray(body.usage) ? (body.usage as string[]) : [],
    minVramGb: body.minVramGb !== undefined && body.minVramGb !== null && body.minVramGb !== "" ? Number(body.minVramGb) : undefined,
    psuW: body.psuW !== undefined && body.psuW !== null && body.psuW !== "" ? Number(body.psuW) : undefined,
    maxPowerW: body.maxPowerW !== undefined && body.maxPowerW !== null && body.maxPowerW !== "" ? Number(body.maxPowerW) : undefined,
    preferredBrand: (body.preferredBrand as AdvisorInput["preferredBrand"]) || "any",
    acceptUsed: body.acceptUsed === undefined ? true : Boolean(body.acceptUsed),
    years: body.years ? (Number(body.years) as 1 | 3 | 5) : 3,
    allowOverBudget: body.allowOverBudget === undefined ? false : Boolean(body.allowOverBudget),
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const input = parseInput(body);
    if (!input.budget || input.budget < 500_000) {
      return NextResponse.json({ error: "Vui lòng nhập ngân sách hợp lệ (tối thiểu 500.000 ₫)." }, { status: 400 });
    }
    const variants = getVariantsWithPrices();
    // Xử lý GPU có cả giá mới và giá cũ: tạo candidate cho từng condition (mới/cũ/tân trang), acceptUsed lọc sau
    const candidates: AdvisorCandidate[] = [];
    for (const v of variants) {
      const mk = (cond: "new" | "used" | "refurbished", p: NonNullable<typeof v.newPrice>) => ({
        id: v.id,
        slug: v.slug,
        name: v.name,
        brand: v.brand as AdvisorCandidate["brand"],
        condition: cond,
        price: p.medianPrice,
        sampleCount: p.sampleCount,
        priceFreshness: p.freshness as AdvisorCandidate["priceFreshness"],
        priceUpdatedAt: p.computedAt,
        priceSource: v.bestOffer?.retailerName ?? null,
        vramGb: v.vramGb,
        memoryBandwidthGbs: v.memoryBandwidthGbs,
        fp16Tflops: v.fp16Tflops,
        fp8Tflops: v.fp8Tflops,
        tdpW: v.tdpW,
        psURecommendedW: v.psuRecommendedW,
        architecture: v.architecture,
        launchYear: v.launchDate ? parseInt(v.launchDate.slice(0, 4), 10) : null,
        supportsCuda: !!v.supportsCuda,
        supportsRocm: !!v.supportsRocm,
        supportsOneapi: !!v.supportsOneapi,
        bestOffer: v.bestOffer ? { retailerName: v.bestOffer.retailerName, price: v.bestOffer.price, url: v.bestOffer.url } : null,
      });
      if (v.newPrice) candidates.push(mk("new", v.newPrice));
      if (v.usedPrice) candidates.push(mk("used", v.usedPrice));
    }
    const result = recommend(input, candidates);
    return NextResponse.json({ input, ...result });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi xử lý tư vấn", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
