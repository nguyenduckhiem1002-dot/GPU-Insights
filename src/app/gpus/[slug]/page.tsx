import { gpuMatchups } from "@/lib/gpu-matchup-guides";
import { cache } from "react";
import { absolute, gpuMetadata, gpuName, gpuPath, jsonLd } from "@/server/seo";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Calculator, ExternalLink, ShieldCheck, Clock, Store, Info } from "lucide-react";
import {
  getVariantBySlug, getListingsForVariant, getPriceHistory, getChipsetAggregate, getVariantsWithPrices, variantToForecast, getBenchmarksForVariant,
} from "@/server/queries";
import { Badge, Card } from "@/components/ui";
import { fmtShortVnd, fmtVnd, fmtDate, timeAgo, BRAND_LABEL, SEGMENT_LABEL, FRESHNESS_LABEL } from "@/lib/format";
import { boardFor } from "@/server/boards";
import { BoardViewer } from "@/components/board-viewer";
import { GpuBuyingGuide } from "@/components/gpu-buying-guide";
import { GpuImage } from "@/components/gpu-image";
import { DetailTabs } from "@/components/detail-tabs";
import { PriceHistoryChart } from "@/components/price-history-chart";
import { FavoriteCompareButtons } from "@/components/favorite-compare-buttons";

export const dynamic = "force-dynamic";

const getGpu = cache(getVariantBySlug);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const v = getGpu(slug);
  if (!v) return { title: "Không tìm thấy GPU" };
  return gpuMetadata(v, boardFor(v.slug)?.poster ?? v.imageUrl);
}

export default async function GpuDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const v = getGpu(slug);
  if (!v) notFound();

  const listings = getListingsForVariant(v.id);
  const history = getPriceHistory(v.id, null);
  const forecast = variantToForecast(v);
  const chipset = getChipsetAggregate(v.chipId);
  const benchmarks = getBenchmarksForVariant(v.id);
  const allVariants = getVariantsWithPrices();
  const sameFamily = allVariants.filter((x) => x.chipId === v.chipId && x.id !== v.id).slice(0, 6);
  const similar = allVariants
    .filter((x) => x.id !== v.id && x.segment === v.segment && Math.abs(x.vramGb - v.vramGb) <= 4 && x.newPrice)
    .sort((a, b) => Math.abs(a.vramGb - v.vramGb) - Math.abs(b.vramGb - v.vramGb) || (a.newPrice!.medianPrice - b.newPrice!.medianPrice))
    .slice(0, 6);

  const newListings = listings.filter((l) => l.condition === "new");
  const usedListings = listings.filter((l) => l.condition !== "new");
  const cheapest = v.bestOffer;
  const board = boardFor(v.slug);
  const image = v.imageUrl;
  const pairedGuides = gpuMatchups.filter(g => g.gpuSlugs.some(slug => slug === v.slug));

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Trang chủ", item: absolute("/") },
          { "@type": "ListItem", position: 2, name: "Danh sách GPU", item: absolute("/gpus") },
          { "@type": "ListItem", position: 3, name: gpuName(v.name), item: absolute(gpuPath(v.slug)) },
        ],
      }) }} />
      <nav aria-label="Đường dẫn" className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--text)]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link href="/gpus" className="hover:text-[var(--text)]">Danh sách GPU</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{gpuName(v.name)}</span>
      </nav>

      {/* Header */}
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card className="flex flex-col p-4">
          {board ? <BoardViewer key={board.key} board={board} /> : <>
          <div className="grid h-64 place-items-center rounded-xl p-4" style={{ background: "var(--surface-2)" }}>
            <GpuImage src={image} alt={v.name} className="max-h-56 w-full object-contain" width={480} height={240} />
          </div>
          {image ? (
            <p className="mt-2 text-center text-[11px]" style={{ color: "var(--muted)" }}>
              Ảnh minh họa · nguồn: {v.imageSource ?? "nhà bán lẻ"}
            </p>
          ) : null}
          </>}
          <div className="mt-4 space-y-2 text-[13px]">
            <Row label="Hãng GPU" value={BRAND_LABEL[v.brand] ?? v.brand} />
            <Row label="Dòng" value={`${v.family} · ${v.series}`} />
            <Row label="Phân khúc" value={SEGMENT_LABEL[v.segment] ?? v.segment} />
            <Row label="Kiến trúc" value={v.architecture ?? "Chưa có dữ liệu"} />
            <Row label="Ngày ra mắt" value={fmtDate(v.launchDate)} />
            <Row label="Tiến trình" value={v.processNm ?? "Chưa có dữ liệu"} />
            <Row label="VRAM" value={`${v.vramGb} GB ${v.memoryType ?? ""}`} />
            <Row label="Bus / Băng thông" value={`${v.memoryBusBits ? `${v.memoryBusBits}-bit · ` : ""}${v.memoryBandwidthGbs ? `${v.memoryBandwidthGbs} GB/s` : "Chưa có dữ liệu"}`} />
            <Row label="TDP / PSU đề xuất" value={`${v.tdpW ? `${v.tdpW} W` : "Chưa có dữ liệu"}${v.psuRecommendedW ? ` / ${v.psuRecommendedW} W` : ""}`} />
            <Row label="PCIe" value={v.pcie ?? "Chưa có dữ liệu"} />
            <Row label="API" value={[v.supportsCuda ? "CUDA" : null, v.supportsRocm ? "ROCm" : null, v.supportsOneapi ? "oneAPI" : null].filter(Boolean).join(" · ") || "Chưa có dữ liệu"} />
          </div>
        </Card>

        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Badge tone={v.brand === "nvidia" ? "ok" : v.brand === "amd" ? "danger" : "info"}>{BRAND_LABEL[v.brand]}</Badge>
                <Badge tone="neutral">{v.series}</Badge>
                {v.segment !== "gaming" ? <Badge tone="violet">{SEGMENT_LABEL[v.segment]}</Badge> : null}
              </div>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{gpuName(v.name)}</h1>
              <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
                {v.chipName} · {v.vramGb}GB {v.memoryType ?? ""} {v.memoryBandwidthGbs ? `· ${v.memoryBandwidthGbs} GB/s` : ""} {v.architecture ? `· ${v.architecture}` : ""}.
                {v.variantNote ? ` ${v.variantNote}.` : ""}
              </p>
            </div>
            <FavoriteCompareButtons slug={v.slug} />
          </div>

          {/* Price summary */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Card className="p-4 sm:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Giá trung vị · Hàng mới</span>
                {v.newPrice ? (
                  <Badge tone={v.newPrice.freshness === "fresh" ? "ok" : "warn"}>
                    <Clock className="size-3" /> {FRESHNESS_LABEL[v.newPrice.freshness]} · {timeAgo(v.newPrice.computedAt)}
                  </Badge>
                ) : null}
              </div>
              {v.newPrice ? (
                <>
                  <div className="font-mono-num mt-1 text-2xl sm:text-4xl font-semibold tracking-tight">{fmtVnd(v.newPrice.medianPrice)}</div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px]" style={{ color: "var(--muted)" }}>
                    <span>Thấp nhất: <strong style={{ color: "var(--text)" }}>{fmtVnd(v.newPrice.minPrice)}</strong></span>
                    <span>Cao nhất: <strong style={{ color: "var(--text)" }}>{fmtVnd(v.newPrice.maxPrice)}</strong></span>
                    <span>Trung bình: <strong style={{ color: "var(--text)" }}>{fmtVnd(v.newPrice.avgPrice)}</strong></span>
                    <span>Số nguồn: <strong style={{ color: "var(--text)" }}>{v.newPrice.sampleCount}</strong></span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                    <Badge tone={v.newPrice.confidence >= 0.8 ? "ok" : v.newPrice.confidence >= 0.5 ? "warn" : "danger"}>
                      <ShieldCheck className="size-3" /> Độ tin cậy {Math.round(v.newPrice.confidence * 100)}%
                    </Badge>
                    {v.newPrice.sampleCount === 1 ? <span style={{ color: "var(--warn)" }}>Chỉ 1 nguồn — chưa đủ dữ liệu đối chiếu</span> : null}
                    {v.pricePerGb ? <span style={{ color: "var(--muted)" }}>· {fmtShortVnd(v.pricePerGb)}/GB VRAM</span> : null}
                    {v.newPrice.freshness === "stale" ? <span style={{ color: "var(--danger)" }}>· Quá 72h, không còn là giá hiện tại</span> : null}
                  </div>
                </>
              ) : (
                <div className="mt-2 text-2xl font-semibold" style={{ color: "var(--muted)" }}>Chưa có dữ liệu</div>
              )}
              {newListings.length > 0 && <div className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
                Mỗi cửa hàng tính một giá mua rời thấp nhất, có thể khác bản card trong ảnh.
                {" "}<a className="font-semibold text-[var(--accent)] hover:underline" href="#phien-ban">So sánh phiên bản và nơi bán ↓</a>
              </div>}
              {cheapest ? (
                <a href={cheapest.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-[#04110f]" style={{ background: "var(--accent)" }}>
                  <Store className="size-3.5" /> Xem tại {cheapest.retailerName} · {fmtVnd(cheapest.price)} <ExternalLink className="size-3" />
                </a>
              ) : null}
            </Card>
            <Card className="p-4">
              <div className="text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>Điểm AI</div>
              <div className="mt-1 flex items-end gap-2">
                <span className="font-mono-num text-4xl font-semibold" style={{ color: "var(--accent)" }}>{v.ai.score}</span>
                <span className="pb-1 text-sm" style={{ color: "var(--muted)" }}>/100</span>
              </div>
              <div className="mt-1 text-[13px] font-medium">{v.ai.label}</div>
              <div className="mt-3 space-y-1.5">
                <ScoreBar label="VRAM" value={v.ai.breakdown.vram} />
                <ScoreBar label="Băng thông" value={v.ai.breakdown.bandwidth} />
                <ScoreBar label="Tính toán" value={v.ai.breakdown.compute} />
                <ScoreBar label="Hệ sinh thái" value={v.ai.breakdown.ecosystem} />
                <ScoreBar label="Precision" value={v.ai.breakdown.precision} />
              </div>
              <Link href={`/vram?gpu=${v.slug}`} className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-[13px] font-medium">
                <Calculator className="size-3.5" /> GPU này chạy được AI nào?
              </Link>
            </Card>
          </div>

          {v.notes ? (
            <div className="mt-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px]" style={{ color: "var(--muted)" }}>
              <Info className="mt-0.5 size-3.5 shrink-0" /> {v.notes}
            </div>
          ) : null}
        </div>
      </div>

      <GpuBuyingGuide gpu={v} listings={newListings} history={history} />

      {/* Tabs: specs / AI / forecast / listings / history */}
      <div className="mt-8">
        <DetailTabs
          gpu={{
            slug: v.slug, name: v.name, brand: v.brand, family: v.family, series: v.series, segment: v.segment,
            architecture: v.architecture, launchDate: v.launchDate, processNm: v.processNm,
            cudaCores: v.cudaCores, streamProcessors: v.streamProcessors, xeCores: v.xeCores,
            tensorCores: v.tensorCores, rtCores: v.rtCores, baseClockMhz: v.baseClockMhz, boostClockMhz: v.boostClockMhz,
            fp32Tflops: v.fp32Tflops, fp16Tflops: v.fp16Tflops, bf16Tflops: v.bf16Tflops, fp8Tflops: v.fp8Tflops, int8Tops: v.int8Tops,
            tdpW: v.tdpW, psuRecommendedW: v.psuRecommendedW, pcie: v.pcie,
            supportsCuda: !!v.supportsCuda, supportsRocm: !!v.supportsRocm, supportsOneapi: !!v.supportsOneapi,
            cudaSupport: v.cudaSupport, rocmSupport: v.rocmSupport, oneapiSupport: v.oneapiSupport, frameworkSourceUrl: v.frameworkSourceUrl,
            vramGb: v.vramGb, memoryType: v.memoryType, memoryBusBits: v.memoryBusBits, memoryBandwidthGbs: v.memoryBandwidthGbs, memoryClockMhz: v.memoryClockMhz,
            specSourceUrl: v.specSourceUrl, specSourceName: v.specSourceName, specVerifiedAt: v.specVerifiedAt,
            ai: v.ai, forecast, history, listings, newListings, usedListings,
            chipset, priceNew: v.newPrice, priceUsed: v.usedPrice, pricePerGb: v.pricePerGb, benchmarks,
          }}
          historyChart={<PriceHistoryChart history={history} name={v.name} />}
        />
      </div>

      {pairedGuides.length > 0 && <section className="mt-8" aria-labelledby="pair-guides">
        <h2 id="pair-guides" className="mb-3 text-lg font-semibold">So sánh {gpuName(v.name)} với lựa chọn khác</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {pairedGuides.map(g => <Link key={g.slug} href={"/so-sanh/" + g.slug}
            className="gi-card px-4 py-3 text-sm font-semibold text-[var(--accent)] hover:underline">{g.title}</Link>)}
        </div>
      </section>}
      {/* Same chip / similar */}
      {(sameFamily.length > 0 || similar.length > 0) ? (
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {sameFamily.length > 0 ? (
            <div>
              <h2 className="mb-3 text-lg font-semibold tracking-tight">Biến thể cùng chipset</h2>
              <div className="grid gap-2">
                {sameFamily.map((s) => (
                  <Link key={s.id} href={`/gpus/${s.slug}`} className="gi-card flex items-center justify-between px-4 py-3 transition hover:border-[var(--accent)]/40">
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-[13px]" style={{ color: "var(--muted)" }}>{s.newPrice ? fmtShortVnd(s.newPrice.medianPrice) : "Chưa có giá"}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
          {similar.length > 0 ? (
            <div>
              <h2 className="mb-3 text-lg font-semibold tracking-tight">GPU tương tự cùng tầm VRAM</h2>
              <div className="grid gap-2">
                {similar.map((s) => (
                  <Link key={s.id} href={`/gpus/${s.slug}`} className="gi-card flex items-center justify-between px-4 py-3 transition hover:border-[var(--accent)]/40">
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-[13px]" style={{ color: "var(--muted)" }}>{s.vramGb}GB · {s.newPrice ? fmtShortVnd(s.newPrice.medianPrice) : "Chưa có giá"}</span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span style={{ color: "var(--muted)" }}>{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-24 shrink-0" style={{ color: "var(--muted)" }}>{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
        <div className="h-full rounded-full" style={{ width: `${value}%`, background: "var(--accent)" }} />
      </div>
      <span className="font-mono-num w-6 text-right">{value}</span>
    </div>
  );
}
