"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calculator, Search, Info, ArrowRight, CheckCircle2, AlertTriangle, XCircle, Cpu, MemoryStick, Layers, Sparkles, ExternalLink } from "lucide-react";
import { Badge, Button, Card, fmtNum, BRAND_LABEL, fmtShortVnd } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { calcVram, fitOnHardware, QUANT_BYTES, type Quant } from "@/lib/vram";
import { estimateTrainingVram } from "@/lib/ai";
import { cn } from "@/lib/utils";

interface ModelRow {
  id: number; slug: string; name: string; family: string; totalParamsB: number; activeParamsB: number | null;
  layers: number; hiddenSize: number; numKvHeads: number; numAttentionHeads: number; headDim: number;
  nativeContext: number; sourceUrl: string | null;
}
interface GpuLite { slug: string; name: string; vramGb: number; brand: string; imageUrl: string | null; }

const QUANTS: Quant[] = ["FP16", "BF16", "Q8", "Q6", "Q5", "Q4", "Q3", "Q2"];
const QUANT_DESC: Record<Quant, string> = {
  FP16: "16-bit — chất lượng gốc", BF16: "16-bit — chất lượng gốc", Q8: "8-bit (~8.5 bit/weight)",
  Q6: "6-bit", Q5: "5-bit", Q4: "4-bit — phổ biến nhất", Q3: "3-bit", Q2: "2-bit — giảm chất lượng rõ",
};

export function VramClient({ models, gpus }: { models: ModelRow[]; gpus: GpuLite[] }) {
  const searchParams = useSearchParams();
  const [modelSlug, setModelSlug] = useState(searchParams.get("model") || models[0]?.slug || "");
  const [quant, setQuant] = useState<Quant>("Q4");
  const [context, setContext] = useState<number>(8192);
  const [batch, setBatch] = useState<number>(1);
  const [gpuCount, setGpuCount] = useState<number>(1);
  const [vramPerGpu, setVramPerGpu] = useState<number>(() => {
    const g = searchParams.get("gpu");
    const found = gpus.find((x) => x.slug === g);
    return found ? found.vramGb : 16;
  });
  const [gpuSlug, setGpuSlug] = useState<string>(searchParams.get("gpu") || "");
  const [gpuQuery, setGpuQuery] = useState("");
  const [showAllGpus, setShowAllGpus] = useState(false);
  const [osReserve, setOsReserve] = useState<number>(0.5);
  const [offloadPct, setOffloadPct] = useState<number>(0);

  const model = useMemo(() => models.find((m) => m.slug === modelSlug) ?? models[0], [models, modelSlug]);

  useEffect(() => {
    if (model) {
      setContext(Math.min(8192, model.nativeContext));
    }
  }, [modelSlug, model]);

  const result = useMemo(() => {
    if (!model) return null;
    const breakdown = calcVram({
      model: {
        totalParamsB: model.totalParamsB, activeParamsB: model.activeParamsB ?? model.totalParamsB,
        layers: model.layers, hiddenSize: model.hiddenSize, numKvHeads: model.numKvHeads,
        numAttentionHeads: model.numAttentionHeads, headDim: model.headDim, contextLength: model.nativeContext,
      },
      quant, contextLength: context, batchSize: batch, gpuCount,
    });
    const hw = fitOnHardware({ breakdown, vramPerGpuGb: vramPerGpu, gpuCount, osReserveGb: osReserve, offloadFraction: offloadPct / 100 });
    const totalAvailable = vramPerGpu * gpuCount;
    return { breakdown, hw, totalAvailable, usableTotal: hw.totalUsableGb };
  }, [model, quant, context, batch, gpuCount, vramPerGpu, osReserve, offloadPct]);

  const filteredGpus = useMemo(() => {
    const q = gpuQuery.trim().toLowerCase();
    return gpus.filter((g) => !q || g.name.toLowerCase().includes(q)).sort((a, b) => a.vramGb - b.vramGb || a.name.localeCompare(b.name)).slice(0, showAllGpus ? 200 : 12);
  }, [gpus, gpuQuery, showAllGpus]);

  const pickGpu = (g: GpuLite) => {
    setGpuSlug(g.slug);
    setVramPerGpu(g.vramGb);
  };

  const fitIcon = result?.hw.verdict === "full_gpu" ? <CheckCircle2 className="size-5" style={{ color: "var(--ok)" }} />
    : result?.hw.verdict === "tight" ? <AlertTriangle className="size-5" style={{ color: "var(--warn)" }} />
    : <XCircle className="size-5" style={{ color: "var(--danger)" }} />;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <Badge tone="accent"><Calculator className="size-3" /> Công cụ tính VRAM</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Cần bao nhiêu VRAM để chạy LLM?</h1>
        <p className="mt-2 max-w-3xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Ước tính VRAM cần thiết để chạy model LLM local: trọng số theo mức lượng tử, KV cache theo context/batch, và overhead runtime.
          Công thức được giải thích rõ bên dưới — đây là ước tính, không phải benchmark tốc độ.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Inputs */}
        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4" /> Model AI</h2>
            <label className="text-[12px]" style={{ color: "var(--muted)" }}>Chọn model</label>
            <select value={modelSlug} onChange={(e) => setModelSlug(e.target.value)} className="mt-1 h-10 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)", color: "var(--text)" }}>
              {models.map((m) => (
                <option key={m.slug} value={m.slug}>{m.name}{m.activeParamsB && m.activeParamsB !== m.totalParamsB ? ` — MoE ${m.totalParamsB}B (active ${m.activeParamsB}B)` : ""}</option>
              ))}
            </select>
            {model ? (
              <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                <InfoCell label="Tổng tham số" value={`${model.totalParamsB}B`} />
                <InfoCell label="Active params" value={model.activeParamsB && model.activeParamsB !== model.totalParamsB ? `${model.activeParamsB}B (MoE)` : "Dense"} />
                <InfoCell label="Layers" value={String(model.layers)} />
                <InfoCell label="KV heads / dim" value={`${model.numKvHeads} × ${model.headDim}`} />
                <InfoCell label="Context native" value={`${fmtNum(model.nativeContext)}`} />
                <InfoCell label="Hidden size" value={fmtNum(model.hiddenSize)} />
              </div>
            ) : null}
            {model?.sourceUrl ? (
              <a href={model.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex items-center gap-1 break-all text-[11px] hover:underline" style={{ color: "var(--accent)" }}>
                Nguồn cấu hình model <ExternalLink className="size-3 shrink-0" />
              </a>
            ) : null}
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><Layers className="size-4" /> Lượng tử hoá (Quantization)</h2>
            <div className="grid grid-cols-4 gap-1.5">
              {QUANTS.map((q) => (
                <button key={q} type="button" onClick={() => setQuant(q)} title={QUANT_DESC[q]} className={cn("rounded-lg border px-2 py-1.5 text-[12px] font-medium transition", quant === q ? "border-[var(--accent)]" : "text-[var(--muted)]")} style={quant === q ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                  {q}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>{QUANT_DESC[quant]} · {QUANT_BYTES[quant].toFixed(3)} byte/tham số</p>

            <div className="mt-4">
              <div className="flex items-center justify-between text-[12px]">
                <label htmlFor="ctx" style={{ color: "var(--muted)" }}>Context length</label>
                <span className="font-mono-num font-medium">{fmtNum(context)}</span>
              </div>
              <input id="ctx" type="range" min={512} max={Math.max(4096, model?.nativeContext ?? 131072)} step={512} value={context} onChange={(e) => setContext(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
              <div className="mt-1 flex flex-wrap gap-1">
                {[2048, 4096, 8192, 16384, 32768, 65536, 131072].filter((c) => c <= (model?.nativeContext ?? 131072)).map((c) => (
                  <button key={c} type="button" onClick={() => setContext(c)} className={cn("rounded-md border px-1.5 py-0.5 text-[11px]", context === c ? "border-[var(--accent)]" : "text-[var(--muted)]")}>{c >= 1024 ? `${c / 1024}K` : c}</button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="text-[12px]" style={{ color: "var(--muted)" }}>Batch size</label>
                <input type="number" min={1} max={64} value={batch} onChange={(e) => setBatch(Math.max(1, Math.min(64, Number(e.target.value) || 1)))} className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} />
              </div>
              <div>
                <label className="text-[12px]" style={{ color: "var(--muted)" }}>Số lượng GPU</label>
                <input type="number" min={1} max={8} value={gpuCount} onChange={(e) => setGpuCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} />
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><MemoryStick className="size-4" /> GPU của bạn</h2>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
              <input value={gpuQuery} onChange={(e) => setGpuQuery(e.target.value)} placeholder="Tìm GPU…" className="h-9 w-full rounded-lg border pl-9 pr-2 text-sm outline-none focus:border-[var(--accent)]" style={{ background: "var(--surface)" }} />
            </div>
            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto pr-1">
              {filteredGpus.map((g) => (
                <button key={g.slug} type="button" onClick={() => pickGpu(g)} className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-[var(--surface-2)]", gpuSlug === g.slug ? "ring-1 ring-[var(--accent)]" : "")}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded" style={{ background: "var(--surface-2)" }}>
                      <GpuImage src={g.imageUrl} alt={g.name} className="size-full object-contain" compact />
                    </span>
                    <span className="truncate">{g.name}</span>
                  </span>
                  <span className="font-mono-num shrink-0 font-semibold">{g.vramGb}GB</span>
                </button>
              ))}
            </div>
            {!showAllGpus && gpus.length > 12 ? (
              <button type="button" onClick={() => setShowAllGpus(true)} className="mt-1 text-[12px] hover:underline" style={{ color: "var(--accent)" }}>Hiện tất cả {gpus.length} GPU</button>
            ) : null}
            <div className="mt-3">
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>VRAM mỗi GPU (GB)</label>
              <input type="number" min={1} max={192} value={vramPerGpu} onChange={(e) => { setVramPerGpu(Math.max(1, Number(e.target.value) || 1)); setGpuSlug(""); }} className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} />
            </div>
            <div className="mt-3">
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>VRAM dành cho OS + hiển thị (mỗi GPU, GB)</label>
              <input type="number" min={0} max={4} step={0.1} value={osReserve} onChange={(e) => setOsReserve(Math.max(0, Math.min(4, Number(e.target.value) || 0)))} className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} aria-label="VRAM dành cho OS" />
            </div>
            <div className="mt-3">
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>Mô phỏng offload trọng số xuống RAM: {offloadPct}%</label>
              <input type="range" min={0} max={95} step={5} value={offloadPct} onChange={(e) => setOffloadPct(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" aria-label="Tỷ lệ offload xuống RAM" />
            </div>
            {gpuSlug ? (
              <Link href={`/gpus/${gpuSlug}`} className="mt-2 inline-flex items-center gap-1 text-[12px] hover:underline" style={{ color: "var(--accent)" }}>Xem chi tiết GPU <ArrowRight className="size-3" /></Link>
            ) : null}
          </Card>
        </div>

        {/* Results */}
        <div className="min-w-0 space-y-4">
          {result && model ? (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {fitIcon}
                    <div>
                      <div className="text-lg font-semibold">{result.hw.label}</div>
                      <p className="mt-0.5 max-w-xl text-[13px]" style={{ color: "var(--muted)" }}>{result.hw.details}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>VRAM cần / có</div>
                    <div className="font-mono-num text-2xl font-semibold">
                      {result.breakdown.totalGb.toFixed(1)} <span className="text-base font-normal" style={{ color: "var(--muted)" }}>/ {result.usableTotal} GB khả dụng</span>
                    </div>
                  </div>
                </div>

                {/* VRAM bar */}
                <div className="mt-4">
                  <div className="relative h-7 w-full overflow-hidden rounded-lg" style={{ background: "var(--surface-2)" }}>
                    <div className="absolute inset-y-0 left-0" style={{ width: `${Math.min(100, (result.breakdown.weightsGb / Math.max(1, result.usableTotal)) * 100)}%`, background: "var(--accent)" }} title="Trọng số" />
                    <div className="absolute inset-y-0" style={{ left: `${Math.min(100, (result.breakdown.weightsGb / Math.max(1, result.usableTotal)) * 100)}%`, width: `${Math.min(100, (result.breakdown.kvCacheGb / Math.max(1, result.usableTotal)) * 100)}%`, background: "var(--accent-2)" }} title="KV cache" />
                    <div className="absolute inset-y-0" style={{ left: `${Math.min(100, ((result.breakdown.weightsGb + result.breakdown.kvCacheGb) / Math.max(1, result.usableTotal)) * 100)}%`, width: `${Math.min(100, (result.breakdown.runtimeOverheadGb / Math.max(1, result.usableTotal)) * 100)}%`, background: "var(--warn)" }} title="Overhead" />
                    {result.breakdown.totalGb > result.usableTotal ? (
                      <div className="absolute inset-y-0 right-0 flex items-center bg-[var(--danger)]/25 px-2 text-[11px] font-medium" style={{ width: `${Math.min(100, ((result.breakdown.totalGb - result.usableTotal) / Math.max(1, result.breakdown.totalGb)) * 100)}%` }}>Thiếu</div>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: "var(--muted)" }}>
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: "var(--accent)" }} /> Trọng số {result.breakdown.weightsGb.toFixed(2)} GB</span>
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: "var(--accent-2)" }} /> KV cache {result.breakdown.kvCacheGb.toFixed(2)} GB</span>
                    <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: "var(--warn)" }} /> Runtime overhead {result.breakdown.runtimeOverheadGb.toFixed(2)} GB</span>
                  </div>
                </div>
              </Card>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="VRAM cho trọng số" value={`${result.breakdown.weightsGb.toFixed(2)} GB`} sub={`${model.totalParamsB}B × ${QUANT_BYTES[quant].toFixed(3)} B/param`} />
                <MetricCard label="VRAM cho KV cache" value={`${result.breakdown.kvCacheGb.toFixed(2)} GB`} sub={`${fmtNum(result.breakdown.kvBytesPerToken)} byte/token × ${fmtNum(context)} ctx × ${batch}`} />
                <MetricCard label="Runtime & overhead" value={`${result.breakdown.runtimeOverheadGb.toFixed(2)} GB`} sub="CUDA context, allocator, workspace" />
                <MetricCard label="VRAM còn dư / thiếu" value={`${result.hw.headroomGb >= 0 ? "+" : ""}${result.hw.headroomGb.toFixed(2)} GB`} sub={`Tổng ${result.breakdown.totalGb.toFixed(2)} GB · ${gpuCount} GPU × ${result.hw.usablePerGpuGb} GB khả dụng (sau ${osReserve} GB OS/display)`} tone={result.hw.headroomGb >= 0 ? "ok" : "danger"} />
              </div>

              <Card className="overflow-hidden">
                <div className="border-b px-4 py-3">
                  <h3 className="text-sm font-semibold">Kết luận cho: {model.name} · {quant} · context {fmtNum(context)} · batch {batch} · {gpuCount} GPU × {vramPerGpu}GB</h3>
                </div>
                <div className="grid gap-3 p-4 md:grid-cols-2">
                  <ResultRow ok={result.hw.fitsFull} label="Chạy hoàn toàn trên GPU" detail={result.hw.fitsFull ? "Toàn bộ trọng số và KV cache nằm trong VRAM (đã trừ OS/display)." : `Không đủ VRAM — thiếu ${Math.abs(result.hw.headroomGb).toFixed(2)} GB${result.hw.perGpuOverflow ? " (tổng đủ nhưng 1 GPU không đủ)" : ""}.`} />
                  <ResultRow ok={!result.hw.fitsFull && result.hw.verdict !== "not_viable"} label="Phải offload sang RAM/CPU" detail={result.hw.fitsFull ? "Không cần offload." : result.hw.verdict === "not_viable" ? "Offload cũng không khả thi với cấu hình này." : (result.hw.offload ? result.hw.offload.note : "Cần giảm context/batch/quant hoặc chấp nhận offload (tốc độ giảm mạnh).")} />
                  <ResultRow ok={result.hw.fitsFull} label="Mức độ phù hợp" detail={result.hw.label} />
                  <ResultRow ok={model.totalParamsB > 0} label="Phân biệt MoE" detail={model.activeParamsB && model.activeParamsB !== model.totalParamsB ? `MoE: tổng ${model.totalParamsB}B nhưng chỉ active ${model.activeParamsB}B mỗi token — VRAM cần đủ cho TOÀN BỘ trọng số; tốc độ tính theo active params.` : "Model dense — mọi token dùng toàn bộ tham số."} />
                </div>
              </Card>

              {/* Quick table: all quants for current model/gpu */}
              <Card className="overflow-x-auto">
                <div className="border-b px-4 py-3">
                  <h3 className="text-sm font-semibold">Bảng nhanh — cùng model & cấu hình, các mức lượng tử</h3>
                  <p className="text-[11px]" style={{ color: "var(--muted)" }}>Context {fmtNum(context)}, batch {batch}, {gpuCount} GPU × {vramPerGpu}GB (tổng {result.usableTotal} GB).</p>
                </div>
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="px-4 py-2 text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Quant</th>
                      <th className="px-4 py-2 text-right text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Trọng số</th>
                      <th className="px-4 py-2 text-right text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>KV cache</th>
                      <th className="px-4 py-2 text-right text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Tổng</th>
                      <th className="px-4 py-2 text-right text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Dư/thiếu</th>
                      <th className="px-4 py-2 text-left text-[11px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Kết luận</th>
                    </tr>
                  </thead>
                  <tbody>
                    {QUANTS.map((q) => {
                      const b = calcVram({ model: { totalParamsB: model.totalParamsB, activeParamsB: model.activeParamsB ?? model.totalParamsB, layers: model.layers, hiddenSize: model.hiddenSize, numKvHeads: model.numKvHeads, numAttentionHeads: model.numAttentionHeads, headDim: model.headDim, contextLength: model.nativeContext }, quant: q, contextLength: context, batchSize: batch, gpuCount });
                      const f = fitOnHardware({ breakdown: b, vramPerGpuGb: vramPerGpu, gpuCount, osReserveGb: osReserve });
                      return (
                        <tr key={q} className={cn("border-b last:border-0", q === quant ? "bg-[var(--surface-2)]" : "")}>
                          <td className="px-4 py-2 font-medium">{q}</td>
                          <td className="px-4 py-2 text-right font-mono-num">{b.weightsGb.toFixed(2)} GB</td>
                          <td className="px-4 py-2 text-right font-mono-num">{b.kvCacheGb.toFixed(2)} GB</td>
                          <td className="px-4 py-2 text-right font-mono-num font-semibold">{b.totalGb.toFixed(2)} GB</td>
                          <td className="px-4 py-2 text-right font-mono-num" style={{ color: f.headroomGb >= 0 ? "var(--ok)" : "var(--danger)" }}>{f.headroomGb >= 0 ? "+" : ""}{f.headroomGb.toFixed(1)} GB</td>
                          <td className="px-4 py-2"><Badge tone={f.fitsFull ? "ok" : f.verdict === "not_viable" ? "danger" : "warn"}>{f.fitsFull ? "Chạy được" : f.verdict === "not_viable" ? "Không khả thi" : "Cần offload/giảm"}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
          {/* Training (LoRA / QLoRA / full fine-tune) — ước tính cho model 7.6B */}
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Fine-tuning: ước tính VRAM (model 7.6B) — phân biệt với inference</h3>
            <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
              Không kết luận model chạy được chỉ vì trọng số vừa VRAM — training cần thêm gradient, optimizer và activation.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {([["LoRA 7B BF16", estimateTrainingVram("lora_bf16")], ["QLoRA 7B 4-bit", estimateTrainingVram("qlora_4bit")], ["Full fine-tune 7B", estimateTrainingVram("full_bf16")]] as const).map(([label, est]) => (
                <div key={label} className="rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[12px] font-semibold">{label}</div>
                  <div className="font-mono-num mt-1 text-lg font-semibold" style={{ color: result.usableTotal >= est.totalGb ? "var(--ok)" : "var(--danger)" }}>~{est.totalGb} GB</div>
                  <div className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>weights {est.weightsGb} + optimizer {est.optimizerGb} + activation ~{est.activationsGb} GB</div>
                  <div className="mt-1 text-[11px]">{result.usableTotal >= est.totalGb ? "Có thể chạy trên cấu hình này" : `Thiếu ${(est.totalGb - result.usableTotal).toFixed(1)} GB`}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>
              Ước tính kỹ thuật (không phải benchmark). LoRA 7B BF16 ≈ 15.2 GB trọng số + ~0.4 GB optimizer + ~2 GB activation → 12 GB không đủ; QLoRA 4-bit ≈ 4.2 GB + ~0.8 GB + ~2 GB → 8–12 GB khả thi với batch nhỏ.
            </p>
          </Card>

            </>
          ) : null}

          {/* Formula */}
          <Card className="p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Info className="size-4" /> Công thức & giả định</h3>
            <div className="mt-3 space-y-2 text-[12px] leading-relaxed" style={{ color: "var(--muted)" }}>
              <p><strong style={{ color: "var(--text)" }}>Trọng số:</strong> <code className="rounded px-1 py-0.5" style={{ background: "var(--surface-2)" }}>weights_gb = params × bytes_per_param / 1024³</code>. Bytes/param theo block GGUF chuẩn llama.cpp: FP16/BF16=2.0, Q8≈1.0625, Q6≈0.82, Q5≈0.6875, Q4≈0.5625, Q3≈0.43, Q2≈0.328.</p>
              <p><strong style={{ color: "var(--text)" }}>KV cache:</strong> <code className="rounded px-1 py-0.5" style={{ background: "var(--surface-2)" }}>2 (K,V) × layers × num_kv_heads × head_dim × context × batch × 2 byte (FP16)</code>. Không giả định bộ nhớ chỉ phụ thuộc số tham số — KV cache tăng tuyến tính theo context & batch.</p>
              <p><strong style={{ color: "var(--text)" }}>Overhead:</strong> <code className="rounded px-1 py-0.5" style={{ background: "var(--surface-2)" }}>max(0.6 GB, 8% × (weights + KV))</code> cho CUDA context, allocator, cuBLAS workspace.</p>
              <p><strong style={{ color: "var(--text)" }}>Tổng:</strong> cộng 3 thành phần, chia đều cho số GPU. MoE: VRAM cần đủ cho <em>toàn bộ</em> trọng số; active params ảnh hưởng tốc độ, không ảnh hưởng dung lượng.</p>
              <p>Đây là <strong style={{ color: "var(--text)" }}>ước tính</strong>, sai số thực tế ±10–20% tùy runtime (vLLM paged-attention, flash-attention, KV quant). Không công bố tokens/second ước lượng — chỉ hiển thị khi có benchmark thật.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg px-2 py-1.5" style={{ background: "var(--surface-2)" }}>
      <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>{label}</div>
      <div className="font-mono-num text-[12px] font-medium">{value}</div>
    </div>
  );
}

function MetricCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "ok" | "danger" }) {
  return (
    <Card className="p-4">
      <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>{label}</div>
      <div className="font-mono-num mt-1 text-xl font-semibold" style={{ color: tone === "ok" ? "var(--ok)" : tone === "danger" ? "var(--danger)" : undefined }}>{value}</div>
      {sub ? <div className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>{sub}</div> : null}
    </Card>
  );
}

function ResultRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
      {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" style={{ color: "var(--ok)" }} /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" style={{ color: "var(--warn)" }} />}
      <div>
        <div className="text-[13px] font-medium">{label}</div>
        <div className="mt-0.5 text-[12px]" style={{ color: "var(--muted)" }}>{detail}</div>
      </div>
    </div>
  );
}
