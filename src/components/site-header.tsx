"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {

  Search,
  Calculator,
  Heart,
  Cpu,
  LayoutDashboard,
  LineChart,

  Menu,
  Moon,
  Scale,
  Sparkles,
  Sun,
  X,
  Database,
  Wand2,

} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard, desc: "Dashboard thị trường" },
  { href: "/gpus", label: "Danh sách GPU", icon: Cpu, desc: "Tra cứu & so sánh" },
  { href: "/compare", label: "So sánh", icon: Scale, desc: "Đặt cạnh nhau tối đa 4 GPU" },
  { href: "/ai", label: "GPU dành cho AI", icon: Sparkles, desc: "Đánh giá khả năng AI" },
  { href: "/vram", label: "Tính VRAM", icon: Calculator, desc: "GPU này chạy được AI nào?" },
  { href: "/prices", label: "Biến động giá", icon: LineChart, desc: "Lịch sử giá thực tế" },
  { href: "/advisor", label: "Tư vấn mua", icon: Wand2, desc: "Tìm GPU phù hợp" },
  { href: "/so-sanh", label: "Hướng dẫn so GPU", icon: Scale, desc: "Giá và lời khuyên cho từng cặp card" },
  { href: "/favorites", label: "Yêu thích", icon: Heart, desc: "Danh sách đã lưu" },
  { href: "/sources", label: "Nguồn & phương pháp", icon: Database, desc: "Minh bạch dữ liệu" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        document.getElementById("open-navigation")?.focus();
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const toggleTheme = useCallback(() => {
    const el = document.documentElement;
    const next = !el.classList.contains("dark");
    if (next) {
      el.classList.add("dark");
      localStorage.setItem("gi-theme", "dark");
    } else {
      el.classList.remove("dark");
      localStorage.setItem("gi-theme", "light");
    }
    setDark(next);
  }, []);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <header className="gi-header sticky top-0 z-50">
      <div className="gi-topbar">
        <Link href="/" className="gi-brand" aria-label="GPU Insights trang chủ">
          <span className="gi-mark" aria-hidden="true" />
          <span>GPU<span>Insights</span></span>
        </Link>
        <nav className="gi-shortcuts" aria-label="Điều hướng chính">
          {NAV.slice(0, 4).map(({href, label, icon: Icon}) => (
            <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined} aria-label={label} title={label}>
              <Icon size={17} strokeWidth={1.8} />
              <span>{label === "GPU dành cho AI" ? "GPU AI" : label === "Danh sách GPU" ? "Danh mục" : label}</span>
            </Link>
          ))}
        </nav>
        <form action="/gpus" className="gi-lookup" role="search">
          <button aria-label="Tìm trong danh mục" type="submit"><Search size={17} strokeWidth={1.9} /></button>
          <input type="search" name="q" aria-label="Tìm GPU trên toàn bộ danh mục" placeholder="Tìm GPU, dòng card, kiến trúc…" maxLength={100} />
          <input type="hidden" name="priced" value="0" />
          <input type="hidden" name="stock" value="0" />
        </form>
        <div className="gi-utilities">
          <Link href="/favorites" aria-label="Danh sách yêu thích" title="Yêu thích"><Heart size={17} /></Link>
          <button type="button" onClick={toggleTheme} aria-label="Đổi chế độ sáng/tối"
            title={dark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}>
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)} id="open-navigation"
            aria-label={open ? "Đóng menu" : "Mở menu"} aria-expanded={open} aria-controls={open ? "gi-navigation" : undefined}>
            {open ? <X size={20}/> : <Menu size={20}/>}
          </button>
        </div>
      </div>

      {open && (
        <div id="gi-navigation" className="gi-menu max-h-[65dvh] overflow-y-auto" style={{ background: "var(--surface)" }}>
          <nav className="mx-auto grid max-w-[1400px] gap-0.5 px-3 py-2" aria-label="Tất cả chức năng">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
              onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                    isActive(item.href) ? "font-semibold" : "text-[var(--muted)]",
                  )}
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  <Icon className="size-4" />
                  <span className="flex flex-col">
                    <span>{item.label}</span>
                    <span className="text-[11px] font-normal" style={{ color: "var(--muted)" }}>
                      {item.desc}
                    </span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
