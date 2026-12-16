import Link from "next/link";
import { Database } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t" style={{ background: "var(--surface)" }}>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <span className="gi-mark" aria-hidden="true" />
            <span className="text-sm font-semibold">GPU Insights</span>
          </div>
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed" style={{ color: "var(--muted)" }}>
            Giá tham khảo được tổng hợp từ các nhà bán lẻ Việt Nam. Vui lòng xác nhận giá và tình trạng hàng tại cửa hàng trước khi mua.
          </p>
        </div>
        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Thị trường
          </h3>
          <ul className="mt-3 space-y-2 text-[13px]">
            <li><Link href="/gpus" className="hover:underline">Danh sách GPU</Link></li>
            <li><Link href="/gpus?view=table" className="hover:underline">Bảng giá đầy đủ</Link></li>
            <li><Link href="/prices" className="hover:underline">Biến động giá</Link></li>
            <li><Link href="/compare" className="hover:underline">So sánh GPU</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Công cụ
          </h3>
          <ul className="mt-3 space-y-2 text-[13px]">
            <li><Link href="/ai" className="hover:underline">GPU dành cho AI</Link></li>
            <li><Link href="/vram" className="hover:underline">Tính VRAM</Link></li>
            <li><Link href="/advisor" className="hover:underline">Tư vấn mua GPU</Link></li>
            <li><Link href="/favorites" className="hover:underline">Yêu thích</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Minh bạch
          </h3>
          <ul className="mt-3 space-y-2 text-[13px]">
            <li>
              <Link href="/sources" className="inline-flex items-center gap-1.5 hover:underline">
                <Database className="size-3.5" /> Nguồn & phương pháp
              </Link>
            </li>
            <li className="text-[var(--muted)]">Dự báo theo kịch bản</li>
            <li className="text-[var(--muted)]">Không phải lời khuyên đầu tư</li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-1 px-4 py-4 text-[12px] sm:flex-row sm:items-center sm:justify-between sm:px-6" style={{ color: "var(--muted)" }}>
          <span>© {new Date().getFullYear()} GPU Insights · Dự án nghiên cứu phần cứng cho người dùng Việt Nam</span>
          <span>Thông số kỹ thuật: Wikipedia GPU lists + trang hãng · Giá: nhà bán lẻ VN</span>
        </div>
      </div>
    </footer>
  );
}
