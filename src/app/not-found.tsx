import Link from "next/link";

export const metadata = { title: "Không tìm thấy trang" };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-[600px] flex-col items-center px-4 py-24 text-center">
      <div className="font-mono-num text-6xl font-bold" style={{ color: "var(--accent)" }}>404</div>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Không tìm thấy trang</h1>
      <p className="mt-2 text-[14px]" style={{ color: "var(--muted)" }}>
        Trang hoặc GPU bạn tìm không tồn tại trong danh mục. Có thể slug đã thay đổi.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-[#04110f]" style={{ background: "var(--accent)" }}>Về trang chủ</Link>
        <Link href="/gpus" className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium">Danh sách GPU</Link>
      </div>
    </div>
  );
}
