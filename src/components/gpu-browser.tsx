"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search, LayoutGrid, Table2, Download, SlidersHorizontal, X, ArrowUpDown, ArrowUp, ArrowDown,
  Heart, Plus, Check, ChevronLeft, ChevronRight, Scale, Sparkles, Clock, Trash2, ExternalLink,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, fmtShortVnd, BRAND_LABEL, SEGMENT_LABEL, FRESHNESS_LABEL } from "@/components/ui";
import { GpuImage } from "@/components/gpu-image";
import { useCompare, useFavorites } from "@/lib/client-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PAGE_SIZE, catalogPage, catalogUrl } from "@/lib/catalog";

export interface BrowserGpu {
  slug: string;
  name: string;
  brand: string;
  family: string;
  series: string;
  segment: string;
  architecture: string | null;
  launchDate: string | null;
  vramGb: number;
  memoryType: string | null;
  memoryBandwidthGbs: number | null;
  memoryBusBits: number | null;
  cudaCores: number | null;
  streamProcessors: number | null;
  xeCores: number | null;
  tdpW: number | null;
  fp32Tflops: number | null;
  fp16Tflops: number | null;
  fp8Tflops: number | null;
  aiScore: number;
  aiTier: string;
  aiLabel: string;
  priceNew: number | null;
  priceUsed: number | null;
  minNew: number | null;
  maxNew: number | null;
  sampleCount: number;
  pricePerGb: number | null;
  confidence: number;
  freshness: string;
  computedAt: string | null;
  bestOfferUrl: string | null;
  bestOfferRetailer: string | null;
  imageUrl: string | null;
  imageSource: string | null;
  listingCount: number;
  psuRecommendedW: number | null;
  pcie: string | null;
  chipSlug: string;
}

type SortKey = "name" | "price" | "vram" | "ai" | "pricePerGb" | "bandwidth" | "tdp" | "launch";
type SortDir = "asc" | "desc";

const BRAND_TONE: Record<string, "ok" | "danger" | "info" | "neutral"> = { nvidia: "ok", amd: "danger", intel: "info" };

export function GpuBrowser({ gpus }: { gpus: BrowserGpu[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fav = useFavorites();
  const cmp = useCompare();

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [brands, setBrands] = useState<string[]>(searchParams.get("brand")?.split(",").filter(Boolean) ?? []);
  const [segments, setSegments] = useState<string[]>(searchParams.get("segment")?.split(",").filter(Boolean) ?? []);
  const [series, setSeries] = useState<string[]>(searchParams.get("series")?.split(",").filter(Boolean) ?? []);
  const [vramMin, setVramMin] = useState<number>(Number(searchParams.get("vramMin")) || 0);
  const [priceMin, setPriceMin] = useState<number>(Number(searchParams.get("priceMin")) || 0);
  const [priceMax, setPriceMax] = useState<number>(Number(searchParams.get("priceMax")) || 0);
  const hasQuotes = gpus.some((gpu) => gpu.priceNew != null);
  const [onlyPriced, setOnlyPriced] = useState(hasQuotes && searchParams.get("priced") !== "0");
  const [onlyAvailable, setOnlyAvailable] = useState(hasQuotes && searchParams.get("stock") !== "0");
  const [sort, setSort] = useState<SortKey>((searchParams.get("sort") as SortKey) || "price");
  const [dir, setDir] = useState<SortDir>((searchParams.get("dir") as SortDir) || "asc");
  const [view, setView] = useState<"grid" | "table">((searchParams.get("view") as "grid" | "table") || "grid");
  const page = catalogPage(searchParams.get("page"));
  const [showFilters, setShowFilters] = useState(false);

  const seriesOptions = useMemo(() => [...new Set(gpus.map((g) => g.series))].sort(), [gpus]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let list = gpus.filter((g) => {
      if (ql && !`${g.name} ${g.slug} ${g.series} ${g.architecture ?? ""}`.toLowerCase().includes(ql)) return false;
      if (brands.length && !brands.includes(g.brand)) return false;
      if (segments.length && !segments.includes(g.segment)) return false;
      if (series.length && !series.includes(g.series)) return false;
      if (vramMin > 0 && g.vramGb < vramMin) return false;
      if (onlyPriced && g.priceNew == null) return false;
      if (onlyAvailable && g.listingCount === 0) return false;
      if (priceMin > 0 && (g.priceNew == null || g.priceNew < priceMin)) return false;
      if (priceMax > 0 && (g.priceNew == null || g.priceNew > priceMax)) return false;
      return true;
    });
    const mul = dir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const va = sortVal(a, sort);
      const vb = sortVal(b, sort);
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === "string" && typeof vb === "string") return va.localeCompare(vb) * mul;
      return ((va as number) - (vb as number)) * mul;
    });
    return list;
  }, [gpus, q, brands, segments, series, vramMin, priceMin, priceMax, onlyPriced, onlyAvailable, sort, dir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  // Real page links work without JS. Only a filter change should reset the page;
  // a direct visit to ?page=2 must keep the same results through hydration.
  const filters = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (brands.length) p.set("brand", brands.join(","));
    if (segments.length) p.set("segment", segments.join(","));
    if (series.length) p.set("series", series.join(","));
    if (vramMin) p.set("vramMin", String(vramMin));
    if (priceMin) p.set("priceMin", String(priceMin));
    if (priceMax) p.set("priceMax", String(priceMax));
    if (hasQuotes && !onlyPriced) p.set("priced", "0");
    if (hasQuotes && !onlyAvailable) p.set("stock", "0");
    if (sort !== "price") p.set("sort", sort);
    if (dir !== "asc") p.set("dir", dir);
    if (view !== "grid") p.set("view", view);
    return p.toString();
  }, [q, brands, segments, series, vramMin, priceMin, priceMax, hasQuotes, onlyPriced, onlyAvailable, sort, dir, view]);
  const previousFilters = useRef(filters);
  useEffect(() => {
    if (previousFilters.current === filters) return;
    previousFilters.current = filters;
    router.replace(catalogUrl(1, filters), { scroll: false });
  }, [filters, router]);

  const toggleArr = (arr: string[], set: (v: string[]) => void, val: string) => {
    set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const reset = () => {
    setQ(""); setBrands([]); setSegments([]); setSeries([]); setVramMin(0); setPriceMin(0); setPriceMax(0);
    setOnlyPriced(hasQuotes); setOnlyAvailable(hasQuotes); setSort("price"); setDir("asc");
  };

  const activeFilterCount = (brands.length ? 1 : 0) + (segments.length ? 1 : 0) + (series.length ? 1 : 0) + (vramMin ? 1 : 0) + (priceMin ? 1 : 0) + (priceMax ? 1 : 0) + (!onlyPriced ? 1 : 0) + (!onlyAvailable ? 1 : 0);

  const exportCsv = useCallback(() => {
    const header = ["Tên GPU", "Hãng", "Series", "Phân khúc", "Kiến trúc", "VRAM (GB)", "Loại bộ nhớ", "Băng thông (GB/s)", "CUDA/SP/Xe", "TDP (W)", "FP32 (TFLOPS)", "FP16 (TFLOPS)", "FP8 (TFLOPS)", "Điểm AI", "Giá giá mới median (VND)", "Giá thấp nhất", "Giá cao nhất", "Số nguồn", "Giá/GB", "Ngày ra mắt", "URL chi tiết"];
    const rows = filtered.map((g) => [
      g.name, BRAND_LABEL[g.brand] ?? g.brand, g.series, SEGMENT_LABEL[g.segment] ?? g.segment, g.architecture ?? "",
      g.vramGb, g.memoryType ?? "", g.memoryBandwidthGbs ?? "", g.cudaCores ?? g.streamProcessors ?? g.xeCores ?? "",
      g.tdpW ?? "", g.fp32Tflops ?? "", g.fp16Tflops ?? "", g.fp8Tflops ?? "", g.aiScore,
      g.priceNew ?? "", g.minNew ?? "", g.maxNew ?? "", g.sampleCount, g.pricePerGb ?? "", g.launchDate ?? "",
      `/gpus/${g.slug}`,
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gpu-insights-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất ${filtered.length} dòng CSV`);
  }, [filtered]);

  const shareUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Đã sao chép URL bộ lọc");
    } catch {
      toast.error("Không thể sao chép URL");
    }
  }, []);

  const onSort = (k: SortKey) => {
    if (sort === k) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(k);
      setDir(k === "name" || k === "vram" || k === "ai" ? "desc" : "asc");
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Danh sách GPU</h1>
          <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
            {gpus.length} phiên bản desktop · {filtered.length} phù hợp bộ lọc hiện tại · giá trung vị từ nhà bán báo còn hàng
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={shareUrl}><ExternalLink className="size-3.5" /> Chia sẻ bộ lọc</Button>
          <Button size="sm" variant="outline" onClick={exportCsv}><Download className="size-3.5" /> Xuất CSV</Button>
          <div className="flex overflow-hidden rounded-lg border">
            <button type="button" onClick={() => setView("grid")} className={cn("grid h-8 w-9 place-items-center text-[13px]", view === "grid" ? "font-semibold" : "text-[var(--muted)]")} style={view === "grid" ? { background: "var(--surface-2)" } : undefined} aria-label="Xem dạng lưới" title="Dạng lưới">
              <LayoutGrid className="size-4" />
            </button>
            <button type="button" onClick={() => setView("table")} className={cn("grid h-8 w-9 place-items-center text-[13px]", view === "table" ? "font-semibold" : "text-[var(--muted)]")} style={view === "table" ? { background: "var(--surface-2)" } : undefined} aria-label="Xem dạng bảng" title="Dạng bảng">
              <Table2 className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên GPU, ví dụ: RTX 5060 Ti, RX 9070 XT, Arc B580…"
            className="h-10 w-full rounded-lg border pl-9 pr-9 text-sm outline-none transition focus:border-[var(--accent)]"
            style={{ background: "var(--surface)" }}
            aria-label="Tìm kiếm GPU"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]" aria-label="Xóa tìm kiếm">
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={showFilters ? "primary" : "outline"} onClick={() => setShowFilters((v) => !v)}>
            <SlidersHorizontal className="size-3.5" /> Bộ lọc{activeFilterCount ? ` (${activeFilterCount})` : ""}
          </Button>
          <select
            value={`${sort}:${dir}`}
            onChange={(e) => {
              const [s, d] = e.target.value.split(":");
              setSort(s as SortKey);
              setDir(d as SortDir);
            }}
            className="h-8 rounded-lg border px-2 text-[13px] outline-none"
            style={{ background: "var(--surface)", color: "var(--text)" }}
            aria-label="Sắp xếp"
          >
            <option value="price:asc">Giá: thấp → cao</option>
            <option value="price:desc">Giá: cao → thấp</option>
            <option value="ai:desc">Điểm AI: cao → thấp</option>
            <option value="vram:desc">VRAM: cao → thấp</option>
            <option value="pricePerGb:asc">Giá/GB: thấp → cao</option>
            <option value="bandwidth:desc">Băng thông: cao → thấp</option>
            <option value="tdp:asc">TDP: thấp → cao</option>
            <option value="launch:desc">Mới ra mắt</option>
            <option value="name:asc">Tên A → Z</option>
          </select>
          {activeFilterCount > 0 ? (
            <Button size="sm" variant="ghost" onClick={reset}><Trash2 className="size-3.5" /> Xóa lọc</Button>
          ) : null}
        </div>
      </div>

      {/* Filter panel */}
      {showFilters ? (
        <Card className="mb-5 p-4">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Hãng</div>
              <div className="flex flex-wrap gap-1.5">
                {["nvidia", "amd", "intel"].map((b) => (
                  <button key={b} type="button" onClick={() => toggleArr(brands, setBrands, b)} className={cn("rounded-lg border px-2.5 py-1 text-[12px] transition", brands.includes(b) ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={brands.includes(b) ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                    {BRAND_LABEL[b]} ({gpus.filter((g) => g.brand === b).length})
                  </button>
                ))}
              </div>
              <div className="mb-2 mt-4 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Phân khúc</div>
              <div className="flex flex-wrap gap-1.5">
                {["gaming", "workstation", "datacenter"].map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(segments, setSegments, s)} className={cn("rounded-lg border px-2.5 py-1 text-[12px] transition", segments.includes(s) ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={segments.includes(s) ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                    {SEGMENT_LABEL[s]} ({gpus.filter((g) => g.segment === s).length})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Dung lượng VRAM tối thiểu</div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 6, 8, 12, 16, 24, 32, 48].map((v) => (
                  <button key={v} type="button" onClick={() => setVramMin(v)} className={cn("rounded-lg border px-2.5 py-1 text-[12px]", vramMin === v ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={vramMin === v ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                    {v === 0 ? "Tất cả" : `≥ ${v}GB`}
                  </button>
                ))}
              </div>
              <div className="mb-2 mt-4 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Hiển thị</div>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={onlyPriced} onChange={(e) => setOnlyPriced(e.target.checked)} className="accent-[var(--accent)]" />
                Chỉ GPU đã có giá
              </label>
              <label className="mt-1.5 flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} className="accent-[var(--accent)]" />
                Chỉ GPU đang có sản phẩm ở nhà bán
              </label>
            </div>

            <div>
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Khoảng giá (triệu ₫)</div>
              <div className="flex items-center gap-2">
                <input type="number" min={0} value={priceMin ? priceMin / 1_000_000 : ""} onChange={(e) => setPriceMin(Math.max(0, Number(e.target.value) * 1_000_000))} placeholder="Từ" className="h-9 w-full rounded-lg border px-2 text-sm outline-none" style={{ background: "var(--surface)" }} aria-label="Giá tối thiểu (triệu)" />
                <span style={{ color: "var(--muted)" }}>–</span>
                <input type="number" min={0} value={priceMax ? priceMax / 1_000_000 : ""} onChange={(e) => setPriceMax(Math.max(0, Number(e.target.value) * 1_000_000))} placeholder="Đến" className="h-9 w-full rounded-lg border px-2 text-sm outline-none" style={{ background: "var(--surface)" }} aria-label="Giá tối đa (triệu)" />
              </div>
            </div>

            <div>
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Series</div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {seriesOptions.map((s) => (
                  <button key={s} type="button" onClick={() => toggleArr(series, setSeries, s)} className={cn("rounded-lg border px-2 py-0.5 text-[11px]", series.includes(s) ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]")} style={series.includes(s) ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Active filter chips */}
      {activeFilterCount > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[12px]">
          {brands.map((b) => <Chip key={b} onRemove={() => toggleArr(brands, setBrands, b)}>{BRAND_LABEL[b]}</Chip>)}
          {segments.map((s) => <Chip key={s} onRemove={() => toggleArr(segments, setSegments, s)}>{SEGMENT_LABEL[s]}</Chip>)}
          {series.map((s) => <Chip key={s} onRemove={() => toggleArr(series, setSeries, s)}>{s}</Chip>)}
          {vramMin ? <Chip onRemove={() => setVramMin(0)}>VRAM ≥ {vramMin}GB</Chip> : null}
          {priceMin ? <Chip onRemove={() => setPriceMin(0)}>Giá ≥ {fmtShortVnd(priceMin)}</Chip> : null}
          {priceMax ? <Chip onRemove={() => setPriceMax(0)}>Giá ≤ {fmtShortVnd(priceMax)}</Chip> : null}
          {!onlyPriced ? <Chip onRemove={() => setOnlyPriced(true)}>Kể cả chưa có giá</Chip> : null}
          {!onlyAvailable ? <Chip onRemove={() => setOnlyAvailable(true)}>Kể cả không có sản phẩm</Chip> : null}
        </div>
      ) : null}

      {/* Results */}
      {filtered.length === 0 ? (
        <EmptyState
          title="Không có GPU nào phù hợp"
          desc="Thử nới rộng bộ lọc hoặc xóa từ khóa tìm kiếm."
          icon={<Search className="size-5" />}
          action={<Button size="sm" variant="outline" onClick={reset}>Xóa bộ lọc</Button>}
        />
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageItems.map((g) => (
            <BrowserCard key={g.slug} g={g} isFav={fav.has(g.slug)} onFav={() => fav.toggle(g.slug)} inCmp={cmp.has(g.slug)} onCmp={() => { const ok = cmp.toggle(g.slug); if (!ok) toast.error(`Chỉ so sánh tối đa ${cmp.max} GPU`); }} />
          ))}
        </div>
      ) : (
        <div className="gi-card overflow-x-auto">
          <table className="gi-table w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="border-b text-left">
                <Th onClick={() => onSort("name")} active={sort === "name"} dir={dir}>GPU</Th>
                <Th onClick={() => onSort("vram")} active={sort === "vram"} dir={dir}>VRAM</Th>
                <Th onClick={() => onSort("bandwidth")} active={sort === "bandwidth"} dir={dir}>Băng thông</Th>
                <Th onClick={() => onSort("ai")} active={sort === "ai"} dir={dir}>Điểm AI</Th>
                <Th onClick={() => onSort("price")} active={sort === "price"} dir={dir} className="text-right">Giá median</Th>
                <Th onClick={() => onSort("pricePerGb")} active={sort === "pricePerGb"} dir={dir} className="text-right">Giá/GB</Th>
                <Th onClick={() => onSort("tdp")} active={sort === "tdp"} dir={dir} className="text-right">TDP</Th>
                <Th className="text-right">Nguồn</Th>
                <Th className="text-center">So sánh</Th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((g) => (
                <tr key={g.slug} className="border-b transition hover:bg-[var(--surface-2)] last:border-0">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <button type="button" onClick={() => { fav.toggle(g.slug); }} className="shrink-0" aria-label={fav.has(g.slug) ? "Bỏ yêu thích" : "Thêm yêu thích"}>
                        <Heart className={cn("size-4", fav.has(g.slug) ? "fill-[var(--danger)] text-[var(--danger)]" : "text-[var(--muted)]")} />
                      </button>
                      <div className="min-w-0">
                        <Link href={`/gpus/${g.slug}`} className="block truncate font-medium hover:underline">{g.name}</Link>
                        <div className="text-[11px]" style={{ color: "var(--muted)" }}>{BRAND_LABEL[g.brand]} · {g.series} · {g.architecture ?? "—"}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono-num">{g.vramGb}GB <span className="text-[11px]" style={{ color: "var(--muted)" }}>{g.memoryType ?? ""}</span></td>
                  <td className="px-3 py-2.5 font-mono-num">{g.memoryBandwidthGbs ? `${g.memoryBandwidthGbs} GB/s` : "Chưa có dữ liệu"}</td>
                  <td className="px-3 py-2.5"><span className="font-mono-num font-semibold" style={{ color: "var(--accent)" }}>{g.aiScore}</span></td>
                  <td className="px-3 py-2.5 text-right">
                    {g.priceNew != null ? (
                      <div>
                        <div className="font-mono-num font-semibold">{fmtShortVnd(g.priceNew)}</div>
                        <div className="text-[11px]" style={{ color: g.freshness === "fresh" ? "var(--muted)" : "var(--warn)" }}>{g.sampleCount} nguồn{g.freshness !== "fresh" ? ` · ${FRESHNESS_LABEL[g.freshness]}` : ""}</div>
                      </div>
                    ) : (
                      <span style={{ color: "var(--muted)" }}>Chưa có dữ liệu</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">{g.pricePerGb ? fmtShortVnd(g.pricePerGb) : "—"}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num">{g.tdpW ? `${g.tdpW}W` : "—"}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num">{g.sampleCount}</td>
                  <td className="px-3 py-2.5 text-center">
                    <button type="button" onClick={() => { const ok = cmp.toggle(g.slug); if (!ok) toast.error(`Chỉ so sánh tối đa ${cmp.max} GPU`); }} className="inline-grid size-7 place-items-center rounded-md border transition hover:bg-[var(--surface)]" aria-label="Thêm vào so sánh">
                      {cmp.has(g.slug) ? <Check className="size-3.5" style={{ color: "var(--accent)" }} /> : <Plus className="size-3.5 text-[var(--muted)]" />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {filtered.length > PAGE_SIZE ? (
        <nav aria-label="Phân trang GPU" className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px]" style={{ color: "var(--muted)" }}>
            Trang {curPage} / {totalPages} · hiển thị {(curPage - 1) * PAGE_SIZE + 1}–{Math.min(curPage * PAGE_SIZE, filtered.length)} trong {filtered.length}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {curPage > 1 && <Link href={catalogUrl(curPage - 1, filters)} prefetch={false} rel="prev" className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[13px]"><ChevronLeft className="size-4" /> Trước</Link>}
            {getPageNums(curPage, totalPages).map((n, i) =>
              n === "…" ? (
                <span key={`e${i}`} className="px-1 text-[13px]" style={{ color: "var(--muted)" }}>…</span>
              ) : (
                <Link key={n} href={catalogUrl(n, filters)} prefetch={false} aria-current={curPage === n ? "page" : undefined}
                  className={cn("grid size-8 place-items-center rounded-lg border text-[13px]", curPage === n ? "font-semibold" : "text-[var(--muted)]")}
                  style={curPage === n ? { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--accent)" } : undefined}>
                  {n}
                </Link>
              ),
            )}
            {curPage < totalPages && <Link href={catalogUrl(curPage + 1, filters)} prefetch={false} rel="next" className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[13px]">Sau <ChevronRight className="size-4" /></Link>}
          </div>
        </nav>
      ) : null}

      {/* Compare floating bar */}
      {cmp.compare.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t px-4 py-3 shadow-2xl" style={{ background: "var(--surface)" }}>
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2">
            <Scale className="size-4" style={{ color: "var(--accent)" }} />
            <span className="text-[13px] font-medium">So sánh ({cmp.compare.length}/{cmp.max}):</span>
            <div className="flex flex-1 flex-wrap gap-1.5">
              {cmp.compare.map((slug) => (
                <span key={slug} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px]" style={{ background: "var(--surface-2)" }}>
                  {gpus.find((g) => g.slug === slug)?.name ?? slug}
                  <button type="button" onClick={() => cmp.remove(slug)} aria-label="Bỏ khỏi so sánh"><X className="size-3.5" /></button>
                </span>
              ))}
            </div>
            <Button size="sm" variant="ghost" onClick={cmp.clear}>Xóa</Button>
            <Link href={`/compare?gpus=${cmp.compare.join(",")}`}><Button size="sm" variant="primary">So sánh ngay <ChevronRight className="size-4" /></Button></Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Th({ children, onClick, active, dir, className }: { children: React.ReactNode; onClick?: () => void; active?: boolean; dir?: SortDir; className?: string }) {
  return (
    <th className={cn("px-3 py-2.5", className)}>
      {onClick ? (
        <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-[var(--text)]">
          {children}
          {active ? dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3 opacity-50" />}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
      {children}
      <button type="button" onClick={onRemove} aria-label="Bỏ lọc"><X className="size-3" /></button>
    </span>
  );
}

function BrowserCard({ g, isFav, onFav, inCmp, onCmp }: { g: BrowserGpu; isFav: boolean; onFav: () => void; inCmp: boolean; onCmp: () => void }) {
  return (
    <div className="gi-card group flex flex-col overflow-hidden transition-colors hover:border-[var(--accent)]/40">
      <div className="flex items-start justify-between gap-2 px-4 pt-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={BRAND_TONE[g.brand] ?? "neutral"}>{BRAND_LABEL[g.brand] ?? g.brand}</Badge>
          <span className="text-[11px]" style={{ color: "var(--muted)" }}>{g.series}</span>
          {g.segment !== "gaming" ? <Badge tone="violet">{SEGMENT_LABEL[g.segment]}</Badge> : null}
        </div>
        <div className="flex items-center gap-0.5">
          <button type="button" onClick={onFav} className="grid size-7 place-items-center rounded-md transition hover:bg-[var(--surface-2)]" aria-label={isFav ? "Bỏ yêu thích" : "Thêm yêu thích"}>
            <Heart className={cn("size-4", isFav ? "fill-[var(--danger)] text-[var(--danger)]" : "text-[var(--muted)]")} />
          </button>
          <button type="button" onClick={onCmp} className="grid size-7 place-items-center rounded-md transition hover:bg-[var(--surface-2)]" aria-label={inCmp ? "Bỏ khỏi so sánh" : "Thêm vào so sánh"} title={inCmp ? "Bỏ khỏi so sánh" : "Thêm vào so sánh"}>
            {inCmp ? <Check className="size-4" style={{ color: "var(--accent)" }} /> : <Plus className="size-4 text-[var(--muted)]" />}
          </button>
        </div>
      </div>

      <Link href={`/gpus/${g.slug}`} className="px-4 pt-3">
        <div className="grid h-32 place-items-center rounded-lg p-2" style={{ background: "var(--surface-2)" }}>
          <GpuImage src={g.imageUrl} alt={g.name} className="max-h-28 w-full object-contain" compact />
        </div>
        <h3 className="mt-3 line-clamp-1 text-[15px] font-semibold tracking-tight group-hover:underline">{g.name}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]" style={{ color: "var(--muted)" }}>
          <span>{g.vramGb}GB {g.memoryType ?? ""}</span>
          {g.memoryBandwidthGbs ? <><span>·</span><span>{g.memoryBandwidthGbs} GB/s</span></> : null}
          {g.architecture ? <><span>·</span><span>{g.architecture}</span></> : null}
          {g.tdpW ? <><span>·</span><span>{g.tdpW}W</span></> : null}
        </div>
      </Link>

      <div className="mt-auto px-4 pb-4 pt-3">
        <div className="flex items-end justify-between gap-2 border-t pt-3">
          <div>
            {g.priceNew != null ? (
              <>
                <div className="font-mono-num text-lg font-semibold tracking-tight">{fmtShortVnd(g.priceNew)}</div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  {g.sampleCount} nguồn{g.sampleCount === 1 ? " · chưa đủ đối chiếu" : ""}
                  {g.freshness !== "fresh" ? <> · <span style={{ color: "var(--warn)" }}><Clock className="mr-0.5 inline size-3 -mt-0.5" />{FRESHNESS_LABEL[g.freshness]}</span></> : null}
                </div>
              </>
            ) : (
              <div className="text-[13px]" style={{ color: "var(--muted)" }}>{g.listingCount === 0 ? "Chưa có dữ liệu giá" : "Chưa có giá thị trường"}</div>
            )}
          </div>
          <div className="text-right">
            <div className="font-mono-num text-base font-semibold" style={{ color: "var(--accent)" }}>
              <Sparkles className="mr-0.5 inline size-3.5 -mt-0.5" />{g.aiScore}
            </div>
            <div className="text-[10px]" style={{ color: "var(--muted)" }}>{g.aiLabel}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function sortVal(g: BrowserGpu, key: SortKey): number | string | null {
  switch (key) {
    case "name": return g.name;
    case "price": return g.priceNew;
    case "vram": return g.vramGb;
    case "ai": return g.aiScore;
    case "pricePerGb": return g.pricePerGb;
    case "bandwidth": return g.memoryBandwidthGbs;
    case "tdp": return g.tdpW;
    case "launch": return g.launchDate ? new Date(g.launchDate).getTime() : null;
  }
}

function getPageNums(cur: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  if (cur > 3) out.push("…");
  for (let i = Math.max(2, cur - 1); i <= Math.min(total - 1, cur + 1); i++) out.push(i);
  if (cur < total - 2) out.push("…");
  out.push(total);
  return out;
}
