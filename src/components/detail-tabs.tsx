"use client";

import { useState } from "react";
import Link from "next/link";
import { Cpu, Sparkles, Clock3, Store, ExternalLink, Info, CheckCircle2, AlertTriangle, XCircle, HelpCircle } from "lucide-react";
import { Badge, Card, EmptyState, fmtShortVnd, fmtVnd, fmtNum, fmtDate, fmtDateTime, BRAND_LABEL, SEGMENT_LABEL } from "@/components/ui";
import { AI_TASK_LABELS } from "@/lib/ai";
import { USAGE_LABELS, VERDICT_LABELS, HORIZON_LABELS, SCENARIO_LABELS, type UsageKey, type Horizon, type Verdict, type Scenario } from "@/lib/forecast";
import { cn } from "@/lib/utils";
import { GpuImage } from "@/components/gpu-image";

interface TabGpu {
  slug: string; name: string; brand: string; family: string; series: string; segment: string;
  architecture: string | null; launchDate: string | null; processNm: string | null;
  cudaCores: number | null; streamProcessors: number | null; xeCores: number | null;
  tensorCores: number | null; rtCores: number | null; baseClockMhz: number | null; boostClockMhz: number | null;
  fp32Tflops: number | null; fp16Tflops: number | null; bf16Tflops: number | null; fp8Tflops: number | null; int8Tops: number | null;
  tdpW: number | null; psuRecommendedW: number | null; pcie: string | null;
  supportsCuda: boolean; supportsRocm: boolean; supportsOneapi: boolean;
  cudaSupport: string | null; rocmSupport: string | null; oneapiSupport: string | null; frameworkSourceUrl: string | null;
  vramGb: number; memoryType: string | null; memoryBusBits: number | null; memoryBandwidthGbs: number | null; memoryClockMhz: number | null;
  specSourceUrl: string; specSourceName: string; specVerifiedAt: string;
  ai: {
    score: number; tier: string; label: string;
    breakdown: { vram: number; bandwidth: number; compute: number; ecosystem: number; precision: number };
    tasks: Record<string, { level: string; label: string; reason: string }>;
    notes: string[];
  };
  forecast: { cells: Record<string, Record<string, Record<string, { verdict: string; reason: string }>>>; scenarios: Record<string, string>; assumptions: string[]; limitations: string[]; factors: { label: string; value: string }[] };
  history: { date: string; median: number; min: number; max: number; count: number }[];
  listings: {
    id: number; retailerName: string; retailerSlug: string; retailerWebsite: string; rawTitle: string; url: string; imageUrl: string | null;
    priceSale: number | null; priceList: number | null; condition: string; stockStatus: string; warrantyMonths: number | null;
    lastSeenAt: string; isCurrentOffer: boolean; priceUpdatedAt: string | null; verifiedAt: string | null; priceNote: string | null;
  }[];
  newListings: TabGpu["listings"];
  usedListings: TabGpu["listings"];
  chipset: { variantId: number; variantName: string; vramGb: number; median: number | null; sampleCount: number }[];
  priceNew: { medianPrice: number; minPrice: number; maxPrice: number; avgPrice: number; sampleCount: number; confidence: number; freshness: string; computedAt: string } | null;
  benchmarks: { modelSlug: string; quant: string | null; contextLength: number | null; backend: string | null; tokensPerSec: number; config: string | null; sourceUrl: string; measuredAt: string | null }[];
  priceUsed: { medianPrice: number; minPrice: number; maxPrice: number; avgPrice: number; sampleCount: number; confidence: number; freshness: string; computedAt: string } | null;
  pricePerGb: number | null;
}

const TABS = [
  { key: "specs", label: "Thông số kỹ thuật", icon: Cpu },
  { key: "ai", label: "Khả năng AI", icon: Sparkles },
  { key: "forecast", label: "Giá trị tương lai", icon: Clock3 },
  { key: "listings", label: "Nơi bán", icon: Store },
  { key: "history", label: "Lịch sử giá", icon: Clock3 },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const LEVEL_TONE: Record<string, "ok" | "accent" | "warn" | "danger" | "neutral"> = {
  tot: "ok", kha: "accent", co_gioi_han: "warn", khong_kha_thi: "danger", chua_du_du_lieu: "neutral",
};

const VERDICT_TONE: Record<Verdict, "ok" | "accent" | "warn" | "danger" | "neutral"> = {
  very_fit: "ok", fit: "accent", limited: "warn", not_recommended: "danger", insufficient_data: "neutral",
};

const VERDICT_ICON: Record<Verdict, React.ReactNode> = {
  very_fit: <CheckCircle2 className="size-3.5" />, fit: <CheckCircle2 className="size-3.5" />, limited: <AlertTriangle className="size-3.5" />,
  not_recommended: <XCircle className="size-3.5" />, insufficient_data: <HelpCircle className="size-3.5" />,
};

export function DetailTabs({ gpu, historyChart }: { gpu: TabGpu; historyChart: React.ReactNode }) {
  const [tab, setTab] = useState<TabKey>("specs");

  return (
    <div>
      <div className="flex gap-1 overflow-x-auto border-b pb-px" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn("inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition-colors", tab === t.key ? "border-[var(--accent)] text-[var(--text)]" : "border-transparent text-[var(--muted)] hover:text-[var(--text)]")}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="pt-5">
        {tab === "specs" ? <SpecsTab gpu={gpu} /> : null}
        {tab === "ai" ? <AiTab gpu={gpu} /> : null}
        {tab === "forecast" ? <ForecastTab gpu={gpu} /> : null}
        {tab === "listings" ? <ListingsTab gpu={gpu} /> : null}
        {tab === "history" ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <div>{historyChart}</div>
            <Card className="p-4">
              <h3 className="text-sm font-semibold">Cách chúng tôi ghi nhận</h3>
              <ul className="mt-2 space-y-2 text-[12px]" style={{ color: "var(--muted)" }}>
                <li>• Chỉ ghi điểm đo thực tế mỗi lần collector chạy (1 điểm/ngày/nhà bán).</li>
                <li>• Không nội suy, không tạo lịch sử giả.</li>
                <li>• Mỗi ngày lấy median của các nhà bán có giá còn hàng.</li>
                <li>• Không dùng giá hết hàng hoặc giá “liên hệ”.</li>
                <li>• Nếu chỉ có 1 điểm: hiển thị giá hôm nay và ghi “đang thu thập lịch sử”.</li>
              </ul>
              <Link href="/sources" className="mt-4 inline-flex text-[13px] font-medium hover:underline" style={{ color: "var(--accent)" }}>Xem nguồn & phương pháp →</Link>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------- Specs ---------------- */
function SpecsTab({ gpu }: { gpu: TabGpu }) {
  const shaderLabel = gpu.brand === "nvidia" ? "CUDA Cores" : gpu.brand === "amd" ? "Stream Processors" : "Xe Cores";
  const shaderVal = gpu.brand === "nvidia" ? gpu.cudaCores : gpu.brand === "amd" ? gpu.streamProcessors : gpu.xeCores;
  const rows: { label: string; value: string; hint?: string }[] = [
    { label: "Tên chipset", value: `${gpu.family} ${gpu.name.replace(/ \d+GB$/, "")}`.trim(), hint: "Đây là chipset chuẩn hoá; card của từng hãng (ASUS, MSI…) có thể khác tản nhiệt/xung nhịp." },
    { label: "Hãng", value: BRAND_LABEL[gpu.brand] ?? gpu.brand },
    { label: "Series", value: gpu.series },
    { label: "Phân khúc", value: SEGMENT_LABEL[gpu.segment] ?? gpu.segment },
    { label: "Kiến trúc", value: gpu.architecture ?? "Chưa có dữ liệu" },
    { label: "Ngày ra mắt", value: fmtDate(gpu.launchDate) },
    { label: "Tiến trình sản xuất", value: gpu.processNm ?? "Chưa có dữ liệu" },
    { label: "VRAM", value: `${gpu.vramGb} GB` },
    { label: "Loại bộ nhớ", value: gpu.memoryType ?? "Chưa có dữ liệu" },
    { label: "Memory Bus", value: gpu.memoryBusBits ? `${gpu.memoryBusBits}-bit` : "Chưa có dữ liệu" },
    { label: "Băng thông bộ nhớ", value: gpu.memoryBandwidthGbs ? `${gpu.memoryBandwidthGbs} GB/s` : "Chưa có dữ liệu" },
    { label: shaderLabel, value: shaderVal ? fmtNum(shaderVal) : "Chưa có dữ liệu", hint: gpu.brand === "nvidia" ? "Không so sánh trực tiếp số CUDA Core với Stream Processor hay Xe Core để kết luận hiệu năng." : undefined },
    { label: "Tensor Cores / AI Accelerators", value: gpu.tensorCores ? fmtNum(gpu.tensorCores) : "Chưa có dữ liệu" },
    { label: "RT Cores / Ray Accelerators", value: gpu.rtCores ? fmtNum(gpu.rtCores) : "Chưa có dữ liệu" },
    { label: "Base Clock", value: gpu.baseClockMhz ? `${gpu.baseClockMhz} MHz` : "Chưa có dữ liệu" },
    { label: "Boost Clock", value: gpu.boostClockMhz ? `${gpu.boostClockMhz} MHz` : "Chưa có dữ liệu" },
    { label: "FP32 (Single Precision)", value: gpu.fp32Tflops ? `${fmtNum(gpu.fp32Tflops, 2)} TFLOPS` : "Chưa có dữ liệu" },
    { label: "FP16 / BF16", value: gpu.fp16Tflops ? `${fmtNum(gpu.fp16Tflops, 2)} TFLOPS` : "Chưa có dữ liệu", hint: "FP16 vector (không phải Tensor/Matrix). BF16 cùng độ chính xác 16-bit nếu không có số riêng." },
    { label: "FP8", value: gpu.fp8Tflops ? `${fmtNum(gpu.fp8Tflops, 2)} TFLOPS` : "Chưa có dữ liệu" },
    { label: "INT8 (AI TOPS)", value: gpu.int8Tops ? `${fmtNum(gpu.int8Tops, 1)} TOPS` : "Chưa có dữ liệu" },
    { label: "Tiêu thụ điện (TDP)", value: gpu.tdpW ? `${gpu.tdpW} W` : "Chưa có dữ liệu" },
    { label: "Nguồn đề xuất", value: gpu.psuRecommendedW ? `${gpu.psuRecommendedW} W` : "Chưa có dữ liệu" },
    { label: "PCIe", value: gpu.pcie ?? "Chưa có dữ liệu" },
    { label: "Hỗ trợ framework", value: [fmtSupport("CUDA", gpu.cudaSupport, gpu.supportsCuda), fmtSupport("ROCm", gpu.rocmSupport, gpu.supportsRocm), fmtSupport("oneAPI", gpu.oneapiSupport, gpu.supportsOneapi)].join(" · "), hint: "Phân biệt: chính thức (official) / cộng đồng (community) / không hỗ trợ (none) / chưa xác minh (unverified). Nguồn: tài liệu CUDA, ROCm, oneAPI của hãng." },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card className="overflow-hidden">
        <div className="border-b px-4 py-3">
          <h3 className="text-sm font-semibold">Thông số tham chiếu của chipset</h3>
          <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>Thông số chuẩn của GPU; phiên bản thương mại từng hãng có thể khác xung nhịp và tản nhiệt.</p>
        </div>
        <dl className="divide-y">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[1fr_1.2fr] gap-3 px-4 py-2.5 text-[13px]">
              <dt className="flex items-center gap-1" style={{ color: "var(--muted)" }}>
                {r.label}
                {r.hint ? <span title={r.hint}><Info className="size-3 cursor-help opacity-60" /></span> : null}
              </dt>
              <dd className="font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="space-y-4">
        <Card className="p-4">
          <h3 className="text-sm font-semibold">Nguồn thông số</h3>
          <p className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>{gpu.specSourceName}</p>
          <a href={gpu.specSourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1 break-all text-[12px] hover:underline" style={{ color: "var(--accent)" }}>
            {gpu.specSourceUrl} <ExternalLink className="size-3 shrink-0" />
          </a>
          <p className="mt-2 text-[11px]" style={{ color: "var(--muted)" }}>Xác minh: {fmtDateTime(gpu.specVerifiedAt)}</p>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-semibold">Phân biệt thông số</h3>
          <ul className="mt-2 space-y-2 text-[12px]" style={{ color: "var(--muted)" }}>
            <li>• <strong style={{ color: "var(--text)" }}>Chipset</strong> là GPU tham chiếu (VD GeForce RTX 4060 Ti).</li>
            <li>• <strong style={{ color: "var(--text)" }}>Phiên bản thương mại</strong> là cấu hình bán ra: {gpu.name} — có thể khác bản khác ở VRAM, xung nhịp, tản nhiệt.</li>
            <li>• Không so sánh trực tiếp CUDA Cores với Stream Processors hay Xe Cores để kết luận hiệu năng.</li>
            <li>• Giá trị trống hiển thị “Chưa có dữ liệu” — không suy diễn.</li>
          </ul>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-semibold">Biến thể cùng chipset</h3>
          {gpu.chipset.length > 1 ? (
            <ul className="mt-2 space-y-2 text-[13px]">
              {gpu.chipset.map((c) => (
                <li key={c.variantId} className="flex items-center justify-between gap-2">
                  <span className={c.variantId === gpu.chipset.find((x) => x.variantName === gpu.name)?.variantId ? "font-semibold" : ""}>{c.variantName}</span>
                  <span className="font-mono-num text-[12px]" style={{ color: "var(--muted)" }}>{c.median ? fmtShortVnd(c.median) : "Chưa có giá"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>Chipset này chỉ có một phiên bản VRAM trong danh mục desktop.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- AI ---------------- */
function AiTab({ gpu }: { gpu: TabGpu }) {
  const tasks = Object.entries(gpu.ai.tasks);
  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <div className="space-y-4">
        <Card className="p-4">
          <div className="text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Điểm AI</div>
          <div className="mt-1 flex items-end gap-2">
            <span className="font-mono-num text-5xl font-semibold" style={{ color: "var(--accent)" }}>{gpu.ai.score}</span>
            <span className="pb-1.5 text-sm" style={{ color: "var(--muted)" }}>/100</span>
          </div>
          <div className="mt-1 text-[13px] font-medium">{gpu.ai.label}</div>
          <div className="mt-4 space-y-2">
            {[
              ["VRAM (35%)", gpu.ai.breakdown.vram],
              ["Băng thông (25%)", gpu.ai.breakdown.bandwidth],
              ["Tính toán (20%)", gpu.ai.breakdown.compute],
              ["Hệ sinh thái (10%)", gpu.ai.breakdown.ecosystem],
              ["Precision (10%)", gpu.ai.breakdown.precision],
            ].map(([label, val]) => (
              <div key={label as string}>
                <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--muted)" }}>
                  <span>{label}</span><span className="font-mono-num">{val}</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
                  <div className="h-full rounded-full" style={{ width: `${val}%`, background: "var(--accent)" }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
            Công thức minh bạch: 0.35×VRAM + 0.25×băng thông + 0.20×FP16 + 0.10×hệ sinh thái + 0.10×precision. Không so sánh trực tiếp số lõi giữa các hãng.
          </p>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm font-semibold">Điều kiện thực tế</h3>
          <ul className="mt-2 space-y-1.5 text-[12px]">
            <SRow label="VRAM" value={`${gpu.vramGb} GB`} />
            <SRow label="Băng thông" value={gpu.memoryBandwidthGbs ? `${gpu.memoryBandwidthGbs} GB/s` : "Chưa có dữ liệu"} />
            <SRow label="FP16" value={gpu.fp16Tflops ? `${gpu.fp16Tflops} TFLOPS` : "Chưa có dữ liệu"} />
            <SRow label="FP8" value={gpu.fp8Tflops ? `${gpu.fp8Tflops} TFLOPS` : "Chưa có dữ liệu"} />
            <SRow label="Backend" value={[gpu.supportsCuda ? "CUDA" : null, gpu.supportsRocm ? "ROCm" : null, gpu.supportsOneapi ? "oneAPI" : null].filter(Boolean).join(" / ") || "Vulkan"} />
          </ul>
          {gpu.ai.notes.map((n, i) => (
            <p key={i} className="mt-3 text-[12px] leading-relaxed" style={{ color: "var(--warn)" }}>• {n}</p>
          ))}
        </Card>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold">GPU này chạy được AI nào?</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tasks.map(([key, t]) => (
            <Card key={key} className="p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold">{AI_TASK_LABELS[key] ?? key}</span>
                <Badge tone={LEVEL_TONE[t.level] ?? "neutral"}>{verdictLabel(t.level)}</Badge>
              </div>
              <p className="mt-2 text-[12px] leading-relaxed" style={{ color: "var(--muted)" }}>{t.reason}</p>
            </Card>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[12px]" style={{ color: "var(--muted)" }}>
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Đánh giá dựa trên VRAM, băng thông, tính toán và hệ sinh thái phần mềm — không phải benchmark đo thực tế.
            Chúng tôi chỉ hiển thị tốc độ tokens/second khi có benchmark đáng tin cậy kèm cấu hình test (hiện có: <Link href="/sources" className="underline">chưa có</Link>).
            Hãy dùng <Link href={`/vram?gpu=${gpu.slug}`} className="underline" style={{ color: "var(--accent)" }}>công cụ tính VRAM</Link> để kiểm tra model cụ thể.
          </span>
        </div>
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold">Benchmark tokens/s (đã xác minh)</h3>
          {gpu.benchmarks.length === 0 ? (
            <div className="rounded-lg border px-3 py-2.5 text-[12px]" style={{ color: "var(--muted)" }}>
              Chưa có benchmark xác minh cho GPU này (cần: GPU cụ thể, model, quantization, context, backend, cấu hình đo, URL nguồn, thời gian đo). Chúng tôi không tự tạo số liệu tốc độ.
            </div>
          ) : (
            <ul className="space-y-1 text-[12px]">
              {gpu.benchmarks.map((b, i) => <li key={i}>{b.modelSlug} · {b.quant} · ctx {b.contextLength} · {b.backend}: <strong>{b.tokensPerSec} tok/s</strong> <a href={b.sourceUrl} className="underline" target="_blank" rel="noopener noreferrer nofollow">nguồn</a></li>)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function verdictLabel(level: string): string {
  return { tot: "Tốt", kha: "Khả thi tốt", co_gioi_han: "Có giới hạn", khong_kha_thi: "Không khả thi", chua_du_du_lieu: "Chưa đủ dữ liệu" }[level] ?? level;
}

function SRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span style={{ color: "var(--muted)" }}>{label}</span>
      <span className="font-mono-num font-medium">{value}</span>
    </li>
  );
}

/* ---------------- Forecast ---------------- */
function ForecastTab({ gpu }: { gpu: TabGpu }) {
  const usages = Object.keys(gpu.forecast.cells) as UsageKey[];
  const horizons: Horizon[] = [1, 3, 5];
  const scenarios: Scenario[] = ["optimistic", "base", "conservative"];
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="text-sm font-semibold">Ba kịch bản dự báo</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {scenarios.map((sc) => (
            <div key={sc} className="rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
              <div className="text-[12px] font-semibold">{SCENARIO_LABELS[sc]}</div>
              <p className="mt-1 text-[11px] leading-snug" style={{ color: "var(--muted)" }}>{gpu.forecast.scenarios[sc]}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card className="overflow-x-auto">
        <div className="border-b px-4 py-3">
          <h3 className="text-sm font-semibold">Đánh giá giá trị sử dụng trong tương lai (1 / 3 / 5 năm)</h3>
          <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>
            Đây là <strong>dự báo theo kịch bản</strong> — không phải sự thật chắc chắn, không gắn tỷ lệ tin cậy %. Mỗi ô hiển thị mức phù hợp và lý do rút gọn.
          </p>
        </div>
        <table className="w-full min-w-[900px] text-[13px]">
          <thead>
            <tr className="border-b text-left">
              <th className="px-4 py-2.5 text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Nhu cầu</th>
              {horizons.map((h) => (
                <th key={h} className="px-4 py-2.5 text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>{HORIZON_LABELS[h]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {usages.map((u) => (
              <tr key={u} className="border-b last:border-0">
                <td className="px-4 py-3 align-top font-medium">{USAGE_LABELS[u]}</td>
                {horizons.map((h) => {
                  const cellSet = gpu.forecast.cells[u]?.[String(h) as unknown as Horizon] ?? gpu.forecast.cells[u]?.[h];
                  if (!cellSet) return <td key={h} className="px-4 py-3">—</td>;
                  return (
                    <td key={h} className="px-4 py-2 align-top">
                      <div className="space-y-1">
                        {scenarios.map((sc) => {
                          const cell = (cellSet as Record<string, { verdict: string; reason: string }>)[sc];
                          if (!cell) return null;
                          const v = cell.verdict as Verdict;
                          return (
                            <div key={sc} className="flex items-start gap-1.5">
                              <span className="mt-0.5 shrink-0" style={{ color: toneColor(v) }}>{VERDICT_ICON[v]}</span>
                              <div className="min-w-0">
                                <Badge tone={VERDICT_TONE[v] ?? "neutral"}>{SCENARIO_LABELS[sc]}: {VERDICT_LABELS[v]}</Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <details className="border-t px-4 py-2 text-[12px]" style={{ color: "var(--muted)" }}>
          <summary className="cursor-pointer font-medium" style={{ color: "var(--text)" }}>Lý do chi tiết từng ô (kịch bản × nhu cầu × năm)</summary>
          <div className="mt-2 space-y-3">
            {usages.map((u) => (
              <div key={u}>
                <div className="font-medium" style={{ color: "var(--text)" }}>{USAGE_LABELS[u]}</div>
                {horizons.map((h) => {
                  const cellSet = gpu.forecast.cells[u]?.[String(h) as unknown as Horizon] ?? gpu.forecast.cells[u]?.[h];
                  if (!cellSet) return null;
                  return (
                    <div key={h} className="mt-1">
                      <span className="font-medium">{HORIZON_LABELS[h]}:</span>
                      <ul className="ml-4 list-disc">
                        {scenarios.map((sc) => {
                          const cell = (cellSet as Record<string, { verdict: string; reason: string }>)[sc];
                          return cell ? <li key={sc}>{SCENARIO_LABELS[sc]}: {cell.reason}</li> : null;
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </details>
      </Card>
      <Card className="p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Info className="size-3.5" /> Giả định & hạn chế</h3>
        <ul className="mt-2 space-y-1.5 text-[12px]" style={{ color: "var(--muted)" }}>
          {gpu.forecast.assumptions.map((a, i) => <li key={i}>• {a}</li>)}
        </ul>
        <div className="mt-3 text-[12px] font-semibold">Hạn chế</div>
        <ul className="mt-1 space-y-1.5 text-[12px]" style={{ color: "var(--muted)" }}>
          {gpu.forecast.limitations.map((a, i) => <li key={i}>• {a}</li>)}
        </ul>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {gpu.forecast.factors.map((x) => (
            <Factor key={x.label} label={x.label} value={x.value} />
          ))}
        </div>
      </Card>
    </div>
  );
}

function toneColor(v: Verdict): string {
  return { very_fit: "var(--ok)", fit: "var(--accent)", limited: "var(--warn)", not_recommended: "var(--danger)", insufficient_data: "var(--muted)" }[v];
}

function Factor({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
      <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>{label}</div>
      <div className="mt-1 text-[13px] font-medium">{value}</div>
    </div>
  );
}

/* ---------------- Listings ---------------- */
function ListingsTab({ gpu }: { gpu: TabGpu }) {
  const newL = gpu.newListings;
  const usedL = gpu.usedListings;
  const priced = [...newL].filter((l) => l.isCurrentOffer && l.priceSale != null).sort((a, b) => (a.priceSale ?? 0) - (b.priceSale ?? 0));
  const minPrice = priced[0]?.priceSale ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-1 text-sm font-semibold">Nơi bán — hàng mới ({newL.length})</h3>
        <p className="mb-3 text-[12px]" style={{ color: "var(--muted)" }}>Giá và tồn kho do nhà bán công bố tại thời điểm ghi nhận. Chỉ hiển thị giá bán lẻ đủ điều kiện; kiểm tra lại tại cửa hàng trước khi mua.</p>
        {newL.length === 0 ? (
          <EmptyState title="Chưa có nơi bán được ghi nhận" desc="Collector chưa tìm thấy sản phẩm nào khớp với phiên bản này ở các nhà bán đã khảo sát." />
        ) : (
          <ListingTable listings={newL} minPrice={minPrice} />
        )}
      </div>
      {usedL.length > 0 ? (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Hàng cũ / tân trang ({usedL.length})</h3>
          <p className="mb-3 text-[12px]" style={{ color: "var(--muted)" }}>Tách riêng khỏi giá hàng mới — không trộn lẫn.</p>
          <ListingTable listings={usedL} minPrice={null} />
        </div>
      ) : null}
    </div>
  );
}

function ListingTable({ listings, minPrice }: { listings: TabGpu["listings"]; minPrice: number | null }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead>
          <tr className="border-b text-left">
            {["Nhà bán lẻ", "Sản phẩm", "Giá bán", "Giá niêm yết", "Tình trạng", "Bảo hành", "Ghi nhận giá (VN)", ""].map((h) => (
              <th key={h} className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {listings.map((l) => (
            <tr key={l.id} className="border-b last:border-0">
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md" style={{ background: "var(--surface-2)" }}>
                    <GpuImage src={l.imageUrl} alt={l.rawTitle} className="size-full object-contain" compact />
                  </div>
                  <span className="font-medium">{l.retailerName}</span>
                </div>
              </td>
              <td className="max-w-[280px] px-3 py-2.5">
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="line-clamp-2 hover:underline">{l.rawTitle}</a>
                {l.priceNote ? <div className="mt-0.5 text-[11px]" style={{ color: "var(--warn)" }}>{l.priceNote}</div> : null}
              </td>
              <td className="px-3 py-2.5">
                <div className="font-mono-num font-semibold">{l.isCurrentOffer && l.priceSale ? fmtVnd(l.priceSale) : "Chưa có giá hợp lệ"}</div>
                {l.isCurrentOffer && minPrice != null && l.priceSale === minPrice ? <Badge tone="ok">Rẻ nhất</Badge> : null}
              </td>
              <td className="px-3 py-2.5 font-mono-num" style={{ color: "var(--muted)" }}>{l.isCurrentOffer && l.priceList ? fmtVnd(l.priceList) : "—"}</td>
              <td className="px-3 py-2.5">
                {l.stockStatus === "out_of_stock" ? <Badge tone="danger">Hết hàng</Badge> : l.stockStatus === "in_stock" ? <Badge tone="ok">Báo còn hàng</Badge> : l.stockStatus === "preorder" ? <Badge tone="warn">Đặt trước</Badge> : <Badge tone="neutral">Chưa rõ</Badge>}
              </td>
              <td className="px-3 py-2.5">{l.warrantyMonths ? `${l.warrantyMonths} tháng` : "—"}</td>
              <td className="px-3 py-2.5 text-[12px]" style={{ color: "var(--muted)" }}>{l.priceUpdatedAt ? fmtDateTime(l.priceUpdatedAt) : "—"}</td>
              <td className="px-3 py-2.5">
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-[12px] font-medium hover:underline" style={{ color: "var(--accent)" }}>
                  Xem <ExternalLink className="size-3" />
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function fmtSupport(name: string, status: string | null, legacyBool?: boolean): string {
  const s = status ?? (legacyBool ? "official" : "unverified");
  return `${name}: ${s === "official" ? "chính thức" : s === "community" ? "cộng đồng" : s === "none" ? "không hỗ trợ" : "chưa xác minh"}`;
}
