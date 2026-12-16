"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Wand2, Sparkles, Wallet, Cpu, Zap, CheckCircle2, XCircle, ArrowRight, Info, ExternalLink, RefreshCw, Gamepad2, Brain, Image as ImageIcon,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, fmtShortVnd, fmtVnd, BRAND_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { recommend, type AdvisorCandidate, type AdvisorInput, type AdvisorPick, type AdvisorResult } from "@/lib/advisor";
import { cn } from "@/lib/utils";

export interface AdvisorCandidateClient extends AdvisorCandidate { imageUrl: string | null; }
type Candidate = AdvisorCandidateClient;

const USAGE_GROUPS: { key: string; label: string; icon: React.ReactNode; hint: string }[] = [
  { key: "llm_local", label: "LLM Local", icon: <Brain className="size-3.5" />, hint: "Chạy model ngôn ngữ lớn local (Ollama, llama.cpp, LM Studio)" },
  { key: "ai_coding", label: "AI Coding", icon: <Brain className="size-3.5" />, hint: "Trợ lý lập trình AI local" },
  { key: "image_ai", label: "Tạo ảnh AI", icon: <ImageIcon className="size-3.5" />, hint: "Stable Diffusion, FLUX, ComfyUI" },
  { key: "video_ai", label: "Tạo video AI", icon: <ImageIcon className="size-3.5" />, hint: "Wan, Mochi, LTX…" },
  { key: "finetune", label: "Fine-tuning", icon: <Sparkles className="size-3.5" />, hint: "LoRA / QLoRA" },
  { key: "gaming_1080p", label: "Gaming 1080p", icon: <Gamepad2 className="size-3.5" />, hint: "" },
  { key: "gaming_1440p", label: "Gaming 1440p", icon: <Gamepad2 className="size-3.5" />, hint: "" },
  { key: "gaming_4k", label: "Gaming 4K", icon: <Gamepad2 className="size-3.5" />, hint: "" },
  { key: "render", label: "Render & dựng phim", icon: <Cpu className="size-3.5" />, hint: "Blender, DaVinci, Premiere…" },
];

const ROLE_TONE: Record<string, "accent" | "ok" | "info" | "violet" | "warn"> = {
  overall: "accent", budget: "ok", ai: "violet", longevity: "info", upgrade: "warn",
};

export function AdvisorClient({ candidates }: { candidates: Candidate[] }) {
  const [budget, setBudget] = useState<number>(15);
  const [usage, setUsage] = useState<string[]>(["llm_local"]);
  const [minVram, setMinVram] = useState<number>(0);
  const [psuW, setPsuW] = useState<number>(0);
  const [maxPower, setMaxPower] = useState<number>(0);
  const [brand, setBrand] = useState<AdvisorInput["preferredBrand"]>("any");
  const [acceptUsed, setAcceptUsed] = useState<boolean>(true);
  const [allowOverBudget, setAllowOverBudget] = useState<boolean>(false);
  const [years, setYears] = useState<1 | 3 | 5>(3);
  const [result, setResult] = useState<AdvisorResult | null>(null);

  const toggleUsage = (k: string) => setUsage((u) => (u.includes(k) ? u.filter((x) => x !== k) : [...u, k]));

  const run = () => {
    const input: AdvisorInput = {
      budget: budget * 1_000_000, usage, minVramGb: minVram || undefined,
      psuW: psuW || undefined, maxPowerW: maxPower || undefined, preferredBrand: brand,
      acceptUsed, years, allowOverBudget,
    };
    const r = recommend(input, candidates);
    setResult(r);
  };

  // Auto run on first render with defaults
  useState(() => { setTimeout(() => run(), 0); return null; });

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <Badge tone="accent"><Wand2 className="size-3" /> Công cụ tư vấn</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Tìm GPU phù hợp với bạn</h1>
        <p className="mt-2 max-w-3xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Nhập ngân sách, nhu cầu, VRAM tối thiểu, PSU và hãng yêu thích. Hệ thống đề xuất 5 lựa chọn: tốt nhất tổng thể, tiết kiệm nhất,
          tốt nhất cho AI, giá trị lâu dài và đáng nâng cấp nhất — kèm lý do, ưu/nhược điểm, giá và nơi mua.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        {/* Form */}
        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold">Thông tin nhu cầu</h2>

          <div className="mt-4">
            <label className="flex items-center justify-between text-[12px]" style={{ color: "var(--muted)" }}>
              <span className="flex items-center gap-1.5"><Wallet className="size-3.5" /> Ngân sách</span>
              <span className="font-mono-num text-sm font-semibold" style={{ color: "var(--text)" }}>{budget} triệu ₫</span>
            </label>
            <input type="range" min={2} max={120} step={1} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="mt-2 w-full accent-[var(--accent)]" aria-label="Ngân sách (triệu đồng)" />
            <input type="number" min={1} max={500} value={budget} onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))} className="mt-2 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} aria-label="Ngân sách (triệu đồng)" />
          </div>

          <div className="mt-4">
            <div className="text-[12px]" style={{ color: "var(--muted)" }}>Nhu cầu sử dụng (chọn nhiều)</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {USAGE_GROUPS.map((u) => (
                <button key={u.key} type="button" title={u.hint} onClick={() => toggleUsage(u.key)} className={cn("flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[12px] transition", usage.includes(u.key) ? "border-[var(--accent)]" : "text-[var(--muted)]")} style={usage.includes(u.key) ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                  {u.icon} {u.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>VRAM tối thiểu (GB)</label>
              <select value={minVram} onChange={(e) => setMinVram(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }}>
                <option value={0}>Không yêu cầu</option>
                <option value={6}>≥ 6GB</option>
                <option value={8}>≥ 8GB</option>
                <option value={12}>≥ 12GB</option>
                <option value={16}>≥ 16GB</option>
                <option value={24}>≥ 24GB</option>
                <option value={32}>≥ 32GB</option>
              </select>
            </div>
            <div>
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>Hãng ưu tiên</label>
              <select value={brand} onChange={(e) => setBrand(e.target.value as AdvisorInput["preferredBrand"])} className="mt-1 h-9 w-full rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }}>
                <option value="any">Không ưu tiên</option>
                <option value="nvidia">NVIDIA</option>
                <option value="amd">AMD</option>
                <option value="intel">Intel</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-[12px]" style={{ color: "var(--muted)" }}><Zap className="size-3" /> Công suất PSU (W)</label>
              <input type="number" min={0} max={2000} step={50} value={psuW || ""} onChange={(e) => setPsuW(Math.max(0, Number(e.target.value) || 0))} placeholder="VD 650" className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} />
            </div>
            <div>
              <label className="flex items-center gap-1 text-[12px]" style={{ color: "var(--muted)" }}><Zap className="size-3" /> Điện tiêu thụ tối đa (W)</label>
              <input type="number" min={0} max={1000} step={25} value={maxPower || ""} onChange={(e) => setMaxPower(Math.max(0, Number(e.target.value) || 0))} placeholder="VD 250" className="mt-1 h-9 w-full rounded-lg border px-2 text-sm" style={{ background: "var(--surface)" }} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px]" style={{ color: "var(--muted)" }}>Thời gian dự kiến sử dụng</label>
              <select value={years} onChange={(e) => setYears(Number(e.target.value) as 1 | 3 | 5)} className="mt-1 h-9 w-full rounded-lg border px-2 text-[13px]" style={{ background: "var(--surface)", color: "var(--text)" }}>
                <option value={1}>1 năm</option>
                <option value={3}>3 năm</option>
                <option value={5}>5 năm</option>
              </select>
            </div>
            <div>
              <span className="text-[12px]" style={{ color: "var(--muted)" }}>Hàng cũ</span>
              <div className="mt-1 flex h-9 items-center gap-2">
                <button type="button" onClick={() => setAcceptUsed(true)} className={cn("h-8 flex-1 rounded-lg border text-[12px]", acceptUsed ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={acceptUsed ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>Chấp nhận</button>
                <button type="button" onClick={() => setAcceptUsed(false)} className={cn("h-8 flex-1 rounded-lg border text-[12px]", !acceptUsed ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={!acceptUsed ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>Chỉ hàng mới</button>
              </div>
            </div>
          </div>
          {!acceptUsed ? <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>Chú ý: hiện chỉ hàng mới có giá thị trường nên đề xuất chỉ lấy hàng mới.</p> : null}

          <label className="mt-3 flex items-center gap-2 text-[12px]" style={{ color: "var(--muted)" }}>
            <input type="checkbox" checked={allowOverBudget} onChange={(e) => setAllowOverBudget(e.target.checked)} className="accent-[var(--accent)]" />
            Cho phép vượt ngân sách tối đa 5%
          </label>

          <Button className="mt-5 w-full" variant="primary" size="lg" onClick={run}>
            <Sparkles className="size-4" /> {result ? "Tính lại đề xuất" : "Tìm GPU phù hợp"}
          </Button>
          <p className="mt-3 text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
            Điểm số tính từ VRAM, băng thông, tính năng AI, giá và hiệu năng/giá — không có thiên vị hãng. Chỉ xét các phiên bản có giá thị trường hiện tại (median) còn hạn (≤72h).
            Không tự vượt ngân sách, không tự hạ VRAM tối thiểu.
          </p>
        </Card>

        {/* Results */}
        <div className="space-y-4">
          {!result ? (
            <EmptyState icon={<Wand2 className="size-5" />} title="Chưa có đề xuất" desc="Điền nhu cầu bên trái rồi bấm “Tìm GPU phù hợp”." />
          ) : result.picks.length === 0 ? (
            <>
              <EmptyState icon={<XCircle className="size-5" />} title="Không tìm thấy GPU phù hợp" desc={result.warnings.join(" ") || "Thử tăng ngân sách hoặc nới lỏng điều kiện."} />
              {result.alternatives.length > 0 ? (
                <div>
                  <p className="mb-2 text-[12px]" style={{ color: "var(--muted)" }}>Lựa chọn thay thế (tách riêng — vi phạm một phần điều kiện của bạn):</p>
                  <div className="grid gap-4 xl:grid-cols-2">
                    {result.alternatives.map((p) => <PickCard key={"alt-" + p.candidate.slug} pick={p} />)}
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <>
              {result.warnings.length > 0 ? (
                <Card className="p-3">
                  {result.warnings.map((w, i) => <p key={i} className="text-[12px]" style={{ color: "var(--warn)" }}>• {w}</p>)}
                </Card>
              ) : null}
              <div className="grid gap-4 xl:grid-cols-2">
                {result.picks.map((p) => <PickCard key={p.role} pick={p} />)}
              </div>
              {result.alternatives.length > 0 ? (
                <div>
                  <p className="mb-2 text-[12px]" style={{ color: "var(--muted)" }}>Lựa chọn thay thế (tách riêng):</p>
                  <div className="grid gap-4 xl:grid-cols-2">
                    {result.alternatives.map((p) => <PickCard key={"alt-" + p.candidate.slug} pick={p} />)}
                  </div>
                </div>
              ) : null}
              <p className="flex items-start gap-1.5 text-[12px]" style={{ color: "var(--muted)" }}>
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Đã xét {result.considered} GPU phù hợp điều kiện (đã loại {result.rejected.length} GPU theo điều kiện lọc). {result.notes.join(" ")} Link mua trỏ tới sản phẩm rẻ nhất của nhà bán lẻ được ghi nhận.
              </p>
              <details className="rounded-lg border px-3 py-2 text-[12px]" style={{ color: "var(--muted)" }}>
                <summary className="cursor-pointer font-medium" style={{ color: "var(--text)" }}>Công thức chấm điểm & trọng số</summary>
                <p className="mt-2 leading-relaxed break-words">{result.formula}</p>
              </details>
              {result.rejected.length > 0 ? (
                <details className="rounded-lg border px-3 py-2 text-[12px]" style={{ color: "var(--muted)" }}>
                  <summary className="cursor-pointer font-medium" style={{ color: "var(--text)" }}>Lý do loại GPU ({result.rejected.length})</summary>
                  <ul className="mt-2 space-y-1">
                    {result.rejected.slice(0, 20).map((r) => (
                      <li key={r.slug + r.reasons.join("|")}>{r.name}: {r.reasons.join("; ")}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PickCard({ pick }: { pick: AdvisorPick }) {
  const c = pick.candidate as Candidate;
  return (
    <Card className="flex flex-col overflow-hidden p-4">
      <div className="flex items-start justify-between gap-2">
        <Badge tone={ROLE_TONE[pick.role] ?? "accent"}>{pick.roleLabel}</Badge>
        <span className="font-mono-num text-[12px]" style={{ color: "var(--muted)" }}>Điểm {pick.score}</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="grid size-16 shrink-0 place-items-center rounded-lg p-1.5" style={{ background: "var(--surface-2)" }}>
          <GpuImage src={c.imageUrl} alt={c.name} className="size-full object-contain" compact />
        </div>
        <div className="min-w-0">
          <Link href={`/gpus/${c.slug}`} className="block truncate text-[15px] font-semibold hover:underline">{c.name}</Link>
          <div className="text-[12px]" style={{ color: "var(--muted)" }}>
            {BRAND_LABEL[c.brand]} · {c.vramGb}GB{c.memoryBandwidthGbs ? ` · ${c.memoryBandwidthGbs} GB/s` : ""}{c.architecture ? ` · ${c.architecture}` : ""}
          </div>
          <div className="font-mono-num mt-0.5 text-[15px] font-semibold">{fmtShortVnd(c.price)}</div>
        </div>
      </div>

      <ul className="mt-3 space-y-1 text-[12px]" style={{ color: "var(--muted)" }}>
        {pick.reasons.map((r, i) => <li key={i}>• {r}</li>)}
      </ul>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--ok)" }}>Ưu điểm</div>
          <ul className="mt-1 space-y-1 text-[12px]">
            {pick.pros.length ? pick.pros.map((x, i) => <li key={i} className="flex items-start gap-1"><CheckCircle2 className="mt-0.5 size-3 shrink-0" style={{ color: "var(--ok)" }} />{x}</li>) : <li style={{ color: "var(--muted)" }}>—</li>}
          </ul>
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--danger)" }}>Nhược điểm</div>
          <ul className="mt-1 space-y-1 text-[12px]">
            {pick.cons.length ? pick.cons.map((x, i) => <li key={i} className="flex items-start gap-1"><XCircle className="mt-0.5 size-3 shrink-0" style={{ color: "var(--danger)" }} />{x}</li>) : <li style={{ color: "var(--muted)" }}>—</li>}
          </ul>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
        <Badge tone="neutral">Giá trị: {pick.valuePerMillion} điểm / triệu ₫</Badge>
        <Badge tone={c.condition === "new" ? "ok" : "warn"}>{c.condition === "new" ? "Hàng mới" : c.condition === "used" ? "Hàng cũ" : "Tân trang"}</Badge>
        {c.priceFreshness === "needs_refresh" ? <Badge tone="warn">Giá &gt;24h</Badge> : null}
        {c.priceFreshness === "fresh" ? <Badge tone="ok">Giá mới cập nhật</Badge> : null}
      </div>

      {pick.sameRange.length > 0 ? (
        <div className="mt-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>GPU khác cùng tầm giá</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {pick.sameRange.map((s) => (
              <Link key={s.slug} href={`/gpus/${s.slug}`} className="rounded-md border px-2 py-0.5 text-[11px] hover:border-[var(--accent)]">
                {s.name} · {fmtShortVnd(s.price)}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {pick.missingInfo.length > 0 ? (
        <p className="mt-2 text-[11px]" style={{ color: "var(--warn)" }}>Thiếu thông tin: {pick.missingInfo.join(", ")}.</p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
        <Link href={`/gpus/${c.slug}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium">Chi tiết</Link>
        <Link href={`/vram?gpu=${c.slug}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium">Tính VRAM</Link>
        {c.bestOffer ? (
          <a href={c.bestOffer.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-[#04110f]" style={{ background: "var(--accent)" }}>
            Mua tại {c.bestOffer.retailerName} — {fmtShortVnd(c.bestOffer.price)} <ExternalLink className="size-3" />
          </a>
        ) : null}
      </div>
    </Card>
  );
}
