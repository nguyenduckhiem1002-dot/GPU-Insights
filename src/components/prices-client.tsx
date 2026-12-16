"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LineChart, TrendingDown, TrendingUp, Minus, Info, ArrowRight, Clock } from "lucide-react";
import {
  ResponsiveContainer, LineChart as RechartsLineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell, Legend,
} from "recharts";

// Recharts 3.11 có bug type cho prop `type` của Line — ép kiểu lỏng an toàn.
const RLine = Line as unknown as React.ComponentType<Record<string, unknown>>;
void RechartsLineChart;
import { Badge, Card, EmptyState, fmtShortVnd, fmtVnd, BRAND_LABEL, FRESHNESS_LABEL } from "@/components/ui";
import { PriceHistoryChart } from "@/components/price-history-chart";
import { GpuImage } from "@/components/gpu-image";

interface HistPoint { date: string; median: number; min: number; max: number; count: number; }
interface PriceGpu {
  slug: string; name: string; brand: string; series: string; segment: string; vramGb: number;
  architecture: string | null; memoryBandwidthGbs: number | null; aiScore: number; tdpW: number | null;
  priceNew: number | null; priceUsed: number | null; minNew: number | null; maxNew: number | null;
  sampleCount: number; freshness: string; imageUrl: string | null; history: HistPoint[];
}

const RANGES = [
  { label: "7 ngày", days: 7 }, { label: "30 ngày", days: 30 }, { label: "90 ngày", days: 90 },
  { label: "6 tháng", days: 180 }, { label: "1 năm", days: 365 }, { label: "Toàn bộ", days: null },
] as const;

const COLORS = ["#2dd4bf", "#22d3ee", "#4ade80", "#a78bfa", "#f59e0b", "#f87171", "#60a5fa", "#fb7185"];

export function PricesClient({ variants, historyPoints, variantsWithPrice }: { variants: PriceGpu[]; historyPoints: number; variantsWithPrice: number }) {
  const sp = useSearchParams();
  const [days, setDays] = useState<number | null>(null);
  const [selected, setSelected] = useState<string>(sp.get("slug") || variants.find((v) => v.history.length > 1)?.slug || variants[0]?.slug || "");
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const current = variants.find((v) => v.slug === selected) ?? null;
  const filteredVariants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return variants.filter((v) => !q || v.name.toLowerCase().includes(q)).slice(0, 60);
  }, [variants, query]);

  const cut = (h: HistPoint[]) => {
    if (!days) return h;
    const c = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
    return h.filter((p) => p.date >= c);
  };

  const currentHistory = current ? cut(current.history) : [];
  const trend = current && currentHistory.length >= 2
    ? currentHistory[currentHistory.length - 1].median - currentHistory[0].median
    : null;
  const trendPct = trend != null && currentHistory[0] ? (trend / currentHistory[0].median) * 100 : null;

  const withMulti = variants.filter((v) => v.history.length > 1).length;

  // Multi-line: merge selected compare slugs into one date-indexed series
  const multiData = useMemo(() => {
    const chosen = compareSlugs.map((s) => variants.find((v) => v.slug === s)).filter((v): v is PriceGpu => !!v);
    if (chosen.length === 0) return { data: [] as Record<string, number | string>[], list: chosen };
    const dates = new Set<string>();
    for (const v of chosen) for (const p of cut(v.history)) dates.add(p.date);
    const data = [...dates].sort().map((date) => {
      const row: Record<string, number | string> = { date };
      for (const v of chosen) {
        const pt = cut(v.history).find((p) => p.date === date);
        if (pt) row[v.name] = pt.median;
      }
      return row;
    });
    return { data, list: chosen };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareSlugs, variants, days]);

  // Price comparison across retailers for current variant: use min/max spread per day
  const spreadData = currentHistory.map((p) => ({ date: p.date, min: p.min, median: p.median, max: p.max }));

  // So sánh giá giữa các nhà bán cho GPU đang chọn (dữ liệu listing thực tế từ API)
  interface RetailerOffer { retailerName: string; price: number; stockStatus: string; condition: string; url: string; warrantyMonths: number | null }
  const [offers, setOffers] = useState<RetailerOffer[] | null>(null);
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setOffers(null);
    fetch(`/api/gpus/${selected}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("fetch"))))
      .then((j) => {
        if (cancelled) return;
        const list: RetailerOffer[] = (j.listings ?? [])
          .filter((l: { condition: string; priceSale: number | null; isCurrentOffer: boolean }) => l.isCurrentOffer && l.condition === "new" && l.priceSale != null)
          .map((l: { retailerName: string; priceSale: number; stockStatus: string; condition: string; url: string; warrantyMonths: number | null }) => ({
            retailerName: l.retailerName, price: l.priceSale, stockStatus: l.stockStatus, condition: l.condition, url: l.url, warrantyMonths: l.warrantyMonths,
          }))
          // mỗi nhà bán 1 giá: lấy giá thấp nhất
          .sort((a: RetailerOffer, b: RetailerOffer) => a.price - b.price)
          .filter((o: RetailerOffer, i: number, arr: RetailerOffer[]) => arr.findIndex((x) => x.retailerName === o.retailerName) === i)
          .sort((a: RetailerOffer, b: RetailerOffer) => a.price - b.price);
        setOffers(list);
      })
      .catch(() => { if (!cancelled) setOffers([]); });
    return () => { cancelled = true; };
  }, [selected]);
  const minOfferPrice = offers && offers.length ? offers[0].price : 0;

  // New vs used (where both exist)
  const newVsUsed = useMemo(() => {
    return variants
      .filter((v) => v.priceNew && v.priceUsed)
      .map((v) => ({ name: v.name.replace(/^GeForce /, ""), "Hàng mới": v.priceNew, "Hàng cũ": v.priceUsed, brand: v.brand }))
      .sort((a, b) => (a["Hàng mới"] as number) - (b["Hàng mới"] as number))
      .slice(0, 20);
  }, [variants]);

  // Monthly-ish price per GB by VRAM (for the "price per GB" chart)
  const pricePerGb = useMemo(() => {
    return variants
      .filter((v) => v.priceNew)
      .map((v) => ({ name: v.name.replace(/^GeForce /, ""), value: Math.round((v.priceNew as number) / Math.max(1, v.vramGb)), brand: v.brand, vram: v.vramGb }))
      .sort((a, b) => a.value - b.value)
      .slice(0, 20);
  }, [variants]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-5">
        <Badge tone="accent"><LineChart className="size-3" /> Dữ liệu thực tế</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Biến động giá GPU</h1>
        <p className="mt-2 max-w-3xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Lịch sử giá được ghi từ các lần collector chạy thực tế — mỗi điểm là một ngày/nhà bán. Không có lịch sử giá giả, không nội suy.
          Hiện có {historyPoints} điểm dữ liệu cho {variantsWithPrice} phiên bản có giá; {withMulti} phiên bản đã có ≥2 ngày để vẽ xu hướng.
        </p>
      </div>

      {/* Range + gpu picker */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-1">
          {RANGES.map((r) => (
            <button key={r.label} type="button" onClick={() => setDays(r.days)} className={`rounded-lg border px-2.5 py-1 text-[12px] ${days === r.days ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]"}`} style={days === r.days ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex flex-1 items-center gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Lọc GPU…" className="h-9 w-48 rounded-lg border px-2 text-sm outline-none focus:border-[var(--accent)]" style={{ background: "var(--surface)" }} aria-label="Lọc GPU" />
          <select value={selected} onChange={(e) => setSelected(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border px-2 text-sm" style={{ background: "var(--surface)", color: "var(--text)" }} aria-label="Chọn GPU">
            {filteredVariants.map((v) => (
              <option key={v.slug} value={v.slug}>{v.name} — {v.priceNew ? fmtShortVnd(v.priceNew) : "chưa có giá"} ({v.history.length} ngày)</option>
            ))}
          </select>
        </div>
      </div>

      {variants.length === 0 ? (
        <EmptyState icon={<LineChart className="size-5" />} title="Chưa có dữ liệu giá" desc="Chạy npm run collect để thu thập dữ liệu thực tế." />
      ) : (
        <div className="space-y-5">
          {/* Current variant summary */}
          {current ? (
            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <PriceHistoryChart history={current.history} name={current.name} />
              <div className="space-y-4">
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="grid size-16 place-items-center rounded-lg p-1.5" style={{ background: "var(--surface-2)" }}>
                      <GpuImage src={current.imageUrl} alt={current.name} className="size-full object-contain" compact />
                    </div>
                    <div className="min-w-0">
                      <Link href={`/gpus/${current.slug}`} className="block truncate font-semibold hover:underline">{current.name}</Link>
                      <div className="text-[12px]" style={{ color: "var(--muted)" }}>{BRAND_LABEL[current.brand]} · {current.vramGb}GB · {current.architecture ?? "—"}</div>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>Giá median (mới)</div>
                      <div className="font-mono-num text-xl font-semibold">{current.priceNew ? fmtVnd(current.priceNew) : "Chưa có dữ liệu"}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--muted)" }}>Hàng cũ</div>
                      <div className="font-mono-num text-xl font-semibold">{current.priceUsed ? fmtVnd(current.priceUsed) : "Chưa có dữ liệu"}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
                    <Badge tone={current.freshness === "fresh" ? "ok" : "warn"}><Clock className="size-3" /> {FRESHNESS_LABEL[current.freshness]}</Badge>
                    <Badge tone="neutral">{current.sampleCount} nguồn</Badge>
                    {trend != null && trendPct != null ? (
                      <Badge tone={trend < 0 ? "ok" : trend > 0 ? "danger" : "neutral"}>
                        {trend < 0 ? <TrendingDown className="size-3" /> : trend > 0 ? <TrendingUp className="size-3" /> : <Minus className="size-3" />}
                        {trend > 0 ? "+" : ""}{trendPct.toFixed(1)}% ({currentHistory[0].date} → {currentHistory[currentHistory.length - 1].date})
                      </Badge>
                    ) : null}
                  </div>
                  {current.priceNew && current.minNew && current.maxNew && current.priceNew !== current.minNew ? (
                    <p className="mt-3 text-[12px]" style={{ color: "var(--muted)" }}>
                      Khoảng giá giữa các nhà bán: {fmtShortVnd(current.minNew)} – {fmtShortVnd(current.maxNew)} (chênh {Math.round(((current.maxNew - current.minNew) / current.minNew) * 100)}%)
                    </p>
                  ) : null}
                  <Link href={`/gpus/${current.slug}`} className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium hover:underline" style={{ color: "var(--accent)" }}>
                    Xem chi tiết & nơi bán <ArrowRight className="size-3.5" />
                  </Link>
                </Card>
                <Card className="p-4">
                  <div className="text-sm font-semibold">So sánh nhiều GPU trên 1 biểu đồ</div>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>Thêm Tối đa 5 GPU để xem cùng lúc (chỉ GPU có lịch sử). Chọn từ nút bên dưới.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {compareSlugs.map((s, i) => {
                      const v = variants.find((x) => x.slug === s);
                      return v ? (
                        <span key={s} className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]" style={{ background: "var(--surface-2)" }}>
                          <span className="size-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                          {v.name}
                          <button type="button" onClick={() => setCompareSlugs((arr) => arr.filter((x) => x !== s))} aria-label="Bỏ">×</button>
                        </span>
                      ) : null;
                    })}
                  </div>
                  <select
                    value=""
                    onChange={(e) => { if (e.target.value && compareSlugs.length < 5 && !compareSlugs.includes(e.target.value)) setCompareSlugs((a) => [...a, e.target.value]); }}
                    className="mt-2 h-9 w-full rounded-lg border px-2 text-[13px]"
                    style={{ background: "var(--surface)", color: "var(--text)" }}
                    aria-label="Thêm GPU vào biểu đồ so sánh"
                  >
                    <option value="">+ Thêm GPU để so sánh…</option>
                    {variants.filter((v) => v.history.length > 1 && !compareSlugs.includes(v.slug)).map((v) => (
                      <option key={v.slug} value={v.slug}>{v.name} ({v.history.length} ngày)</option>
                    ))}
                  </select>
                </Card>
              </div>
            </div>
          ) : null}

          {/* Multi-line comparable */}
          {multiData.list.length > 0 ? (
            <Card className="p-4">
              <h3 className="text-sm font-semibold">So sánh lịch sử giá median</h3>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Chỉ các GPU có ≥2 điểm. Khoảng trống = chưa có dữ liệu ngày đó (không nội suy).</p>
              <div className="mt-3 h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RLine data={multiData.data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} tickFormatter={(d) => String(d).slice(5)} />
                    <YAxis tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }} formatter={(v: unknown) => [fmtShortVnd(Number(v)), ""]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {multiData.list.map((v, i) => (
                      <RLine key={v.slug} type="monotone" dataKey={v.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} connectNulls={false} />
                    ))}
                  </RLine>
                </ResponsiveContainer>
              </div>
            </Card>
          ) : null}

          {/* Spread across retailers */}
          {spreadData.length > 1 ? (
            <Card className="p-4">
              <h3 className="text-sm font-semibold">Giá thấp nhất – median – cao nhất giữa các nhà bán</h3>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Mỗi ngày: min/median/max từ các nhà bán còn hàng của {current?.name}.</p>
              <div className="mt-3 h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RLine data={spreadData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} tickFormatter={(d) => String(d).slice(5)} />
                    <YAxis tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }} formatter={(v: unknown, name: unknown) => [fmtShortVnd(Number(v)), String(name)]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <RLine type="monotone" dataKey="max" name="Cao nhất" stroke="#f87171" strokeWidth={1.5} dot={false} strokeDasharray="4 3" />
                    <RLine type="monotone" dataKey="median" name="Median" stroke="#2dd4bf" strokeWidth={2.5} dot={false} />
                    <RLine type="monotone" dataKey="min" name="Thấp nhất" stroke="#4ade80" strokeWidth={1.5} dot={false} strokeDasharray="4 3" />
                  </RLine>
                </ResponsiveContainer>
              </div>
            </Card>
          ) : null}

          {/* So sánh giá giữa các nhà bán — cho GPU đang chọn */}
          <Card className="p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">So sánh giá giữa các nhà bán — {current?.name ?? "—"}</h3>
                <p className="text-[11px]" style={{ color: "var(--muted)" }}>Mỗi cửa hàng lấy một giá mua rời thấp nhất. Cùng GPU nhưng có thể khác hãng card, tản nhiệt hoặc bản OC.{" "}{current && <Link className="font-semibold text-[var(--accent)] hover:underline" href={`/gpus/${current.slug}#phien-ban`}>So sánh phiên bản và nơi bán →</Link>}</p>
              </div>
              {offers && offers.length > 0 ? (
                <Badge tone="neutral">{offers.length} nhà bán · chênh {Math.round(((offers[offers.length - 1].price - minOfferPrice) / Math.max(1, minOfferPrice)) * 100)}%</Badge>
              ) : null}
            </div>
            {offers === null ? (
              <div className="mt-3 grid h-[200px] place-items-center rounded-lg text-[12px]" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>Đang tải dữ liệu nhà bán…</div>
            ) : offers.length === 0 ? (
              <div className="mt-3 grid h-[200px] place-items-center rounded-lg text-center text-[12px]" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
                Chưa có nhà bán nào niêm yết giá hàng mới còn hàng cho phiên bản này.
              </div>
            ) : (
              <div className="mt-3" style={{ height: Math.max(180, offers.length * 34 + 40) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={offers} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barSize={18}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" domain={["dataMin - 500000", "dataMax + 500000"]} tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(1)}tr`} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="retailerName" width={132} interval={0} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }}
                      formatter={(v: unknown) => [fmtShortVnd(Number(v)), "Giá"] as [string, string]}
                    />
                    <Bar dataKey="price" radius={[0, 5, 5, 0]}>
                      {offers.map((o, i) => (
                        <Cell key={o.retailerName} fill={i === 0 ? "#2dd4bf" : o.price > (current?.priceNew ?? o.price) ? "#f87171" : "#4ade80"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* New vs used */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h3 className="text-sm font-semibold">So sánh giá hàng mới và hàng cũ</h3>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Chỉ các phiên bản có cả 2 loại giá. Cũ/mới tách tuyệt đối, không trộn.</p>
              {newVsUsed.length === 0 ? (
                <div className="grid h-[220px] place-items-center rounded-lg text-center text-[12px]" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
                  Chưa có đủ dữ liệu hàng cũ để so sánh (collector chưa ghi nhận listing hàng cũ có giá).
                </div>
              ) : (
                <div className="mt-3 h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={newVsUsed} margin={{ top: 8, right: 8, bottom: 30, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 9, fill: "var(--muted)" }} angle={-25} textAnchor="end" height={50} interval={0} stroke="var(--border)" tickLine={false} axisLine={false} />
                      <YAxis tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} width={40} />
                      <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }} formatter={(v: unknown, n: unknown) => [fmtShortVnd(Number(v)), String(n)]} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Hàng mới" fill="#2dd4bf" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Hàng cũ" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card className="p-4">
              <h3 className="text-sm font-semibold">Giá trên mỗi GB VRAM (top 20 rẻ nhất)</h3>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>Triệu đồng / GB. Càng thấp càng rẻ theo dung lượng.</p>
              <div className="mt-3 h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={pricePerGb} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(1)}tr`} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} width={120} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }} formatter={(v: unknown) => [`${fmtShortVnd(Number(v))}/GB`, "Giá/GB"]} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {pricePerGb.map((b, i) => (
                        <Cell key={i} fill={b.brand === "nvidia" ? "#4ade80" : b.brand === "amd" ? "#f87171" : "#22d3ee"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <p className="flex items-start gap-1.5 text-[12px]" style={{ color: "var(--muted)" }}>
            <Info className="mt-0.5 size-3.5 shrink-0" />
            Lịch sử giá hiện được thu thập hằng ngày bởi collector. Vì dự án mới được triển khai, đa số phiên bản mới có 1 điểm dữ liệu (hôm nay) và sẽ đầy dần theo thời gian — chúng tôi không tạo lịch sử giả để lấp biểu đồ.
          </p>
        </div>
      )}
    </div>
  );
}

