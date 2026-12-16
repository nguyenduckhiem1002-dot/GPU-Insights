import { NextResponse } from "next/server";
import { getVariantsWithPrices } from "@/server/queries";
import { AI_TASK_KEYS, AI_TASK_LABELS } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const variants = getVariantsWithPrices();
    const data = variants
      .filter((v) => v.ai.score > 0)
      .map((v) => ({
        id: v.id,
        slug: v.slug,
        name: v.name,
        brand: v.brand,
        segment: v.segment,
        vramGb: v.vramGb,
        memoryBandwidthGbs: v.memoryBandwidthGbs,
        fp16Tflops: v.fp16Tflops,
        fp8Tflops: v.fp8Tflops,
        tdpW: v.tdpW,
        architecture: v.architecture,
        ai: v.ai,
        priceNew: v.newPrice?.medianPrice ?? null,
        sampleCount: v.newPrice?.sampleCount ?? 0,
        pricePerGb: v.pricePerGb,
      }));
    return NextResponse.json({ data, taskKeys: AI_TASK_KEYS, taskLabels: AI_TASK_LABELS });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi máy chủ", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
