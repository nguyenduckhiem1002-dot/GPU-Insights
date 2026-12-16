import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import "./studio.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ThemeScript } from "@/components/theme-script";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  title: {
    default: "GPU Insights — Giá & khả năng AI của card đồ họa tại Việt Nam",
    template: "%s | GPU Insights",
  },
  description:
    "Tra cứu, so sánh giá GPU thực tế tại các nhà bán lẻ Việt Nam; đánh giá khả năng chạy AI (LLM local, Stable Diffusion, FLUX), tính VRAM và tư vấn chọn card.",
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0e10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-screen antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
        <Toaster position="bottom-right" theme="system" richColors closeButton />
      </body>
    </html>
  );
}
