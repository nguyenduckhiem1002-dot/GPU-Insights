import Link from "next/link";
import { ArrowUpRight, Calculator, Scale } from "lucide-react";
import { buyingGuides, guidesVerifiedOn } from "@/lib/buying-guides";
import { groupBoards } from "@/lib/board-offers";
import { fmtDate, fmtDateTime, fmtNum, fmtVnd } from "@/lib/format";
import { gpuName, gpuPath } from "@/server/seo";
import type { getPriceHistory, ListingDetail, VariantWithPrice } from "@/server/queries";

type Props = {
  gpu: Pick<VariantWithPrice, "slug" | "name" | "newPrice">;
  listings: ListingDetail[];
  history: ReturnType<typeof getPriceHistory>;
};

const subheading = "text-sm font-semibold text-[var(--text)]";
const muted = "leading-relaxed text-[var(--muted)]";
const textLink = "font-medium text-[var(--accent)] underline underline-offset-4 hover:no-underline";
const external = { target: "_blank", rel: "noopener noreferrer" };

export function GpuBuyingGuide({ gpu, listings, history }: Props) {
  const guide = buyingGuides[gpu.slug];
  if (!guide) return null;

  const name = gpuName(gpu.name);
  // These quotes have passed the same retail, stock and freshness checks as the main price summary.
  const price = gpu.newPrice;
  const days = history.length;
  const latest = history.at(-1);
  const samples = history.reduce((total, day) => total + day.count, 0);
  const groups = guide.boardCodes ? groupBoards(gpu.slug, listings) : [];
  const left = groups.find((g) => g.ref?.code === guide.boardCodes?.[0]);
  const right = groups.find((g) => g.ref?.code === guide.boardCodes?.[1]);
  const compareUrl = "/compare?gpus=" + encodeURIComponent([gpu.slug, ...guide.alternatives.map((g) => g.slug)].join(","));

  return (
    <section id="chon-mua" aria-labelledby="guide-heading" className="gi-card mt-7 scroll-mt-20 text-[13px]">
      <header className="border-b px-4 py-4 sm:px-5">
        <h2 id="guide-heading" className="text-lg font-semibold tracking-tight sm:text-xl">Lưu ý khi mua {name}</h2>
        <p className={"mt-1 " + muted}>
          Đối chiếu thông số hãng ngày <time dateTime={guidesVerifiedOn}>{fmtDate(guidesVerifiedOn)}</time>. Giá bên dưới lấy từ dữ liệu theo dõi.
        </p>
      </header>
      <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className={"min-w-0 space-y-4 px-4 py-5 sm:px-5 " + muted}>
          <section>
            <h3 className={subheading}>{guide.useTitle}</h3>
            <p className="mt-1">{guide.use}</p>
          </section>
          <section>
            <h3 className={subheading}>{guide.fitTitle}</h3>
            <p className="mt-1">{guide.fit}</p>
            {left?.ref && right?.ref ? (
              <p className="mt-2">
                Dài × rộng × dày: <a className={textLink} href={left.ref.url} {...external}>{left.label}</a> {left.ref.dimensions.join(" × ")} mm;{" "}
                <a className={textLink} href={right.ref.url} {...external}>{right.label}</a> {right.ref.dimensions.join(" × ")} mm.
                {" "}<a href="#phien-ban" className={textLink}>Đối chiếu giá theo mã card</a>.
              </p>
            ) : null}
          </section>
        </div>
        <div className={"min-w-0 space-y-4 border-t px-4 py-5 sm:px-5 lg:border-t-0 lg:border-l " + muted}>
          <section>
            <h3 className={subheading}>Đọc giá trước khi quyết định</h3>
            {price ? (
              <p className="mt-1">
                Giá trung vị hàng mới <strong className="font-mono-num text-[var(--text)]">{fmtVnd(price.medianPrice)}</strong> từ {price.sampleCount} cửa hàng báo còn hàng.
                {" "}Bản ghi mới nhất: <time dateTime={price.computedAt}>{fmtDateTime(price.computedAt)} (VN)</time>.
                {price.sampleCount === 1 ? " Một cửa hàng không đại diện cho mặt bằng thị trường." : " Các cửa hàng có thể báo giá cho những bản card khác nhau."}
                {price.freshness === "needs_refresh" ? " Báo giá gần nhất đã quá 24 giờ; mở trang cửa hàng để kiểm tra." : null}
              </p>
            ) : <p className="mt-1">Chưa có báo giá mua rời còn hàng, đủ điều kiện trong 72 giờ qua. Không dùng số cũ làm giá hôm nay.</p>}
            {latest && days > 1 ? (
              <p className="mt-2">
                Có {fmtNum(days)} ngày ghi nhận từ {fmtDate(history[0].date)} đến {fmtDate(latest.date)} (tổng {fmtNum(samples)} lượt cửa hàng-ngày).
                {" "}Số cửa hàng và bản card có thể đổi theo ngày. So cùng mã card và điều kiện bán trước khi kết luận giá tăng hay giảm.
              </p>
            ) : latest ? (
              <p className="mt-2">
                Lịch sử mới có 1 ngày ({fmtDate(latest.date)}, {latest.count} nguồn). Chưa đủ để kết luận xu hướng.
              </p>
            ) : <p className="mt-2">Chưa có điểm đo lịch sử hợp lệ; chưa thể đánh giá xu hướng.</p>}
          </section>
          <section>
            <h3 className={subheading}>Đối chiếu trước khi mua</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {guide.alternatives.map((alt) => (
                <Link key={alt.slug} href={gpuPath(alt.slug)} className="rounded-md border px-2.5 py-1 text-[var(--text)] hover:border-[var(--accent)]">{alt.label}</Link>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              <Link className={textLink + " inline-flex items-center gap-1.5"} href={compareUrl}><Scale size={14} /> So sánh thông số</Link>
              <Link className={textLink + " inline-flex items-center gap-1.5"} href={"/vram?gpu=" + encodeURIComponent(gpu.slug)}><Calculator size={14} /> Tính VRAM</Link>
              <Link className={textLink} href="/sources">Cách tính giá</Link>
            </div>
          </section>
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t px-4 py-3 text-xs sm:px-5">
        <span className="font-semibold">Nguồn hãng:</span>
        {guide.sources.map((source) => (
          <a className={textLink + " inline-flex items-center gap-1"} key={source.href} href={source.href} {...external}>
            {source.label}<ArrowUpRight aria-hidden="true" size={12} />
          </a>
        ))}
      </div>
    </section>
  );
}
