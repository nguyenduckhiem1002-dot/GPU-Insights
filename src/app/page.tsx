import { pageMetadata, jsonLd, siteName, absolute } from "@/server/seo";
import Link from "next/link";
import { ArrowRight, Database } from "lucide-react";
import { boardFor, featuredSlugs } from "@/server/boards";
import { MarketDashboard } from "@/components/market-dashboard";
import { groupBoards } from "@/lib/board-offers";
import { getStats, getVariantsWithPrices, getRetailers, getLastCollectTime, getListingsForVariant, getOfferBins } from "@/server/queries";
import { Badge } from "@/components/ui";
import { fmtShortVnd, fmtDateTime, BRAND_LABEL, SEGMENT_LABEL } from "@/lib/format";
import { GpuCard } from "@/components/gpu-card";
import { HomeCharts } from "@/components/home-charts";


export const dynamic = "force-dynamic";

export const metadata = pageMetadata("/");

export default async function HomePage() {
  const stats = getStats();
  const variants = getVariantsWithPrices();
  const retailers = getRetailers();
  const lastCollect = getLastCollectTime();

  const priced = variants.filter((v) => v.newPrice).sort((a, b) => (a.newPrice?.medianPrice ?? 0) - (b.newPrice?.medianPrice ?? 0));
  const newest = variants
    .filter((v) => v.newPrice && v.launchDate && v.launchDate >= "2024-01-01" && v.segment === "gaming")
    .sort((a, b) => (b.ai.score - a.ai.score) || (a.newPrice!.medianPrice - b.newPrice!.medianPrice));
  const featured = [...priced].sort((a, b) => b.ai.score - a.ai.score).slice(0, 8);
  const cheapestAi = [...priced].sort((a, b) => (a.newPrice!.medianPrice / Math.max(1, a.vramGb)) - (b.newPrice!.medianPrice / Math.max(1, b.vramGb))).slice(0, 4);
  const bestValueAi = [...priced]
    .filter((v) => v.ai.score >= 40)
    .sort((a, b) => b.ai.score / (b.newPrice!.medianPrice / 1_000_000) - a.ai.score / (a.newPrice!.medianPrice / 1_000_000))
    .slice(0, 6);

  const showcase = featuredSlugs.flatMap((slug) => {
    const gpu = variants.find((v) => v.slug === slug);
    const board = boardFor(slug);
    if (!gpu || !board) return [];
    const editions = groupBoards(slug, getListingsForVariant(gpu.id))
      .filter((group) => group.ref && group.best?.priceSale)
      .slice(0, 2)
      .map((group) => ({ label: group.label, price: group.best!.priceSale!, retailer: group.best!.retailerName }));
    return [{
      board, chip: gpu.chipName, vram: gpu.vramGb, memory: gpu.memoryType, tdp: gpu.tdpW,
      price: gpu.newPrice?.medianPrice ?? null, sources: gpu.newPrice?.sampleCount ?? 0, editions,
    }];
  }).sort((a, b) => Number(!!b.board.model) - Number(!!a.board.model));
  const catalog = priced.length ? "/gpus" : "/gpus?priced=0&stock=0";

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@type": "WebSite", name: siteName, url: absolute("/"), inLanguage: "vi-VN",
      }) }} />
      <MarketDashboard
        showcase={showcase}
        prices={getOfferBins(variants)}
        picks={priced.filter((v) => v.segment === "gaming" && v.newPrice!.sampleCount >= 2)
          .sort((a, b) => b.newPrice!.sampleCount - a.newPrice!.sampleCount || b.listingCount - a.listingCount)
          .slice(0, 4)
          .map((v) => ({ slug: v.slug, name: v.name, price: v.newPrice!.medianPrice, sources: v.newPrice!.sampleCount }))}
        coverage={stats.byBrand.map((b) => ({ brand: b.brand, count: b.withPrice })).sort((a, b) => b.count - a.count)}
        summary={{ variants: stats.variants, priced: priced.length, retailers: stats.retailersActive, points: stats.historyPoints, date: fmtDateTime(lastCollect) }}
      />
      <div className="market-sections mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
        <Link href="/so-sanh" className="gi-card mb-8 flex items-center justify-between gap-4 p-4 font-semibold hover:border-[var(--accent)]">
          <span>Đang cân nhắc hai GPU? Xem hướng dẫn so sánh theo từng cặp.</span><ArrowRight className="size-5 shrink-0 text-[var(--accent)]" />
        </Link>
        {!priced.length ? (
          <section className="gi-card mb-8 p-6">
            <h2>Chưa có giá mới trong 72 giờ qua</h2>
            <p className="mt-3 text-sm text-[var(--muted)]">Dữ liệu quá hạn không được tính vào bảng giá. Bạn vẫn có thể tra cứu thông số và lịch sử từng GPU.</p>
            <Link href={catalog} className="gi-primary mt-5">Xem danh mục <ArrowRight size={16} /></Link>
          </section>
        ) : <>
        {/* CHARTS OVERVIEW */}
        <section className="mb-14">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Tổng quan thị trường</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
                {priced.length} phiên bản có giá trong 72 giờ qua · Trung vị từ các nhà bán báo còn hàng.
              </p>
            </div>
            <Link href="/prices" className="hidden items-center gap-1 text-sm font-medium hover:underline sm:inline-flex" style={{ color: "var(--accent)" }}>
              Biến động giá <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <HomeCharts variants={priced.map((v) => ({
            slug: v.slug, name: v.name, brand: v.brand, series: v.series, segment: v.segment,
            vramGb: v.vramGb, price: v.newPrice?.medianPrice ?? null, aiScore: v.ai.score, tdpW: v.tdpW,
            pricePerGb: v.pricePerGb, bandwidth: v.memoryBandwidthGbs, fps: v.fp32Tflops,
          }))} />
        </section>

        {/* AI value picks */}
        <section className="mb-14">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">GPU dẫn đầu về điểm AI</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
                Xếp theo điểm AI ước tính từ VRAM (35%), băng thông (25%), tính toán (20%), hệ sinh thái (10%), precision (10%).
              </p>
            </div>
            <Link href="/ai" className="hidden items-center gap-1 text-sm font-medium hover:underline sm:inline-flex" style={{ color: "var(--accent)" }}>
              Tất cả GPU AI <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {featured.slice(0, 8).map((v) => (
              <GpuCard key={v.id} gpu={toCard(v)} />
            ))}
          </div>
        </section>

        {/* Two columns: cheapest per GB + best value */}
        <section className="mb-14 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="mb-1 text-xl font-semibold tracking-tight">Giá rẻ nhất trên mỗi GB VRAM</h2>
            <p className="mb-4 text-[13px]" style={{ color: "var(--muted)" }}>Phù hợp khi nhu cầu chính là chạy model lớn.</p>
            <div className="gi-card divide-y overflow-hidden">
              {cheapestAi.map((v, i) => (
                <Link key={v.id} href={`/gpus/${v.slug}`} className="flex items-center gap-4 px-4 py-3 transition hover:bg-[var(--surface-2)]">
                  <span className="font-mono-num w-5 text-sm" style={{ color: "var(--muted)" }}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{v.name}</div>
                    <div className="text-[12px]" style={{ color: "var(--muted)" }}>{v.vramGb}GB · {v.architecture ?? "—"} · {v.memoryBandwidthGbs ? `${v.memoryBandwidthGbs} GB/s` : "—"}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-sm font-semibold">{fmtShortVnd(v.pricePerGb)}<span className="text-[11px] font-normal" style={{ color: "var(--muted)" }}>/GB</span></div>
                    <div className="text-[11px]" style={{ color: "var(--muted)" }}>{fmtShortVnd(v.newPrice!.medianPrice)}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
          <div>
            <h2 className="mb-1 text-xl font-semibold tracking-tight">Hiệu năng AI trên giá tiền</h2>
            <p className="mb-4 text-[13px]" style={{ color: "var(--muted)" }}>Điểm AI / triệu đồng — càng cao càng đáng mua.</p>
            <div className="gi-card divide-y overflow-hidden">
              {bestValueAi.map((v, i) => {
                const val = v.ai.score / (v.newPrice!.medianPrice / 1_000_000);
                const max = bestValueAi[0].ai.score / (bestValueAi[0].newPrice!.medianPrice / 1_000_000);
                return (
                  <Link key={v.id} href={`/gpus/${v.slug}`} className="flex items-center gap-4 px-4 py-3 transition hover:bg-[var(--surface-2)]">
                    <span className="font-mono-num w-5 text-sm" style={{ color: "var(--muted)" }}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{v.name}</div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
                        <div className="h-full rounded-full" style={{ width: `${(val / max) * 100}%`, background: "var(--accent)" }} />
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-semibold">{val.toFixed(1)}<span className="text-[11px] font-normal" style={{ color: "var(--muted)" }}>/tr</span></div>
                      <div className="text-[11px]" style={{ color: "var(--muted)" }}>AI {v.ai.score} · {fmtShortVnd(v.newPrice!.medianPrice)}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* New releases */}
        <section className="mb-14">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">GPU gaming ra mắt từ 2024</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>Các phiên bản có giá, xếp theo điểm AI.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {newest.slice(0, 8).map((v) => (
              <GpuCard key={v.id} gpu={toCard(v)} />
            ))}
          </div>
        </section>

        </>}
        <section className="mb-8 border-t pt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Nguồn theo dõi</h2>
            <p className="text-xs text-[var(--muted)]">Lần thu thập gần nhất: {fmtDateTime(lastCollect)} (VN)</p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm">
            {retailers.filter((r) => r.listings > 0).map((r) => (
              <a key={r.slug} href={r.website} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">{r.name} ↗</a>
            ))}
          </div>
        </section>
        <section className="gi-card grid gap-6 p-6 md:grid-cols-3">
          <div className="md:col-span-2">
            <h3 className="text-lg font-semibold tracking-tight">Cách tính giá tham khảo</h3>
            <p className="mt-2 text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Giá lấy từ website nhà bán lẻ tại thời điểm ghi nhận. Hãy kiểm tra giá và tồn kho trước khi mua.
              Mỗi phiên bản GPU gắn với chipset và dung lượng VRAM cụ thể ({stats.variants} phiên bản desktop, {stats.chips} chipset). Hiện có
              {" "}{priced.length} phiên bản có giá thị trường; {stats.variants - priced.length} phiên bản chưa có nguồn giá đủ tin cậy và hiển thị “Chưa có dữ liệu”.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Giá tham khảo là <strong style={{ color: "var(--text)" }}>trung vị</strong> của các nhà bán báo còn hàng (tối đa 1 giá mỗi nhà bán, loại giá bất thường). Ưu tiên độ mới: giá quá 24 giờ gắn cờ “cần cập nhật”; quá 72 giờ không coi là giá hiện tại.
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded-xl p-4" style={{ background: "var(--surface-2)" }}>
            <div className="flex items-center gap-2 text-sm font-medium"><Database className="size-4" /> Minh bạch</div>
            <Link href="/sources" className="inline-flex items-center gap-1.5 text-sm hover:underline" style={{ color: "var(--accent)" }}>
              Xem nguồn & phương pháp <ArrowRight className="size-3.5" />
            </Link>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stats.byBrand.map((b) => (
                <Badge key={b.brand} tone="neutral">{BRAND_LABEL[b.brand] ?? b.brand}: {b.withPrice}/{b.variants}</Badge>
              ))}
              {stats.bySegment.filter((s) => s.segment !== "gaming").map((s) => (
                <Badge key={s.segment} tone="neutral">{SEGMENT_LABEL[s.segment] ?? s.segment}: {s.variants}</Badge>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/** mapping VariantWithPrice -> card shape */
import type { VariantWithPrice } from "@/server/queries";
import type { GpuCardData } from "@/components/gpu-card";

function toCard(v: VariantWithPrice): GpuCardData {
  return {
    slug: v.slug,
    name: v.name,
    brand: v.brand,
    series: v.series,
    segment: v.segment,
    architecture: v.architecture,
    vramGb: v.vramGb,
    memoryType: v.memoryType,
    memoryBandwidthGbs: v.memoryBandwidthGbs,
    tdpW: v.tdpW,
    aiScore: v.ai.score,
    aiLabel: v.ai.label,
    price: v.newPrice?.medianPrice ?? null,
    minPrice: v.newPrice?.minPrice ?? null,
    maxPrice: v.newPrice?.maxPrice ?? null,
    sampleCount: v.newPrice?.sampleCount ?? 0,
    pricePerGb: v.pricePerGb,
    confidence: v.newPrice?.confidence ?? 0,
    freshness: v.newPrice?.freshness ?? "unknown",
    imageUrl: v.imageUrl,
    bestOfferUrl: v.bestOffer?.url ?? null,
    bestOfferRetailer: v.bestOffer?.retailerName ?? null,
  };
}
