"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Calculator,
  Heart,
  Cpu,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Menu,
  Moon,
  Scale,
  Sparkles,
  Sun,
  X,
  Database,
  Wand2,
  Activity,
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
  { href: "/favorites", label: "Yêu thích", icon: Heart, desc: "Danh sách đã lưu" },
  { href: "/sources", label: "Nguồn & phương pháp", icon: Database, desc: "Minh bạch dữ liệu" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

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
    <header className="sticky top-0 z-50 border-b backdrop-blur-md" style={{ background: "color-mix(in oklab, var(--bg) 82%, transparent)" }}>
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="GPU Insights trang chủ">
          <span className="grid size-8 place-items-center rounded-lg" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Activity className="size-4.5" strokeWidth={2.4} />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[15px] font-semibold tracking-tight">GPU Insights</span>
            <span className="text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--muted)" }}>
              Dữ liệu thị trường VN
            </span>
          </span>
        </Link>

        <nav className="ml-4 hidden flex-1 items-center gap-1 xl:flex" aria-label="Điều hướng chính">
          {NAV.slice(0, 7).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
                isActive(item.href) ? "text-[var(--text)]" : "text-[var(--muted)] hover:text-[var(--text)]",
              )}
              style={isActive(item.href) ? { background: "var(--surface-2)" } : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/ai"
            className="hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)] md:flex"
          >
            <Sparkles className="size-3.5" />
            AI
          </Link>
          <Link
            href="/compare"
            className="relative hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)] md:flex"
          >
            <Scale className="size-3.5" />
            So sánh
          </Link>
          <Link
            href="/favorites"
            className="relative grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:text-[var(--text)]"
            aria-label="Danh sách yêu thích"
          >
            <Heart className="size-4" />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:text-[var(--text)]"
            aria-label="Đổi chế độ sáng/tối"
            title={dark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="grid size-8 place-items-center rounded-lg text-[var(--muted)] transition-colors hover:text-[var(--text)] xl:hidden"
            aria-label="Mở menu"
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t xl:hidden" style={{ background: "var(--surface)" }}>
          <nav className="mx-auto grid max-w-[1400px] gap-0.5 px-3 py-2" aria-label="Điều hướng di động">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                    isActive(item.href) ? "font-semibold" : "text-[var(--muted)]",
                  )}
                  style={isActive(item.href) ? { background: "var(--surface-2)" } : undefined}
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
