"use client";

import Link from "next/link";
import { Heart, Trash2, Scale, Plus, Check, Sparkles, ArrowRight } from "lucide-react";
import { Badge, Button, Card, EmptyState, fmtShortVnd, BRAND_LABEL, FRESHNESS_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { useCompare, useFavorites } from "@/lib/client-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface FavGpu {
  slug: string; name: string; brand: string; series: string; segment: string; architecture: string | null;
  vramGb: number; memoryType: string | null; memoryBandwidthGbs: number | null; tdpW: number | null;
  aiScore: number; aiLabel: string;
  priceNew: number | null; minNew: number | null; maxNew: number | null; sampleCount: number;
  pricePerGb: number | null; freshness: string; imageUrl: string | null; bestOfferUrl: string | null; bestOfferRetailer: string | null;
}

export function FavoritesClient({ gpus }: { gpus: FavGpu[] }) {
  const fav = useFavorites();
  const cmp = useCompare();
  const list = fav.favorites.map((slug) => ({ slug, gpu: gpus.find((g) => g.slug === slug) })).filter((x): x is { slug: string; gpu: FavGpu } => !!x.gpu);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="accent"><Heart className="size-3" /> Danh sách đã lưu</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">GPU yêu thích</h1>
          <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
            {list.length} GPU đã lưu trong trình duyệt này (localStorage) — không cần tài khoản.
          </p>
        </div>
        {list.length > 0 ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => { list.slice(0, 4).forEach((x) => { if (!cmp.has(x.slug)) cmp.add(x.slug); }); toast.success("Đã thêm tối đa 4 GPU vào so sánh"); }}>
              <Scale className="size-3.5" /> So sánh tối đa 4
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { fav.clear(); toast.success("Đã xóa danh sách yêu thích"); }}>
              <Trash2 className="size-3.5" /> Xóa tất cả
            </Button>
          </div>
        ) : null}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<Heart className="size-5" />}
          title="Chưa có GPU yêu thích"
          desc="Nhấn biểu tượng trái tim trên card GPU ở trang danh sách hoặc trang chi tiết để lưu lại."
          action={<Link href="/gpus"><Button size="sm" variant="primary">Khám phá GPU <ArrowRight className="size-3.5" /></Button></Link>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map(({ slug, gpu: g }) => (
            <Card key={slug} className="flex gap-4 p-4">
              <Link href={`/gpus/${slug}`} className="block shrink-0">
                <div className="grid size-28 place-items-center rounded-xl p-2" style={{ background: "var(--surface-2)" }}>
                  <GpuImage src={g.imageUrl} alt={g.name} className="size-full object-contain" compact />
                </div>
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/gpus/${slug}`} className="block truncate font-semibold hover:underline">{g.name}</Link>
                    <div className="text-[12px]" style={{ color: "var(--muted)" }}>
                      {BRAND_LABEL[g.brand]} · {g.vramGb}GB {g.memoryType ?? ""}{g.memoryBandwidthGbs ? ` · ${g.memoryBandwidthGbs} GB/s` : ""}
                    </div>
                  </div>
                  <button type="button" onClick={() => fav.remove(slug)} className="shrink-0" aria-label="Bỏ yêu thích">
                    <Heart className="size-4 fill-[var(--danger)] text-[var(--danger)]" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-lg font-semibold">{g.priceNew ? fmtShortVnd(g.priceNew) : "Chưa có dữ liệu giá"}</span>
                  <Badge tone="accent"><Sparkles className="size-3" /> {g.aiScore} điểm AI</Badge>
                  {g.priceNew ? <span className="text-[11px]" style={{ color: g.freshness === "fresh" ? "var(--muted)" : "var(--warn)" }}>{g.sampleCount} nguồn{g.freshness !== "fresh" ? ` · ${FRESHNESS_LABEL[g.freshness]}` : ""}</span> : null}
                </div>
                {g.minNew && g.maxNew && g.minNew !== g.maxNew ? (
                  <div className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>Khoảng giá: {fmtShortVnd(g.minNew)} – {fmtShortVnd(g.maxNew)}{g.pricePerGb ? ` · ${fmtShortVnd(g.pricePerGb)}/GB` : ""}</div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/gpus/${slug}`} className="inline-flex h-8 items-center rounded-lg border px-3 text-[12px] font-medium">Chi tiết</Link>
                  <button type="button" onClick={() => { const ok = cmp.add(slug); if (!ok) toast.error(`Chỉ so sánh tối đa ${cmp.max} GPU`); else if (!cmp.has(slug)) toast.success("Đã thêm vào so sánh"); }} className={cn("inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[12px] font-medium")}>
                    {cmp.has(slug) ? <Check className="size-3" style={{ color: "var(--accent)" }} /> : <Plus className="size-3" />} {cmp.has(slug) ? "Đã trong so sánh" : "Thêm so sánh"}
                  </button>
                  {g.bestOfferUrl ? (
                    <a href={g.bestOfferUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[#04110f]" style={{ background: "var(--accent)" }}>
                      Mua tại {g.bestOfferRetailer}
                    </a>
                  ) : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {list.length > 0 ? (
        <p className="mt-6 text-[12px]" style={{ color: "var(--muted)" }}>
          Mẹo: danh sách yêu thích được lưu cục bộ trên trình duyệt của bạn. Xóa cache trình duyệt sẽ xóa danh sách.
        </p>
      ) : null}
    </div>
  );
}
