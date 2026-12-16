"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Sparkles, Search, ArrowDown, ArrowUp, Info, Calculator, ExternalLink } from "lucide-react";
import { Badge, Card, EmptyState, fmtShortVnd, BRAND_LABEL, SEGMENT_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { AI_TASK_KEYS, AI_TASK_LABELS } from "@/lib/ai";
import { cn } from "@/lib/utils";

export interface AiGpuDatum {
  slug: string; name: string; brand: string; segment: string; series: string; vramGb: number;
  memoryBandwidthGbs: number | null; fp16Tflops: number | null; fp8Tflops: number | null; tdpW: number | null;
  architecture: string | null; imageUrl: string | null;
  ai: {
    score: number; tier: string; label: string;
    breakdown: { vram: number; bandwidth: number; compute: number; ecosystem: number; precision: number };
    tasks: Record<string, { level: string; label: string; reason: string }>;
    notes: string[];
  };
  priceNew: number | null; sampleCount: number; pricePerGb: number | null; launchDate: string | null;
}

const LEVEL_LABEL: Record<string, string> = { tot: "Tốt", kha: "Tốt", co_gioi_han: "Giới hạn", khong_kha_thi: "Không", chua_du_du_lieu: "Chưa đủ" };
const LEVEL_TONE: Record<string, "ok" | "warn" | "danger" | "neutral"> = { tot: "ok", kha: "ok", co_gioi_han: "warn", khong_kha_thi: "danger", chua_du_du_lieu: "neutral" };
const TIER_LABEL: Record<string, string> = { flagship: "Rất mạnh", strong: "Mạnh", mid: "Khá", entry: "Cơ bản", limited: "Hạn chế" };

const TASK_INFO: Record<string, string> = {
  llm: "Chạy mô hình ngôn ngữ lớn local (llama.cpp/Ollama/LM Studio/vLLM).",
  ollama: "Ollama — chạy LLM bằng backend tối ưu theo phần cứng.",
  lmstudio: "LM Studio — GUI chạy GGUF local.",
  llamacpp: "llama.cpp — engine suy luận phổ biến nhất cho GPU tiêu dùng.",
  comfyui: "ComfyUI — giao diện workflow sinh ảnh/video AI.",
  stablediffusion: "Stable Diffusion (SD1.5/SDXL).",
  flux: "FLUX.1 (dev/schnell) — mô hình sinh ảnh 12B.",
  image_gen: "Tạo ảnh AI tổng quát.",
  video_gen: "Tạo video AI (Wan, Mochi, LTX…).",
  whisper: "Whisper — nhận dạng giọng nói.",
  lora: "Fine-tune LoRA (16-bit).",
  qlora: "QLoRA — fine-tune tiết kiệm VRAM.",
  pytorch: "PyTorch — framework nền tảng.",
  ai_coding: "Trợ lý lập trình AI local (Continue/Cline/Roo với model 7–14B).",
};

type SortKey = "score" | "value" | "vram" | "bandwidth" | "price";

export function AiClient({ data }: { data: AiGpuDatum[] }) {
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("all");
  const [segment, setSegment] = useState("priced");
  const [vramMin, setVramMin] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);
  const [task, setTask] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("score");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const list = data.filter((g) => {
      if (ql && !`${g.name} ${g.series} ${g.architecture ?? ""}`.toLowerCase().includes(ql)) return false;
      if (brand !== "all" && g.brand !== brand) return false;
      if (segment === "priced" && g.priceNew == null) return false;
      if (segment !== "priced" && segment !== "all" && g.segment !== segment) return false;
      if (vramMin > 0 && g.vramGb < vramMin) return false;
      if (maxPrice > 0 && (g.priceNew == null || g.priceNew > maxPrice)) return false;
      if (task !== "all") {
        const t = g.ai.tasks[task];
        if (!t || (t.level !== "tot" && t.level !== "kha")) return false;
      }
      return true;
    });
    const mul = dir === "asc" ? 1 : -1;
    const val = (g: AiGpuDatum) => {
      switch (sort) {
        case "score": return g.ai.score;
        case "value": return g.priceNew ? g.ai.score / (g.priceNew / 1_000_000) : null;
        case "vram": return g.vramGb;
        case "bandwidth": return g.memoryBandwidthGbs;
        case "price": return g.priceNew;
      }
    };
    return [...list].sort((a, b) => {
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va - vb) * mul;
    });
  }, [data, q, brand, segment, vramMin, maxPrice, task, sort, dir]);

  const top = filtered.slice(0, 3);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <div className="mb-2 flex items-center gap-2">
          <Badge tone="accent"><Sparkles className="size-3" /> Đánh giá khả năng AI</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">GPU này chạy được AI nào?</h1>
        <p className="mt-2 max-w-3xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Đánh giá từng GPU cho LLM local, sinh ảnh (Stable Diffusion, FLUX), Whisper, fine-tune LoRA/QLoRA và AI Coding.
          Điểm AI tính minh bạch từ VRAM (35%), băng thông bộ nhớ (25%), hiệu năng tính toán FP16 (20%), hệ sinh thái phần mềm (10%) và hỗ trợ precision (10%).
          Không có tốc độ tokens/second nào được bịa — chúng tôi chỉ hiển thị tốc độ khi có benchmark đáng tin cậy kèm cấu hình thử nghiệm.
        </p>
      </div>

      {/* Formula explainer */}
      <Card className="mb-6 grid gap-4 p-4 md:grid-cols-5">
        {[
          { k: "VRAM 35%", d: "8GB=30 → 24GB=90 → 32GB=100 điểm" },
          { k: "Băng thông 25%", d: "500GB/s=55 → 1TB/s=90 → 1.8TB/s=100" },
          { k: "FP16 20%", d: "30T=50 → 80T=80 → 150T+=100" },
          { k: "Hệ sinh thái 10%", d: "CUDA 100 · ROCm 60 · oneAPI 50" },
          { k: "Precision 10%", d: "Có FP8 100 · chỉ FP16 75" },
        ].map((x) => (
          <div key={x.k} className="rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
            <div className="text-[12px] font-semibold">{x.k}</div>
            <div className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>{x.d}</div>
          </div>
        ))}
      </Card>

      {/* Filters */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Tìm GPU cho AI, ví dụ: RTX 4060 Ti 16GB, RX 9070 XT…" className="h-10 w-full rounded-lg border pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]" style={{ background: "var(--surface)" }} aria-label="Tìm GPU" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={brand} onChange={(e) => setBrand(e.target.value)} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Hãng">
            <option value="all">Mọi hãng</option>
            <option value="nvidia">NVIDIA</option>
            <option value="amd">AMD</option>
            <option value="intel">Intel</option>
          </select>
          <select value={segment} onChange={(e) => setSegment(e.target.value)} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Phân khúc">
            <option value="priced">Có giá thị trường</option>
            <option value="all">Tất cả phân khúc</option>
            <option value="gaming">Gaming</option>
            <option value="workstation">Workstation</option>
            <option value="datacenter">Data Center</option>
          </select>
          <select value={vramMin} onChange={(e) => setVramMin(Number(e.target.value))} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="VRAM tối thiểu">
            <option value={0}>VRAM: tất cả</option>
            <option value={8}>≥ 8GB</option>
            <option value={12}>≥ 12GB</option>
            <option value={16}>≥ 16GB</option>
            <option value={24}>≥ 24GB</option>
          </select>
          <select value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Ngân sách">
            <option value={0}>Giá: tất cả</option>
            <option value={10_000_000}>≤ 10 tr</option>
            <option value={15_000_000}>≤ 15 tr</option>
            <option value={20_000_000}>≤ 20 tr</option>
            <option value={30_000_000}>≤ 30 tr</option>
            <option value={50_000_000}>≤ 50 tr</option>
          </select>
          <select value={task} onChange={(e) => setTask(e.target.value)} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Tác vụ">
            <option value="all">Tác vụ: tất cả</option>
            {AI_TASK_KEYS.map((k) => <option key={k} value={k}>{AI_TASK_LABELS[k]}</option>)}
          </select>
          <select value={`${sort}:${dir}`} onChange={(e) => { const [s, d] = e.target.value.split(":"); setSort(s as SortKey); setDir(d as "asc" | "desc"); }} className="h-9 rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Sắp xếp">
            <option value="score:desc">Điểm AI cao nhất</option>
            <option value="value:desc">Điểm AI / giá tốt nhất</option>
            <option value="vram:desc">VRAM lớn nhất</option>
            <option value="bandwidth:desc">Băng thông cao nhất</option>
            <option value="price:asc">Giá thấp nhất</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Search className="size-5" />} title="Không có GPU phù hợp" desc="Nới rộng bộ lọc hoặc chọn tác vụ khác." />
      ) : (
        <>
          {/* Top 3 cards */}
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            {top.map((g, i) => (
              <Card key={g.slug} className="relative overflow-hidden p-4">
                <div className="absolute right-3 top-3 font-mono-num text-4xl font-bold opacity-10">#{i + 1}</div>
                <div className="flex items-center gap-2">
                  <Badge tone={g.brand === "nvidia" ? "ok" : g.brand === "amd" ? "danger" : "info"}>{BRAND_LABEL[g.brand]}</Badge>
                  <Badge tone="accent">{g.ai.score} điểm</Badge>
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>{TIER_LABEL[g.ai.tier]}</span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="grid size-16 shrink-0 place-items-center rounded-lg p-1.5" style={{ background: "var(--surface-2)" }}>
                    <GpuImage src={g.imageUrl} alt={g.name} className="size-full object-contain" compact />
                  </div>
                  <div className="min-w-0">
                    <Link href={`/gpus/${g.slug}`} className="block truncate text-[15px] font-semibold hover:underline">{g.name}</Link>
                    <div className="text-[12px]" style={{ color: "var(--muted)" }}>{g.vramGb}GB · {g.memoryBandwidthGbs ? `${g.memoryBandwidthGbs} GB/s` : "—"}</div>
                    <div className="font-mono-num mt-1 text-[13px] font-semibold">{g.priceNew ? fmtShortVnd(g.priceNew) : "Chưa có giá"}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {["llm", "flux", "lora", "whisper"].map((k) => {
                    const t = g.ai.tasks[k];
                    return t ? <Badge key={k} tone={LEVEL_TONE[t.level]}>{AI_TASK_LABELS[k]}: {LEVEL_LABEL[t.level]}</Badge> : null;
                  })}
                </div>
                <div className="mt-3 flex gap-2">
                  <Link href={`/gpus/${g.slug}`} className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border text-[12px] font-medium">Chi tiết</Link>
                  <Link href={`/vram?gpu=${g.slug}`} className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg text-[12px] font-semibold text-[#04110f]" style={{ background: "var(--accent)" }}><Calculator className="size-3" /> Tính VRAM</Link>
                </div>
              </Card>
            ))}
          </div>

          {/* Table */}
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-[13px]">
              <thead>
                <tr className="border-b">
                  <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>GPU</th>
                  <th className="px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Điểm AI</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>VRAM</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Băng thông</th>
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>FP16</th>
                  {AI_TASK_KEYS.slice(0, 8).map((k) => (
                    <th key={k} className="whitespace-nowrap px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }} title={TASK_INFO[k]}>
                      {AI_TASK_LABELS[k].replace(" (speech-to-text)", "").replace("Chạy ", "")}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Giá</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => (
                  <tr key={g.slug} className="border-b last:border-0 transition hover:bg-[var(--surface-2)]">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="grid size-10 shrink-0 place-items-center rounded-md p-1" style={{ background: "var(--surface-2)" }}>
                          <GpuImage src={g.imageUrl} alt={g.name} className="size-full object-contain" compact />
                        </div>
                        <div className="min-w-0">
                          <Link href={`/gpus/${g.slug}`} className="block truncate font-medium hover:underline">{g.name}</Link>
                          <div className="text-[11px]" style={{ color: "var(--muted)" }}>{BRAND_LABEL[g.brand]} · {g.architecture ?? "—"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="font-mono-num text-[15px] font-semibold" style={{ color: "var(--accent)" }}>{g.ai.score}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">{g.vramGb}GB</td>
                    <td className="px-3 py-2.5 text-right font-mono-num">{g.memoryBandwidthGbs ? `${g.memoryBandwidthGbs}` : "—"}</td>
                    <td className="px-3 py-2.5 text-right font-mono-num">{g.fp16Tflops ? g.fp16Tflops.toFixed(1) : "—"}</td>
                    {AI_TASK_KEYS.slice(0, 8).map((k) => {
                      const t = g.ai.tasks[k];
                      return (
                        <td key={k} className="px-2 py-2.5 text-center">
                          {t ? <span title={t.reason}><Badge tone={LEVEL_TONE[t.level]}>{LEVEL_LABEL[t.level]}</Badge></span> : <span style={{ color: "var(--muted)" }}>—</span>}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-right">
                      {g.priceNew ? (
                        <div>
                          <div className="font-mono-num font-semibold">{fmtShortVnd(g.priceNew)}</div>
                          <div className="text-[10px]" style={{ color: "var(--muted)" }}>{g.sampleCount} nguồn</div>
                        </div>
                      ) : <span style={{ color: "var(--muted)" }}>Chưa có dữ liệu</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 flex items-start gap-1.5 text-[12px]" style={{ color: "var(--muted)" }}>
            <Info className="mt-0.5 size-3.5 shrink-0" /> Bảng đánh giá dựa trên dung lượng VRAM, băng thông, tính toán và hệ sinh thái — không phải kết quả benchmark đo thực tế.
            Dùng <Link href="/vram" className="underline" style={{ color: "var(--accent)" }}>công cụ tính VRAM</Link> để kiểm tra một model cụ thể (quant, context, batch, số GPU).
          </p>
        </>
      )}
    </div>
  );
}

export function ArrowDownIcon() { return <ArrowDown className="size-3" />; }
export function ArrowUpIcon() { return <ArrowUp className="size-3" />; }
void cn;
void ExternalLink;
void SEGMENT_LABEL;
