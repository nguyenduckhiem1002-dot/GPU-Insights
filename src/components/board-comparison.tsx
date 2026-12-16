"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { groupBoards, type BoardGroup } from "@/lib/board-offers";
import { fmtDateTime, fmtNum, fmtVnd } from "@/lib/format";
import type { ListingDetail } from "@/server/queries";

const muted = "text-[var(--muted)]";
const external = { target: "_blank", rel: "noopener noreferrer nofollow" };

function status(row: ListingDetail) {
  if (row.stockStatus === "preorder") return "Đặt trước";
  if (row.stockStatus === "out_of_stock") return "Hết hàng";
  if (row.isCurrentOffer) return "Báo còn hàng";
  const reasons: Record<string, string> = {
    bundle: "Giá bán kèm", installment: "Trả góp", deposit: "Đặt cọc", contact: "Liên hệ",
    list_only: "Chỉ có giá niêm yết", invalid: "Giá không hợp lệ", unknown_stock: "Chưa rõ tồn kho",
  };
  return reasons[row.priceKind ?? ""] ?? "Chưa có giá đủ điều kiện";
}

function Model({ board, options, other, side, change }: {
  board: BoardGroup; options: BoardGroup[]; other?: BoardGroup; side: string; change: (value: string) => void;
}) {
  const { ref, best, offers } = board;
  const shops = new Set(offers.filter((o) => o.isCurrentOffer).map((o) => o.retailerSlug)).size;
  return (
    <article className="min-w-0 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="font-mono-num text-sm font-semibold text-[var(--accent)]">{side}</span>
        <select className="h-11 min-w-0 flex-1 rounded-md border bg-[var(--surface-2)] px-2 text-[13px] font-bold"
          aria-label={"Chọn phiên bản " + side} value={board.key} onChange={(e) => change(e.target.value)}
          disabled={options.length === 1}>
          {options.map((g) => <option key={g.key} value={g.key} disabled={g === other}>{g.label}{g.best ? "" : " · Chưa có giá"}</option>)}
        </select>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <strong className="font-mono-num text-xl sm:text-2xl">{best ? fmtVnd(best.priceSale) : "Chưa có giá mua rời"}</strong>
        {best && <a {...external} className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline" href={best.url}>
          {best.retailerName}<ArrowUpRight size={14} />
        </a>}
      </div>
      {ref ? <>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
          <span><span className={muted}>Xung hãng </span>{ref.mhz} MHz</span>
          <span><span className={muted}>Dài × rộng × dày </span>{ref.dimensions.join(" × ")} mm</span>
        </div>
        <a className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline" href={ref.url} {...external}>
          Mã hãng: {ref.code}<ArrowUpRight size={13} />
        </a>
      </> : <p className={"mt-3 text-xs " + muted}>Chưa xác minh xung và kích thước của bản này.</p>}
      <details key={board.key} className="group mt-3 border-t">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-1 pt-2 font-semibold">
          {shops ? shops + " cửa hàng có giá mua rời" : "Kiểm tra điều kiện bán"} · {offers.length} tin
          <ChevronDown size={15} className="shrink-0 group-open:rotate-180" />
        </summary>
        {offers.map((row) => (
          <div className="border-t py-3 text-xs leading-relaxed" key={row.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a {...external} href={row.url} className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline">{row.retailerName}<ArrowUpRight size={13} /></a>
              <strong>{row.isCurrentOffer ? fmtVnd(row.priceSale) : status(row)}</strong>
            </div>
            <p className="my-1 [overflow-wrap:anywhere]">{row.rawTitle}</p>
            <p className={muted}>{row.isCurrentOffer ? status(row) : "Không tính vào so sánh"} · Bảo hành: {row.warrantyMonths ? row.warrantyMonths + " tháng" : "chưa rõ"}</p>
            {row.priceNote && <p className="text-[var(--warn)]">{row.priceNote}</p>}
            <p className={muted}>{row.isCurrentOffer ? "Giá" : "Kiểm tra"} lúc {fmtDateTime(row.isCurrentOffer ? row.priceUpdatedAt : row.lastSeenAt)} (VN)</p>
          </div>
        ))}
      </details>
    </article>
  );
}

function Difference({ a, b }: { a: BoardGroup; b?: BoardGroup }) {
  const pa = a.best?.priceSale;
  const pb = b?.best?.priceSale;
  if (!b || !pa || !pb) return <>Chưa đủ hai phiên bản có giá mua rời để tính chênh lệch.</>;
  const premium = Math.abs(pa - pb);
  const gap = a.ref && b.ref ? a.ref.dimensions[0] - b.ref.dimensions[0] : null;
  return <>
    <strong className="text-[var(--accent)]">
      {premium ? (pa > pb ? "A cao hơn B " : "B cao hơn A ") + fmtVnd(premium) + " (" + fmtNum(100 * premium / Math.min(pa, pb), 2) + "%)." : "Hai bản có cùng giá thấp nhất."}
    </strong>
    {gap != null && gap !== 0 && <> Bản {gap > 0 ? "B" : "A"} ngắn hơn {Math.abs(gap)} mm, đáng cân nhắc nếu vỏ máy chật.</>}
    {a.best?.retailerSlug !== b.best?.retailerSlug && <> Hai mức giá đến từ hai cửa hàng khác nhau.</>}
  </>;
}

export function BoardComparison({ slug, name, listings }: { slug: string; name: string; listings: ListingDetail[] }) {
  const groups = useMemo(() => groupBoards(slug, listings), [slug, listings]);
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  if (!groups.length) return null;
  const priced = groups.filter((g) => g.best);
  const first = priced.find((g) => g.ref) ?? groups[0];
  const second = priced.find((g) => g.ref && g.maker !== first.maker)
    ?? priced.find((g) => g.maker !== first.maker) ?? groups.find((g) => g !== first);
  const a = groups.find((g) => g.key === left) ?? first;
  const b = groups.find((g) => g.key === right) ?? second;
  return (
    <section id="phien-ban" className="gi-card mb-7 scroll-mt-20 text-[13px]" aria-labelledby="board-compare">
      <header className="border-b p-4 sm:p-5">
        <p className="instrument-label"><i className="instrument-bars" />{name} · Hàng mới</p>
        <h2 id="board-compare" className="mt-2 text-lg font-bold tracking-tight sm:text-xl">So sánh phiên bản và nơi bán</h2>
        <p className={"mt-1 leading-relaxed " + muted}>
          {groups.length > 1 && "Chọn hai bản để đối chiếu giá mua rời thấp nhất của mỗi bản. "}
          Các tin được nhóm theo tên sản phẩm. Kiểm tra mã hãng trước khi mua.
        </p>
      </header>
      <div className={b ? "grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0" : ""}>
        <Model side="A" board={a} other={b} options={groups} change={setLeft} />
        {b && <Model side="B" board={b} other={a} options={groups} change={setRight} />}
      </div>
      <footer className="rounded-b-lg border-t bg-[var(--accent-soft)] p-4 leading-relaxed sm:px-5">
        <p aria-live="polite"><Difference a={a} b={b} /></p>
        <p className={"mt-1 " + muted}>
          <strong className="text-[var(--text)]">Vì sao giá khác nhau?</strong>{" "}
          {groups.some((g) => g.label.includes("MSI VENTUS")) && groups.some((g) => g.label.includes("GIGABYTE WINDFORCE"))
            ? "VENTUS là dòng card của MSI, WINDFORCE là dòng của Gigabyte. Cùng GPU và VRAM nhưng tản nhiệt, xung và kích thước có thể khác nhau."
            : "Cùng GPU và dung lượng VRAM, các hãng có thể dùng tản nhiệt, xung nhịp và thiết kế khác nhau."}{" "}
          Cùng mã card thì nên so bảo hành, khuyến mãi và điều kiện mua kèm. Giá cao hơn không đồng nghĩa FPS tăng tương ứng.
        </p>
      </footer>
    </section>
  );
}
