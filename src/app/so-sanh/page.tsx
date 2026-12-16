import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { pageMetadata } from "@/server/seo";
import { gpuMatchups } from "@/lib/gpu-matchup-guides";

export const metadata = pageMetadata("/so-sanh");

export default function GpuMatchupIndex() {
  return <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
    <p className="instrument-label">Hướng dẫn chọn mua</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">So sánh từng cặp GPU</h1>
    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
      So giá mua rời và những khác biệt đáng trả tiền: bộ nhớ, nguồn điện, kích thước và phần mềm.
      Mỗi bài nói rõ nên chọn bên nào tùy cách dùng, thay vì chọn một bên thắng cho tất cả.
    </p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {gpuMatchups.map(guide => <Link key={guide.slug} href={"/so-sanh/" + guide.slug}
        className="gi-card group flex min-w-0 flex-col justify-between gap-4 p-5 hover:border-[var(--accent)]">
        <div>
          <h2 className="text-lg font-semibold leading-snug">{guide.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{guide.description}</p>
        </div>
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]">Xem đối chiếu <ArrowUpRight size={15} /></span>
      </Link>)}
    </div>
    <Link href="/compare" className="gi-primary mt-8 inline-flex items-center gap-2">Tự chọn GPU để so <ArrowUpRight size={15} /></Link>
  </div>;
}
