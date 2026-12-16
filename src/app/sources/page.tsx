import { pageMetadata } from "@/server/seo";
import Link from "next/link";
import { Database, ExternalLink, ShieldCheck, Calculator, Info, CheckCircle2, AlertTriangle, XCircle, Layers, Store, Cpu, Sparkles } from "lucide-react";
import { getStats, getRetailers, getLastCollectTime, getCoverageBySeries } from "@/server/queries";
import { Badge, Card } from "@/components/ui";
import { fmtNum, fmtDateTime, BRAND_LABEL, SEGMENT_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata("/sources");

const SPEC_SOURCES = [
  { name: "Wikipedia — List of Nvidia graphics processing units", url: "https://en.wikipedia.org/wiki/List_of_Nvidia_graphics_processing_units", covers: "GeForce GTX 16 / RTX 20 / 30 / 40 / 50, Quadro RTX, RTX A, RTX Ada, RTX PRO Blackwell, Data Center (T4, A100, H100, L40S…)" },
  { name: "Wikipedia — List of AMD graphics processing units", url: "https://en.wikipedia.org/wiki/List_of_AMD_graphics_processing_units", covers: "Radeon RX 5000 / 6000 / 7000 / 9000, Radeon Pro W7000 (bảng template riêng)" },
  { name: "Wikipedia — Intel Arc", url: "https://en.wikipedia.org/wiki/Intel_Arc", covers: "Arc A Series, Arc B Series (desktop)" },
  { name: "AMD — Radeon AI PRO R9700 (trang chính thức)", url: "https://www.amd.com/en/products/graphics/workstations/radeon-ai-pro/ai-9000-series/amd-radeon-ai-pro-r9700.html", covers: "Radeon AI PRO R9700: 4096 SP, 64 CU, 32GB GDDR6, 640 GB/s, 300W TBP, 750W PSU, FP32/FP16 47.8 TFLOPS, FP16 Matrix 191 TFLOPS, FP8 383 TFLOPS, INT8 383 TOPS" },
];

const TASKS: { key: string; label: string; desc: string }[] = [
  { key: "normalize", label: "Chuẩn hoá tên GPU", desc: "parseGpuName() nhận diện chipset, VRAM, hãng, dạng laptop/bundle/phụ kiện. VD “VGA ASUS DUAL GeForce RTX 4060 Ti 8GB OC” → chipset GeForce RTX 4060 Ti, VRAM 8." },
  { key: "variants", label: "Phân biệt biến thể VRAM", desc: "Mỗi cặp (chipset, VRAM) là một phiên bản riêng: RTX 4060 Ti 8GB ≠ RTX 4060 Ti 16GB; RTX 5060 Ti 8GB ≠ 16GB; RTX 5090 32GB vs RTX 5090 D V2 24GB." },
  { key: "price", label: "Phân tích giá VNĐ", desc: "parseVndPrice(): đọc định dạng “30.990.000đ”, “2,399,000 ₫”, “2399000”; trả null với giá < 300k hoặc > 1.5 tỷ." },
  { key: "invalid", label: "Loại bỏ giá không hợp lệ", desc: "Loại: 0đ, “liên hệ”, đặt cọc, trả góp/tháng, giá máy nguyên bộ, “chỉ bán kèm build PC”, sản phẩm hết hàng." },
  { key: "median", label: "Tính Median", desc: "median(): trung vị; mảng chẵn lấy trung bình cộng 2 phần tử giữa. Kèm min / max / avg / count." },
  { key: "outlier", label: "Xử lý giá bất thường", desc: "detectOutliers(): MAD (median absolute deviation) — điểm lệch > 3.5×MAD bị loại khỏi thống kê. Mỗi nhà bán chỉ lấy 1 giá (thấp nhất) tránh tính trùng." },
  { key: "used", label: "Phân loại giá cũ", desc: "condition: new | used | refurbished. Hàng cũ tách riêng, không trộn vào giá thị trường hàng mới." },
  { key: "confidence", label: "Độ tin cậy", desc: "1 nguồn = 0.35 (ghi rõ “chưa đủ đối chiếu”) · 2 nguồn = 0.65 · ≥3 nguồn = 0.9; giá >24h giảm 50%; >72h không còn là giá hiện tại." },
  { key: "vram", label: "Công thức tính VRAM", desc: "weights = params × bytes/param; KV cache = 2 × layers × kv_heads × head_dim × context × batch × 2B; overhead = max(0.6GB, 8%). Xem trang Tính VRAM." },
  { key: "advisor", label: "Thuật toán đề xuất GPU", desc: "Lọc theo ngân sách/VRAM/PSU/hãng/nhu cầu → chấm điểm tổng thể, tiết kiệm, AI, lâu dài, nâng cấp. Không ưu tiên hãng." },
];

export default async function SourcesPage() {
  const stats = getStats();
  const retailers = getRetailers();
  const lastCollect = getLastCollectTime();
  const coverage = getCoverageBySeries();

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <Badge tone="accent"><Database className="size-3" /> Minh bạch dữ liệu</Badge>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Nguồn dữ liệu & phương pháp đánh giá</h1>
        <p className="mt-2 max-w-3xl text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
          Mọi con số trên GPU Insights đều đến từ nguồn thực tế và có thể kiểm chứng. Không có giá, benchmark, thông số hay hình ảnh nào được bịa đặt.
          Trường thiếu dữ liệu hiển thị “Chưa có dữ liệu”.
        </p>
      </div>

      {/* Stats strip */}
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          ["Chipset GPU", fmtNum(stats.chips)],
          ["Phiên bản thương mại", fmtNum(stats.variants)],
          ["Nhà bán lẻ", `${stats.retailersActive}/${stats.retailers}`],
          ["Sản phẩm (listing)", fmtNum(stats.listings)],
          ["Listing khớp danh mục", fmtNum(stats.listingsMatched)],
          ["Listing có giá hiện tại", fmtNum(stats.listingsWithPrice)],
          ["Listing có ảnh thật", fmtNum(stats.listingsWithImage)],
          ["Điểm lịch sử giá", fmtNum(stats.historyPoints)],
        ].map(([l, v]) => (
          <Card key={l as string} className="p-3">
            <div className="text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>{l}</div>
            <div className="font-mono-num mt-1 text-xl font-semibold">{v}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
        {/* Sources */}
        <section className="min-w-0">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold tracking-tight"><Cpu className="size-5" /> Nguồn thông số kỹ thuật</h2>
          <div className="space-y-3">
            {SPEC_SOURCES.map((s) => (
              <Card key={s.url} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold">{s.name}</h3>
                  <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" aria-label="Mở nguồn"><ExternalLink className="size-4 shrink-0" style={{ color: "var(--accent)" }} /></a>
                </div>
                <p className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>{s.covers}</p>
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-block break-all text-[11px] hover:underline" style={{ color: "var(--accent)" }}>{s.url}</a>
              </Card>
            ))}
          </div>
          <Card className="mt-3 p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><AlertTriangle className="size-4" style={{ color: "var(--warn)" }} /> Giới hạn nguồn thông số</h3>
            <ul className="mt-2 space-y-2 text-[12px]" style={{ color: "var(--muted)" }}>
              <li>• <strong style={{ color: "var(--text)" }}>TechPowerUp</strong> chặn truy cập tự động (bot-check / Cloudflare 403 — kể cả Chrome headless) nên không dùng làm nguồn collector. Thông số lấy từ Wikipedia (trích dẫn TechPowerUp) và trang hãng.</li>
              <li>• <strong style={{ color: "var(--text)" }}>Intel.com</strong> trả 403 với truy cập tự động → thông số Intel Arc lấy từ Wikipedia.</li>
              <li>• Một số giá trị phức hợp (VD streaming processor + clock gộp trong một ô) không tách được → để trống thay vì đoán.</li>
              <li>• Radeon RX 9050 (4GB/8GB) và RTX PRO 5000 (48/72GB) bị bảng nguồn gộp nhiều biến thể trong một dòng → bus/bandwidth để trống, ghi chú rõ.</li>
              <li>• Tên GPU từ Wikipedia chuẩn hoá kiểu “RTX 4060 Ti” (Wikipedia viết “GeForce RTX4060 Ti”).</li>
              <li>• Ngày truy cập / xác minh thông số: 2026-12-16.</li>
            </ul>
          </Card>
        </section>

        {/* Retailers */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold tracking-tight"><Store className="size-5" /> Nhà bán lẻ & dữ liệu giá</h2>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="border-b text-left">
                  {["Nhà bán lẻ", "Listing", "Khớp GPU", "Có giá", "Cập nhật"].map((h) => (
                    <th key={h} className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {retailers.map((r) => (
                  <tr key={r.slug} className="border-b last:border-0">
                    <td className="px-3 py-2.5">
                      <a href={r.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium hover:underline">{r.name} <ExternalLink className="size-3 opacity-60" /></a>
                    </td>
                    <td className="px-3 py-2.5 font-mono-num">{r.listings}</td>
                    <td className="px-3 py-2.5 font-mono-num">{r.matched}</td>
                    <td className="px-3 py-2.5 font-mono-num">{r.withPrice}</td>
                    <td className="px-3 py-2.5 text-[12px]" style={{ color: "var(--muted)" }}>{r.lastSeen ? fmtDateTime(r.lastSeen) : "Chưa thu thập"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="mt-3 p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck className="size-4" style={{ color: "var(--ok)" }} /> Cách thu thập (tôn trọng điều khoản)</h3>
            <ul className="mt-2 space-y-2 text-[12px]" style={{ color: "var(--muted)" }}>
              <li>• Collector dùng Playwright + Chrome có sẵn, chỉ GET trang công khai (danh mục, tìm kiếm); không đăng nhập, không vượt CAPTCHA.</li>
              <li>• Có delay 0.8–1.8s giữa các trang, retry tối đa 2 lần + timeout 45s mỗi lần; giới hạn số trang.</li>
              <li>• Cách ly nhà bán: một lỗi không dừng cả pipeline (kết quả ghi vào collect_runs).</li>
              <li>• Dot kiểm tra lại các trang sản phẩm đã có trong danh mục mỗi ngày, luân phiên theo cửa hàng. Chỉ làm mới giá mua rời khi đúng bản card, thấy cùng mức giá trên trang và có trạng thái còn hàng rõ ràng.</li>
              <li>• Nếu nguồn chặn truy cập hoặc không xác nhận được, giữ lần ghi nhận cũ (không làm mới ngày giá); quá 72 giờ giá không còn được tính là hiện tại.</li>
              <li>• Giá lưu dưới dạng số nguyên VND; URL sản phẩm và URL ảnh được lưu kèm nguồn.</li>
              <li>• Lần thu thập gần nhất: {fmtDateTime(lastCollect)}.</li>
            </ul>
          </Card>
        </section>
      </div>

      {/* Coverage */}
      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold tracking-tight"><Layers className="size-5" /> Độ bao phủ danh mục</h2>
        <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Theo hãng</h3>
            <div className="mt-3 space-y-2">
              {stats.byBrand.map((b) => (
                <div key={b.brand}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span>{BRAND_LABEL[b.brand] ?? b.brand}</span>
                    <span className="font-mono-num" style={{ color: "var(--muted)" }}>{b.withPrice}/{b.variants} có giá</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
                    <div className="h-full rounded-full" style={{ background: "var(--accent)", width: `${(b.withPrice / Math.max(1, b.variants)) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px]" style={{ color: "var(--muted)" }}>
              “Có giá” = có ít nhất 1 nhà bán lẻ đang bán hàng mới với giá hiện tại trong thời gian quan sát.
            </p>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Theo phân khúc</h3>
            <div className="mt-3 space-y-1.5 text-[13px]">
              {stats.bySegment.map((s) => (
                <div key={s.segment} className="flex items-center justify-between">
                  <span>{SEGMENT_LABEL[s.segment] ?? s.segment}</span>
                  <span className="font-mono-num">{s.variants}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px]" style={{ color: "var(--muted)" }}>
              Danh mục chỉ gồm GPU desktop (form_factor = desktop). Biến thể laptop không tính.
            </p>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Độ tin cậy giá</h3>
            <div className="mt-3 space-y-2 text-[13px]">
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5"><CheckCircle2 className="size-4" style={{ color: "var(--ok)" }} /> ≥ 3 nguồn độc lập</span><span className="font-mono-num font-semibold">{stats.with3Sources}</span></div>
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5"><AlertTriangle className="size-4" style={{ color: "var(--warn)" }} /> 1–2 nguồn</span><span className="font-mono-num font-semibold">{Math.max(0, stats.variantsWithPrice - stats.with3Sources)}</span></div>
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5"><XCircle className="size-4" style={{ color: "var(--muted)" }} /> Chưa có giá</span><span className="font-mono-num font-semibold">{stats.variants - stats.variantsWithPrice}</span></div>
            </div>
            <p className="mt-3 text-[11px]" style={{ color: "var(--muted)" }}>
              Với 1 nguồn, chúng tôi ghi rõ “chưa đủ dữ liệu đối chiếu” thay vì trình bày như giá chắc chắn.
            </p>
          </Card>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Tỷ lệ bao phủ theo series</h3>
            <div className="mt-3 space-y-1.5 text-[12px]">
              {coverage.map((c) => (
                <div key={`${c.brand}|${c.series}`} className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">{c.series}</span><span style={{ color: "var(--muted)" }}>({BRAND_LABEL[c.brand] ?? c.brand})</span></span>
                  <span className="font-mono-num shrink-0" style={{ color: c.withPrice > 0 ? "var(--text)" : "var(--muted)" }}>{c.withPrice}/{c.variants} có giá</span>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-4">
            <h3 className="text-sm font-semibold">Phiên bản chưa tìm được dữ liệu giá ({stats.variants - stats.variantsWithPrice})</h3>
            <p className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>Không có nhà bán lẻ nào trong 9 nguồn đang bán hàng mới còn hàng tại thời điểm thu thập → hiển thị “Chưa có dữ liệu”, không bịa giá.</p>
            <div className="mt-2 flex max-h-56 flex-wrap gap-1 overflow-y-auto pr-1">
              {coverage.flatMap((c) => c.withoutPrice).sort((a, b) => a.name.localeCompare(b.name)).map((v) => (
                <a key={v.slug} href={`/gpus/${v.slug}`} className="rounded-md border px-1.5 py-0.5 text-[11px]" style={{ color: "var(--muted)" }} title="Chưa có dữ liệu giá">{v.name}</a>
              ))}
            </div>
          </Card>
        </div>
      </section>

      {/* Methodology */}
      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-semibold tracking-tight"><Calculator className="size-5" /> Phương pháp đánh giá & thuật toán</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {TASKS.map((t) => (
            <Card key={t.key} className="p-4">
              <h3 className="text-sm font-semibold">{t.label}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed" style={{ color: "var(--muted)" }}>{t.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4" /> Điểm AI — công thức minh bạch</h3>
          <div className="mt-2 space-y-2 text-[12px] leading-relaxed" style={{ color: "var(--muted)" }}>
            <p><strong style={{ color: "var(--text)" }}>Điểm = 0.35 × VRAM + 0.25 × băng thông + 0.20 × tính toán (FP16) + 0.10 × hệ sinh thái + 0.10 × precision.</strong></p>
            <p>• VRAM: 8GB=30, 12GB=55, 16GB=72, 24GB=90, 32GB=100 (nội suy tuyến tính).</p>
            <p>• Băng thông: 250GB/s=30, 500GB/s=55, 800GB/s=75, 1TB/s=90, 1.8TB/s=100.</p>
            <p>• FP16: 10 TFLOPS=25, 30=50, 80=80, 150+=100.</p>
            <p>• Hệ sinh thái: CUDA 100, ROCm 60, oneAPI 50, khác 20.</p>
            <p>• Precision: có FP8 100, chỉ FP16 75.</p>
            <p>Không so sánh trực tiếp số CUDA Core / Stream Processor / Xe Core. Không có tokens/second ước lượng — chỉ hiển thị khi có benchmark thực tế kèm cấu hình test.</p>
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Info className="size-4" /> Quy tắc dữ liệu giá</h3>
          <ul className="mt-2 space-y-2 text-[12px] leading-relaxed" style={{ color: "var(--muted)" }}>
            <li>• <strong style={{ color: "var(--text)" }}>Median</strong> làm giá tham khảo; kèm min/max/avg/count.</li>
            <li>• Mỗi nhà bán lẻ 1 giá (thấp nhất còn hàng) — không tính trùng cùng sản phẩm.</li>
            <li>• Không dùng giá hết hàng cho giá thị trường hiện tại.</li>
            <li>• Hết hàng → không tính; “chỉ bán kèm build PC” → không tính là giá GPU rời.</li>
            <li>• Giá &gt; 24 giờ: cờ <code>needsRefresh</code>; &gt; 72 giờ: không coi là giá hiện tại.</li>
            <li>• Phân biệt giá từng phiên bản VRAM và giá tổng hợp theo chipset (chỉ hiển thị khi có nhiều biến thể).</li>
            <li>• Lịch sử giá: chỉ điểm đo thật mỗi lần collector chạy (1 điểm/ngày/nhà bán).</li>
          </ul>
        </Card>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/gpus" className="inline-flex h-9 items-center rounded-lg px-4 text-[13px] font-medium text-[#04110f]" style={{ background: "var(--accent)" }}>Xem danh sách GPU</Link>
        <Link href="/prices" className="inline-flex h-9 items-center rounded-lg border px-4 text-[13px] font-medium">Biến động giá</Link>
        <Link href="/vram" className="inline-flex h-9 items-center rounded-lg border px-4 text-[13px] font-medium">Tính VRAM</Link>
      </div>
    </div>
  );
}
