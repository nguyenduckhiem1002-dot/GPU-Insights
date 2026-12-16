import { NextResponse } from "next/server";
import { getAiModels, getVariantsWithPrices } from "@/server/queries";
import { calcVram, assessFit, fitOnHardware, QUANT_BYTES, type Quant } from "@/lib/vram";
import { estimateTrainingVram } from "@/lib/ai";

export const dynamic = "force-dynamic";

/** GET /api/vram?slug=rtx-5060-8gb | ?vramGb=16&gpuCount=1 ; POST để tính với model id/model slug */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug");
    const vramParam = url.searchParams.get("vramGb");
    let vramGb: number | null = vramParam ? Number(vramParam) : null;
    let name: string | null = null;
    if (slug) {
      const v = getVariantsWithPrices().find((x) => x.slug === slug || x.chipSlug === slug);
      if (!v) return NextResponse.json({ error: "Không tìm thấy GPU" }, { status: 404 });
      vramGb = v.vramGb * (Number(url.searchParams.get("gpuCount")) || 1);
      name = v.name;
    }
    const models = getAiModels();
    return NextResponse.json({
      models,
      quants: Object.keys(QUANT_BYTES) as Quant[],
      vramGb,
      name,
      formula: {
        weights: "weights_gb = params (tỷ) × bytes_per_param ÷ 1.0737 (GB/GiB)",
        kv: "kv_gb = 2 (K,V) × layers × num_kv_heads × head_dim × context × batch × bytes (2 cho FP16)",
        overhead: "overhead = max(0.6 GB, 8% × (weights + kv)) — CUDA context + allocator + workspace",
        total: "total = weights + kv + overhead; chia đều cho số GPU",
      },
      quantBytes: QUANT_BYTES,
    });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi máy chủ", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      modelSlug: string;
      quant: Quant;
      contextLength: number;
      batchSize: number;
      gpuCount: number;
      vramPerGpuGb: number;
      osReserveGb?: number;
      offloadFraction?: number;
    };
    const models = getAiModels();
    const model = models.find((m) => m.slug === body.modelSlug);
    if (!model) return NextResponse.json({ error: "Không tìm thấy model AI" }, { status: 404 });
    if (!body.quant || !(body.quant in QUANT_BYTES)) return NextResponse.json({ error: "Quantization không hợp lệ" }, { status: 400 });
    const contextLength = Math.max(128, Math.min(Number(body.contextLength) || model.nativeContext || 4096, 1_048_576));
    const batchSize = Math.max(1, Math.min(Number(body.batchSize) || 1, 64));
    const gpuCount = Math.max(1, Math.min(Number(body.gpuCount) || 1, 8));
    const vramAvailable = Math.max(1, Math.min(Number(body.vramPerGpuGb) || 8, 192));

    const breakdown = calcVram({
      model: {
        totalParamsB: model.totalParamsB,
        activeParamsB: model.activeParamsB ?? model.totalParamsB,
        layers: model.layers,
        hiddenSize: model.hiddenSize,
        numKvHeads: model.numKvHeads,
        numAttentionHeads: model.numAttentionHeads,
        headDim: model.headDim,
        contextLength: model.nativeContext,
      },
      quant: body.quant,
      contextLength,
      batchSize,
      gpuCount,
    });
    const osReserveGb = body.osReserveGb != null && Number.isFinite(Number(body.osReserveGb)) ? Math.max(0, Math.min(8, Number(body.osReserveGb))) : undefined;
    const offloadFraction = body.offloadFraction != null && Number.isFinite(Number(body.offloadFraction)) ? Math.max(0, Math.min(0.95, Number(body.offloadFraction))) : 0;
    const hw = fitOnHardware({ breakdown, vramPerGpuGb: vramAvailable, gpuCount, osReserveGb, offloadFraction });
    const totalAvailable = vramAvailable * gpuCount;
    const fit = assessFit(breakdown.totalGb, totalAvailable);
    const training = {
      lora7b: estimateTrainingVram("lora_bf16"),
      qlora7b: estimateTrainingVram("qlora_4bit"),
      full7b: estimateTrainingVram("full_bf16"),
    };
    return NextResponse.json({
      hardwareFit: hw,
      training,
      model: { slug: model.slug, name: model.name, family: model.family, totalParamsB: model.totalParamsB, activeParamsB: model.activeParamsB, nativeContext: model.nativeContext, sourceUrl: model.sourceUrl },
      quant: body.quant,
      contextLength,
      batchSize,
      gpuCount,
      vramPerGpuGb: vramAvailable,
      totalAvailableGb: totalAvailable,
      breakdown,
      fit,
    });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi tính toán", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
