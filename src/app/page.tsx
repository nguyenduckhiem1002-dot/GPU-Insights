import Link from "next/link";
import { ArrowRight, Cpu, Sparkles, Calculator, LineChart, Database, TrendingDown, Layers, Store, CheckCircle2, Image as ImageIcon, Clock } from "lucide-react";
import { getStats, getVariantsWithPrices, getRetailers, getLastCollectTime } from "@/server/queries";
import { Badge } from "@/components/ui";
import { fmtShortVnd, fmtVnd, fmtNum, fmtDateTime, timeAgo, BRAND_LABEL, SEGMENT_LABEL } from "@/lib/format";
import { GpuCard } from "@/components/gpu-card";
import { HomeCharts } from "@/components/home-charts";
import { GpuImage } from "@/components/gpu-image";

export const dynamic = "force-dynamic";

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

  // GPU nổi bật: gaming có VRAM ≥ 16GB và điểm AI cao nhất (tránh workstation/datacenter giá cao đặc thù)
  const heroVram =
    [...priced]
      .filter((v) => v.segment === "gaming" && v.vramGb >= 16)
      .sort((a, b) => b.ai.score - a.ai.score || a.newPrice!.medianPrice - b.newPrice!.medianPrice)[0] ??
    [...priced].filter((v) => v.vramGb >= 16).sort((a, b) => b.vramGb - a.vramGb || a.newPrice!.medianPrice - b.newPrice!.medianPrice)[0];

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden border-b">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "radial-gradient(900px 400px at 85% -10%, color-mix(in oklab, var(--accent) 22%, transparent), transparent 70%), radial-gradient(700px 380px at 10% 0%, color-mix(in oklab, var(--accent-2) 16%, transparent), transparent 70%)",
          }}
        />
        <div className="relative mx-auto grid max-w-[1400px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-16">
          <div className="gi-enter">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                <span className="size-1.5 rounded-full bg-[var(--accent)]" /> Cập nhật {fmtDateTime(lastCollect)}
              </Badge>
              <Badge tone="neutral">{stats.retailersActive} nhà bán lẻ · {stats.retailers} nguồn theo dõi</Badge>
            </div>
            <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[56px]">
              Giá card đồ họa tại Việt Nam,
              <br />
              <span style={{ color: "var(--accent)" }}>và nó chạy được AI nào?</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed" style={{ color: "var(--muted)" }}>
              GPU Insights tổng hợp giá thực tế từ {stats.retailersActive} nhà bán lẻ uy tín, chuẩn hoá thông số theo chipset và phiên bản VRAM,
              rồi trả lời câu hỏi quan trọng nhất: với ngân sách của bạn, card nào đáng mua cho AI, gaming hay công việc chuyên nghiệp.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/gpus" className="inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[15px] font-semibold text-[#04110f] transition hover:brightness-110" style={{ background: "var(--accent)" }}>
                Khám phá {stats.variants} phiên bản GPU <ArrowRight className="size-4" />
              </Link>
              <Link href="/vram" className="inline-flex h-11 items-center gap-2 rounded-xl border px-5 text-[15px] font-medium transition hover:bg-[var(--surface-2)]">
                <Calculator className="size-4" /> GPU này chạy được AI nào?
              </Link>
              <Link href="/advisor" className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-medium transition hover:bg-[var(--surface-2)]" style={{ color: "var(--muted)" }}>
                <Sparkles className="size-4" /> Tư vấn mua
              </Link>
            </div>

            {/* KPI strip */}
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
              <Kpi icon={<Cpu className="size-4" />} label="GPU chipset" value={fmtNum(stats.chips)} />
              <Kpi icon={<Layers className="size-4" />} label="Phiên bản thương mại" value={fmtNum(stats.variants)} />
              <Kpi icon={<Store className="size-4" />} label="Sản phẩm đang bán" value={fmtNum(stats.listingsWithPrice)} />
              <Kpi icon={<CheckCircle2 className="size-4" />} label="Có giá thị trường" value={`${stats.variantsWithPrice}`} sub={`${stats.with3Sources} mẫu có ≥3 nguồn`} />
              <Kpi icon={<ImageIcon className="size-4" />} label="Ảnh thật từ nhà bán" value={fmtNum(stats.listingsWithImage)} />
              <Kpi icon={<LineChart className="size-4" />} label="Điểm dữ liệu lịch sử" value={fmtNum(stats.historyPoints)} />
              <Kpi icon={<TrendingDown className="size-4" />} label="Sản phẩm khớp danh mục" value={`${Math.round((stats.listingsMatched / Math.max(1, stats.listings)) * 100)}%`} sub={`${stats.listingsMatched}/${stats.listings}`} />
              <Kpi icon={<Clock className="size-4" />} label="Lần thu thập gần nhất" value={timeAgo(lastCollect)} sub={stats.lastCollect?.status === "success" ? "Thành công" : stats.lastCollect?.status ?? ""} />
            </dl>
          </div>

          {/* Hero card: GPU featured */}
          {heroVram ? (
            <div className="gi-card gi-enter relative overflow-hidden p-5 lg:p-6" style={{ animationDelay: "80ms" }}>
              <div className="flex items-center justify-between">
                <Badge tone="accent">VRAM lớn nhất</Badge>
                <span className="text-[12px]" style={{ color: "var(--muted)" }}>{heroVram.brand === "nvidia" ? "NVIDIA" : heroVram.brand === "amd" ? "AMD" : "Intel"} · {heroVram.series}</span>
              </div>
              <div className="mt-4 grid place-items-center rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
                <GpuImage
                  src={heroVram.bestOffer ? findImage(variants, heroVram.slug) : null}
                  alt={heroVram.name}
                  className="h-44 w-full object-contain"
                  width={420}
                  height={200}
                />
              </div>
              <div className="mt-4">
                <Link href={`/gpus/${heroVram.slug}`} className="text-xl font-semibold tracking-tight hover:underline">
                  {heroVram.name}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px]" style={{ color: "var(--muted)" }}>
                  <span>{heroVram.architecture}</span>
                  <span>·</span>
                  <span>{heroVram.vramGb}GB {heroVram.memoryType}</span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>Giá tham khảo (median)</div>
                  <div className="font-mono-num mt-1 text-2xl font-semibold">{fmtShortVnd(heroVram.newPrice?.medianPrice)}</div>
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>{heroVram.newPrice?.sampleCount} nguồn · {fmtVnd(heroVram.newPrice?.minPrice)} – {fmtVnd(heroVram.newPrice?.maxPrice)}</div>
                </div>
                <div className="rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
                  <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>Điểm AI</div>
                  <div className="font-mono-num mt-1 text-2xl font-semibold" style={{ color: "var(--accent)" }}>{heroVram.ai.score}<span className="text-sm font-normal" style={{ color: "var(--muted)" }}>/100</span></div>
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>{heroVram.ai.label}</div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Link href={`/gpus/${heroVram.slug}`} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium" style={{ background: "var(--surface-2)" }}>
                  Xem chi tiết <ArrowRight className="size-3.5" />
                </Link>
                <Link href={`/vram?gpu=${heroVram.slug}`} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-medium text-[#04110f]" style={{ background: "var(--accent)" }}>
                  <Calculator className="size-3.5" /> Tính VRAM
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* NHÃN NGUỒN */}
      <section className="border-b">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4 text-[12px] sm:px-6" style={{ color: "var(--muted)" }}>
          <span className="font-medium uppercase tracking-wider">Nguồn giá:</span>
          {retailers.filter((r) => r.listings > 0).map((r) => (
            <a key={r.slug} href={r.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 hover:text-[var(--text)]">
              <span className="size-1.5 rounded-full" style={{ background: "var(--accent)" }} />
              {r.name} <span className="opacity-60">({r.withPrice})</span>
            </a>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6">
        {/* CHARTS OVERVIEW */}
        <section className="mb-14">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Tổng quan thị trường</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
                Dựa trên {stats.variantsWithPrice} phiên bản có giá thị trường hiện tại (median từ các nhà bán còn hàng).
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
              <h2 className="text-2xl font-semibold tracking-tight">Đáng mua cho AI</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
                Xếp theo điểm AI / giá. Điểm AI tính minh bạch từ VRAM (35%), băng thông (25%), tính toán (20%), hệ sinh thái (10%), precision (10%).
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
              <h2 className="text-2xl font-semibold tracking-tight">Thế hệ mới (2024+) có giá</h2>
              <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>RTX 50, Radeon RX 9000, Arc B — cùng giá tham khảo hiện tại.</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {newest.slice(0, 8).map((v) => (
              <GpuCard key={v.id} gpu={toCard(v)} />
            ))}
          </div>
        </section>

        {/* Coverage notice */}
        <section className="gi-card grid gap-6 p-6 md:grid-cols-3">
          <div className="md:col-span-2">
            <h3 className="text-lg font-semibold tracking-tight">Về dữ liệu của chúng tôi</h3>
            <p className="mt-2 text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Chúng tôi chỉ lưu giá đo được thực tế từ website nhà bán lẻ. Không tạo lịch sử giá giả. Không dùng dữ liệu giả để lấp đầy giao diện.
              Mỗi phiên bản GPU gắn với chipset và dung lượng VRAM cụ thể ({stats.variants} phiên bản desktop, {stats.chips} chipset). Hiện có
              {" "}{stats.variantsWithPrice} phiên bản có giá thị trường; {stats.variants - stats.variantsWithPrice} phiên bản chưa có nguồn giá đủ tin cậy và hiển thị “Chưa có dữ liệu”.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
              Giá tham khảo là <strong style={{ color: "var(--text)" }}>median</strong> của các nhà bán còn hàng (tối đa 1 giá mỗi nhà bán, loại outlier). Ưu tiên độ mới: giá quá 24 giờ gắn cờ “cần cập nhật”; quá 72 giờ không coi là giá hiện tại.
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

function Kpi({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[12px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
        {icon}
        {label}
      </dt>
      <dd className="font-mono-num mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
      {sub ? <dd className="text-[11px]" style={{ color: "var(--muted)" }}>{sub}</dd> : null}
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

function findImage(variants: VariantWithPrice[], slug: string): string | null {
  return variants.find((v) => v.slug === slug)?.imageUrl ?? null;
}
