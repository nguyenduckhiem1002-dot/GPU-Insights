import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ExternalLink, Scale } from "lucide-react";
import { gpuMatchups } from "@/lib/gpu-matchup-guides";
import { fmtDateTime, fmtNum, fmtVnd } from "@/lib/format";
import { getPriceHistory, getVariantsWithPrices, type VariantWithPrice } from "@/server/queries";
import { absolute, gpuName, gpuPath, jsonLd, metadata } from "@/server/seo";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const pathFor = (slug: string) => "/so-sanh/" + slug;

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const guide = gpuMatchups.find(g => g.slug === slug);
  return guide ? metadata(pathFor(guide.slug), guide.title, guide.description) : { title: "Không tìm thấy bài so sánh", robots: { index: false } };
}

function PriceCard({ gpu }: { gpu: VariantWithPrice }) {
  const price = gpu.newPrice;
  const days = getPriceHistory(gpu.id, 90).length;
  const name = gpuName(gpu.name);
  return <section className="gi-card min-w-0 p-4 sm:p-5" aria-label={"Giá " + name}>
    <h2 className="text-base font-semibold">{name}</h2>
    <p className="mt-2 text-xs text-[var(--muted)]">Trung vị mua rời · Hàng mới</p>
    <p className="font-mono-num mt-1 text-xl font-semibold text-[var(--accent)] sm:text-2xl">{price ? fmtVnd(price.medianPrice) : "Chưa có giá hiện tại"}</p>
    {price ? <>
      <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
        {price.sampleCount} cửa hàng · Ghi nhận mới nhất: {fmtDateTime(price.computedAt)} (VN)
      </p>
      {price.sampleCount === 1 && <p className="mt-1 text-xs text-[var(--warn)]">Chỉ một nguồn, chưa đủ để đối chiếu thị trường.</p>}
    </> : <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">Không có báo giá mua rời còn hiệu lực trong 72 giờ qua. Không dùng giá cũ để tính chênh lệch.</p>}
    <p className="mt-2 text-xs text-[var(--muted)]">{days ? days + " ngày có ghi nhận trong 90 ngày qua." : "Chưa có lịch sử giá đủ điều kiện trong 90 ngày."}</p>
    <Link href={gpuPath(gpu.slug)} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)] hover:underline">
      Lịch sử giá và nơi bán <ArrowRight size={14} />
    </Link>
  </section>;
}

export default async function GpuMatchupPage({ params }: Props) {
  const { slug } = await params;
  const guide = gpuMatchups.find(g => g.slug === slug);
  if (!guide) notFound();
  const variants = getVariantsWithPrices();
  const [a, b] = guide.gpuSlugs.map(s => variants.find(v => v.slug === s));
  if (!a || !b) notFound();
  const bothHaveMultipleSources = (a.newPrice?.sampleCount ?? 0) >= 2 && (b.newPrice?.sampleCount ?? 0) >= 2;
  const delta = bothHaveMultipleSources && a.newPrice && b.newPrice ? a.newPrice.medianPrice - b.newPrice.medianPrice : null;
  const difference = delta == null ? null : delta
    ? `${gpuName(delta > 0 ? a.name : b.name)} đang có trung vị cao hơn ${fmtVnd(Math.abs(delta))}.`
    : "Hai GPU đang có cùng giá trung vị.";
  const [nameA, nameB] = [gpuName(a.name), gpuName(b.name)];
  const metric = (n: number | null, unit: string) => n != null ? fmtNum(n) + " " + unit : "Chưa xác minh";
  const rows = [
    ["VRAM", a.vramGb + " GB " + (a.memoryType ?? ""), b.vramGb + " GB " + (b.memoryType ?? "")],
    ["Băng thông bộ nhớ", metric(a.memoryBandwidthGbs, "GB/s"), metric(b.memoryBandwidthGbs, "GB/s")],
    ["Công suất card tham chiếu", metric(a.tdpW, "W"), metric(b.tdpW, "W")],
    ["Nguồn đề xuất tham chiếu", metric(a.psuRecommendedW, "W"), metric(b.psuRecommendedW, "W")],
  ];
  const siblings = gpuMatchups.filter(g => g.slug !== slug && g.gpuSlugs.some(x => guide.gpuSlugs.some(y => x === y))).slice(0, 3);
  return <article className="mx-auto max-w-[1060px] px-4 py-7 sm:px-6 sm:py-10">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
      "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Trang chủ", item: absolute("/") },
        { "@type": "ListItem", position: 2, name: "So sánh từng cặp GPU", item: absolute("/so-sanh") },
        { "@type": "ListItem", position: 3, name: guide.title, item: absolute(pathFor(guide.slug)) },
      ],
    }) }} />
    <nav aria-label="Đường dẫn" className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
      <Link href="/">Trang chủ</Link> / <Link href="/so-sanh">So sánh GPU</Link> / <span aria-current="page">{guide.title}</span>
    </nav>
    <header className="gi-card p-5 sm:p-7">
      <p className="instrument-label"><Scale size={16} /> Hướng dẫn so sánh</p>
      <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{guide.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{guide.description}</p>
      <p className="mt-5 rounded-xl bg-[var(--accent-soft)] p-4 text-sm leading-relaxed"><strong>Chọn nhanh:</strong> {guide.verdict}</p>
    </header>
    <div className="mt-5 grid gap-4 sm:grid-cols-2"><PriceCard gpu={a} /><PriceCard gpu={b} /></div>
    {difference && <p className="mt-3 text-sm font-semibold text-[var(--accent)]">{difference}</p>}
    <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">
      Giá là tham khảo từ các cửa hàng đang báo còn hàng; mã board, bảo hành và điều kiện bán có thể khác.
      {" "}<Link href="/sources" className="underline">Cách tính giá</Link>.
    </p>
    <section className="gi-card mt-6 p-4 sm:p-5">
      <h2 className="mb-4 text-xl font-semibold">Thông số cần đối chiếu</h2>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
          <thead><tr className="border-b">
            {["Thông số", nameA, nameB].map(x => <th scope="col" className="break-words px-1.5 py-2 sm:px-3" key={x}>{x}</th>)}
          </tr></thead>
          <tbody>{rows.map(([k,l,r]) => <tr key={k} className="border-b last:border-0">
            <th scope="row" className="break-words px-1.5 py-2 font-medium sm:px-3">{k}</th>
            <td className="break-words px-1.5 py-2 sm:px-3">{l}</td><td className="break-words px-1.5 py-2 sm:px-3">{r}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">Số công suất không phải điện tiêu thụ cả máy. Xem khuyến nghị đúng mã card và kiểm tra kích thước vỏ trước khi mua.</p>
    </section>
    <section className="mt-7">
      <h2 className="text-xl font-semibold">Nên chọn bên nào?</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {[[nameA,guide.chooseFirst],[nameB,guide.chooseSecond]].map(([name,copy]) => <div key={name} className="gi-card p-5">
          <h3 className="font-semibold">Chọn {name} nếu</h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{copy}</p>
        </div>)}
      </div>
    </section>
    <section className="gi-card mt-5 p-5">
      <h2 className="text-xl font-semibold">Kiểm tra trước khi chốt</h2>
      <ul className="mt-3 space-y-3 text-sm leading-relaxed">{guide.checks.map(copy => <li className="flex gap-2" key={copy}>
        <Check size={16} className="mt-0.5 shrink-0 text-[var(--accent)]" /><span>{copy}</span>
      </li>)}</ul>
      <h3 className="mt-5 text-sm font-semibold">Đối chiếu với hãng</h3>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">{guide.sources.map(s =>
        <a key={s.url} href={s.url} rel="noopener noreferrer" target="_blank" className="inline-flex items-center gap-1 text-[var(--accent)] underline">{s.name}<ExternalLink size={13}/></a>
      )}</div>
    </section>
    <div className="mt-6 flex flex-wrap gap-2">
      <Link href={"/compare?gpus=" + encodeURIComponent(guide.gpuSlugs.join(","))} className="gi-primary">Mở công cụ so sánh</Link>
      <Link href="/so-sanh" className="gi-secondary">Tất cả bài so sánh</Link>
    </div>
    {siblings.length > 0 && <section className="mt-7"><h2 className="text-lg font-semibold">Cặp GPU liên quan</h2>
      <ul className="mt-2 space-y-2">{siblings.map(s => <li key={s.slug}><Link className="text-sm font-semibold text-[var(--accent)] hover:underline" href={pathFor(s.slug)}>{s.title}</Link></li>)}</ul>
    </section>}
  </article>;

}
