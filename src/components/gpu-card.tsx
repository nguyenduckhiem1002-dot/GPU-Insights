"use client";

import Link from "next/link";
import { Heart, Plus, Check, Sparkles, Clock } from "lucide-react";
import { Badge, fmtShortVnd, BRAND_LABEL, FRESHNESS_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { useFavorites, useCompare } from "@/lib/client-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface GpuCardData {
  slug: string;
  name: string;
  brand: string;
  series: string;
  segment: string;
  architecture: string | null;
  vramGb: number;
  memoryType: string | null;
  memoryBandwidthGbs: number | null;
  tdpW: number | null;
  aiScore: number;
  aiLabel: string;
  price: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  sampleCount: number;
  pricePerGb: number | null;
  confidence: number;
  freshness: string;
  imageUrl: string | null;
  bestOfferUrl: string | null;
  bestOfferRetailer: string | null;
}

const brandTone: Record<string, "ok" | "danger" | "info" | "neutral"> = { nvidia: "ok", amd: "danger", intel: "info" };

export function GpuCard({ gpu }: { gpu: GpuCardData }) {
  const fav = useFavorites();
  const cmp = useCompare();
  const isFav = fav.has(gpu.slug);
  const inCmp = cmp.has(gpu.slug);

  return (
    <div className="gi-card gi-enter group relative flex flex-col overflow-hidden transition-colors hover:border-[var(--accent)]/40">
      <div className="px-4 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={brandTone[gpu.brand] ?? "neutral"}>{BRAND_LABEL[gpu.brand] ?? gpu.brand}</Badge>
            <span className="text-[11px]" style={{ color: "var(--muted)" }}>{gpu.series}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); fav.toggle(gpu.slug); toast.success(isFav ? "Đã bỏ khỏi yêu thích" : "Đã thêm vào yêu thích"); }}
              className="grid size-7 place-items-center rounded-md transition hover:bg-[var(--surface-2)]"
              aria-label={isFav ? "Bỏ yêu thích" : "Thêm yêu thích"}
            >
              <Heart className={cn("size-4", isFav ? "fill-[var(--danger)] text-[var(--danger)]" : "text-[var(--muted)]")} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault(); e.stopPropagation();
                const ok = cmp.toggle(gpu.slug);
                if (!ok) toast.error(`Chỉ so sánh tối đa ${cmp.max} GPU`);
                else toast.success(inCmp ? "Đã bỏ khỏi so sánh" : "Đã thêm vào so sánh");
              }}
              className="grid size-7 place-items-center rounded-md transition hover:bg-[var(--surface-2)]"
              aria-label={inCmp ? "Bỏ khỏi so sánh" : "Thêm vào so sánh"}
              title={inCmp ? "Bỏ khỏi so sánh" : "Thêm vào so sánh"}
            >
              {inCmp ? <Check className="size-4" style={{ color: "var(--accent)" }} /> : <Plus className="size-4 text-[var(--muted)]" />}
            </button>
          </div>
        </div>
      </div>
      <Link href={`/gpus/${gpu.slug}`} className="block px-4">
        <div className="mt-3 grid h-32 place-items-center rounded-lg p-2" style={{ background: "var(--surface-2)" }}>
          <GpuImage src={gpu.imageUrl} alt={gpu.name} className="max-h-28 w-full object-contain" compact />
        </div>
        <div className="mt-3">
          <h3 className="line-clamp-1 text-[15px] font-semibold tracking-tight group-hover:underline">{gpu.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
            <span>{gpu.vramGb}GB {gpu.memoryType ?? ""}</span>
            {gpu.memoryBandwidthGbs ? (<><span>·</span><span>{gpu.memoryBandwidthGbs} GB/s</span></>) : null}
            {gpu.architecture ? (<><span>·</span><span>{gpu.architecture}</span></>) : null}
          </div>
        </div>
      </Link>

      <div className="mt-auto px-4 pb-4 pt-3">
        <div className="flex items-end justify-between gap-2 border-t pt-3">
          <div>
            {gpu.price != null ? (
              <>
                <div className="font-mono-num text-lg font-semibold tracking-tight">{fmtShortVnd(gpu.price)}</div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  {gpu.sampleCount} nguồn{gpu.sampleCount === 1 ? " · chưa đủ đối chiếu" : ""}
                  {gpu.freshness !== "fresh" ? <> · <span style={{ color: "var(--warn)" }}><Clock className="inline size-3 -mt-0.5" /> {FRESHNESS_LABEL[gpu.freshness]}</span></> : null}
                </div>
              </>
            ) : (
              <div className="text-[13px]" style={{ color: "var(--muted)" }}>Chưa có dữ liệu giá</div>
            )}
          </div>
          <div className="text-right">
            <div className="font-mono-num text-sm font-semibold" style={{ color: "var(--accent)" }}>
              <Sparkles className="mr-0.5 inline size-3.5 -mt-0.5" />{gpu.aiScore}
            </div>
            <div className="text-[10px]" style={{ color: "var(--muted)" }}>điểm AI</div>
          </div>
        </div>
      </div>
    </div>
  );
}
