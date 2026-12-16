"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, X, Scale, Search, ArrowLeft, Check } from "lucide-react";
import { Badge, Button, Card, EmptyState, fmtShortVnd, fmtVnd, fmtNum, BRAND_LABEL, SEGMENT_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { useCompare } from "@/lib/client-store";
import { AI_TASK_KEYS, AI_TASK_LABELS } from "@/lib/ai";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface CompareGpu {
  slug: string; name: string; brand: string; family: string; series: string; segment: string;
  architecture: string | null; launchDate: string | null; vramGb: number; memoryType: string | null;
  memoryBusBits: number | null; memoryBandwidthGbs: number | null;
  cudaCores: number | null; streamProcessors: number | null; xeCores: number | null;
  tensorCores: number | null; rtCores: number | null; baseClockMhz: number | null; boostClockMhz: number | null;
  fp32Tflops: number | null; fp16Tflops: number | null; bf16Tflops: number | null; fp8Tflops: number | null; int8Tops: number | null;
  tdpW: number | null; psuRecommendedW: number | null; pcie: string | null;
  supportsCuda: boolean; supportsRocm: boolean; supportsOneapi: boolean;
  aiScore: number; aiLabel: string; aiBreakdown: { vram: number; bandwidth: number; compute: number; ecosystem: number; precision: number };
  aiTasks: Record<string, { level: string; label: string; reason: string }>;
  priceNew: number | null; minNew: number | null; maxNew: number | null; sampleCount: number; pricePerGb: number | null;
  freshness: string; imageUrl: string | null; listingCount: number;
}

const LEVEL_LABEL: Record<string, string> = { tot: "Tốt", kha: "Tốt", co_gioi_han: "Giới hạn", khong_kha_thi: "Không", chua_du_du_lieu: "Chưa đủ" };
const LEVEL_TONE: Record<string, "ok" | "accent" | "warn" | "danger" | "neutral"> = { tot: "ok", kha: "ok", co_gioi_han: "warn", khong_kha_thi: "danger", chua_du_du_lieu: "neutral" };

export function CompareClient({ gpus }: { gpus: CompareGpu[] }) {
  const searchParams = useSearchParams();
  const cmp = useCompare();
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    const fromUrl = searchParams.get("gpus")?.split(",").filter(Boolean) ?? [];
    if (fromUrl.length) setPicked(fromUrl.slice(0, 4));
    else if (cmp.compare.length) setPicked(cmp.compare.slice(0, 4));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(() => picked.map((slug) => gpus.find((g) => g.slug === slug)).filter((g): g is CompareGpu => !!g), [picked, gpus]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return gpus.filter((g) => !picked.includes(g.slug) && (!q || g.name.toLowerCase().includes(q) || g.series.toLowerCase().includes(q))).slice(0, 40);
  }, [gpus, picked, query]);

  const add = (slug: string) => {
    if (picked.length >= 4) { toast.error("Chỉ so sánh tối đa 4 GPU"); return; }
    setPicked((p) => [...p, slug]);
    setPickerOpen(false);
    setQuery("");
  };
  const remove = (slug: string) => setPicked((p) => p.filter((s) => s !== slug));

  const share = async () => {
    const url = `${window.location.origin}/compare?gpus=${picked.join(",")}`;
    try { await navigator.clipboard.writeText(url); toast.success("Đã sao chép URL so sánh"); } catch { toast.error("Không thể sao chép"); }
  };

  const money = (v: number | null) => (v == null ? "Chưa có dữ liệu" : fmtShortVnd(v));
  const basicRows: [string, (g: CompareGpu) => string][] = [
    ["Hãng", (g) => BRAND_LABEL[g.brand] ?? g.brand],
    ["Series", (g) => g.series],
    ["Phân khúc", (g) => SEGMENT_LABEL[g.segment] ?? g.segment],
    ["Kiến trúc", (g) => g.architecture ?? "Chưa có dữ liệu"],
    ["Ngày ra mắt", (g) => (g.launchDate ? new Date(g.launchDate).toLocaleDateString("vi-VN") : "Chưa có dữ liệu")],
    ["VRAM", (g) => `${g.vramGb} GB ${g.memoryType ?? ""}`],
    ["Bus", (g) => (g.memoryBusBits ? `${g.memoryBusBits}-bit` : "Chưa có dữ liệu")],
    ["Băng thông", (g) => (g.memoryBandwidthGbs ? `${g.memoryBandwidthGbs} GB/s` : "Chưa có dữ liệu")],
    ["Nhân shader", (g) => (g.brand === "nvidia" ? g.cudaCores : g.brand === "amd" ? g.streamProcessors : g.xeCores)?.toLocaleString("vi-VN") ?? "Chưa có dữ liệu"],
    ["Tensor/AI cores", (g) => g.tensorCores?.toLocaleString("vi-VN") ?? "Chưa có dữ liệu"],
    ["RT cores", (g) => g.rtCores?.toLocaleString("vi-VN") ?? "Chưa có dữ liệu"],
    ["Base / Boost clock", (g) => `${g.baseClockMhz ?? "?"} / ${g.boostClockMhz ?? "?"} MHz`],
    ["FP32", (g) => (g.fp32Tflops ? `${fmtNum(g.fp32Tflops, 2)} TFLOPS` : "Chưa có dữ liệu")],
    ["FP16 / BF16", (g) => (g.fp16Tflops ? `${fmtNum(g.fp16Tflops, 2)} TFLOPS` : "Chưa có dữ liệu")],
    ["FP8", (g) => (g.fp8Tflops ? `${fmtNum(g.fp8Tflops, 2)} TFLOPS` : "Chưa có dữ liệu")],
    ["INT8", (g) => (g.int8Tops ? `${fmtNum(g.int8Tops, 1)} TOPS` : "Chưa có dữ liệu")],
    ["TDP", (g) => (g.tdpW ? `${g.tdpW} W` : "Chưa có dữ liệu")],
    ["PSU đề xuất", (g) => (g.psuRecommendedW ? `${g.psuRecommendedW} W` : "Chưa có dữ liệu")],
    ["PCIe", (g) => g.pcie ?? "Chưa có dữ liệu"],
    ["API", (g) => [g.supportsCuda ? "CUDA" : null, g.supportsRocm ? "ROCm" : null, g.supportsOneapi ? "oneAPI" : null].filter(Boolean).join(" · ") || "—"],
    ["Giá median (mới)", (g) => money(g.priceNew)],
    ["Giá thấp nhất", (g) => money(g.minNew)],
    ["Số nguồn", (g) => `${g.sampleCount}`],
    ["Giá / GB VRAM", (g) => (g.pricePerGb ? fmtShortVnd(g.pricePerGb) : "—")],
  ];

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">So sánh GPU</h1>
          <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>Đặt cạnh nhau tối đa 4 GPU. Không so sánh trực tiếp số nhân giữa các hãng — dùng điểm AI và thông số VRAM/băng thông.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={share} disabled={picked.length === 0}>Chia sẻ URL</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])} disabled={picked.length === 0}>Xóa tất cả</Button>
        </div>
      </div>

      <div className="mb-5 grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, picked.length + 1))}, minmax(0, 1fr))` }}>
        {selected.map((g) => (
          <Card key={g.slug} className="relative p-3">
            <button type="button" onClick={() => remove(g.slug)} className="absolute right-2 top-2 z-10 grid size-6 place-items-center rounded-md hover:bg-[var(--surface-2)]" aria-label="Bỏ GPU khỏi so sánh">
              <X className="size-4" />
            </button>
            <div className="grid h-28 place-items-center rounded-lg p-2" style={{ background: "var(--surface-2)" }}>
              <GpuImage src={g.imageUrl} alt={g.name} className="max-h-24 w-full object-contain" compact />
            </div>
            <Link href={`/gpus/${g.slug}`} className="mt-2 block text-sm font-semibold hover:underline">{g.name}</Link>
            <div className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>{g.vramGb}GB · {g.architecture ?? "—"}</div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-mono-num text-[13px] font-semibold">{money(g.priceNew)}</span>
              <Badge tone="accent">{g.aiScore} AI</Badge>
            </div>
          </Card>
        ))}
        {picked.length < 4 ? (
          <button type="button" onClick={() => setPickerOpen(true)} className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-[13px] transition hover:border-[var(--accent)]" style={{ color: "var(--muted)" }}>
            <Plus className="size-5" /> Thêm GPU
          </button>
        ) : null}
      </div>

      {selected.length === 0 ? (
        <EmptyState icon={<Scale className="size-5" />} title="Chưa chọn GPU nào để so sánh" desc="Thêm tối đa 4 GPU từ danh sách bên dưới, hoặc mở từ trang danh sách GPU." action={<Button size="sm" variant="primary" onClick={() => setPickerOpen(true)}><Plus className="size-4" /> Chọn GPU</Button>} />
      ) : (
        <div className="space-y-4">
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead>
                <tr className="border-b">
                  <th className="w-[180px] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Thông số</th>
                  {selected.map((g) => <th key={g.slug} className="px-4 py-2.5 text-left text-[13px] font-semibold">{g.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {basicRows.map(([label, fn]) => (
                  <tr key={label} className="border-b last:border-0">
                    <td className="px-4 py-2" style={{ color: "var(--muted)" }}>{label}</td>
                    {selected.map((g) => (
                      <td key={g.slug} className="px-4 py-2 font-medium">
                        {label === "Giá median (mới)" || label === "Giá thấp nhất" || label === "Giá / GB VRAM" ? (
                          <span className="font-mono-num">{fn(g)}</span>
                        ) : fn(g)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="overflow-x-auto">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Điểm AI chi tiết</h2>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Thành phần điểm (0–100) theo công thức minh bạch.</p>
            </div>
            <table className="w-full min-w-[720px] text-[13px]">
              <tbody>
                {([["VRAM", "vram"], ["Băng thông", "bandwidth"], ["Tính toán", "compute"], ["Hệ sinh thái", "ecosystem"], ["Precision", "precision"]] as const).map(([label, key]) => (
                  <tr key={key} className="border-b last:border-0">
                    <td className="w-[180px] px-4 py-2" style={{ color: "var(--muted)" }}>{label}</td>
                    {selected.map((g) => (
                      <td key={g.slug} className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
                            <div className="h-full rounded-full" style={{ width: `${g.aiBreakdown[key]}%`, background: "var(--accent)" }} />
                          </div>
                          <span className="font-mono-num text-[12px]">{g.aiBreakdown[key]}</span>
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="w-[180px] px-4 py-2 font-semibold">Tổng điểm AI</td>
                  {selected.map((g) => (
                    <td key={g.slug} className="px-4 py-2 font-mono-num text-base font-semibold" style={{ color: "var(--accent)" }}>{g.aiScore} <span className="text-[11px] font-normal" style={{ color: "var(--muted)" }}>{g.aiLabel}</span></td>
                  ))}
                </tr>
              </tbody>
            </table>
          </Card>

          <Card className="overflow-x-auto">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Khả năng theo tác vụ AI</h2>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Đánh giá dựa trên VRAM/băng thông/tính toán — không phải benchmark.</p>
            </div>
            <table className="w-full min-w-[720px] text-[13px]">
              <tbody>
                {AI_TASK_KEYS.map((k) => (
                  <tr key={k} className="border-b last:border-0">
                    <td className="w-[180px] px-4 py-2" style={{ color: "var(--muted)" }}>{AI_TASK_LABELS[k]}</td>
                    {selected.map((g) => {
                      const t = g.aiTasks[k];
                      return (
                        <td key={g.slug} className="px-4 py-2">
                          {t ? <Badge tone={LEVEL_TONE[t.level] ?? "neutral"}>{LEVEL_LABEL[t.level] ?? t.level}</Badge> : <span style={{ color: "var(--muted)" }}>Chưa đủ dữ liệu</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* Picker modal */}
      {pickerOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16" onClick={() => setPickerOpen(false)}>
          <Card className="w-full max-w-lg p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Chọn GPU để so sánh ({picked.length}/4)</h3>
              <button type="button" onClick={() => setPickerOpen(false)} aria-label="Đóng"><X className="size-4" /></button>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm GPU…" className="h-10 w-full rounded-lg border pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]" style={{ background: "var(--surface)" }} />
            </div>
            <div className="mt-3 max-h-80 overflow-y-auto">
              {candidates.map((g) => (
                <button key={g.slug} type="button" onClick={() => add(g.slug)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-[13px] transition hover:bg-[var(--surface-2)]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{g.name}</span>
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>{BRAND_LABEL[g.brand]} · {g.vramGb}GB · {g.priceNew ? fmtShortVnd(g.priceNew) : "Chưa có giá"}</span>
                  </span>
                  <Plus className="size-4 shrink-0" style={{ color: "var(--accent)" }} />
                </button>
              ))}
              {candidates.length === 0 ? <p className="py-6 text-center text-[13px]" style={{ color: "var(--muted)" }}>Không tìm thấy GPU phù hợp</p> : null}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
