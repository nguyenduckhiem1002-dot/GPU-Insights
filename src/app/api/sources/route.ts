import { NextResponse } from "next/server";
import { getStats, getRetailers, getLastCollectTime } from "@/server/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stats = getStats();
    return NextResponse.json({
      sources: {
        specs: [
          { name: "Wikipedia – List of Nvidia graphics processing units", url: "https://en.wikipedia.org/wiki/List_of_Nvidia_graphics_processing_units", note: "Bảng thông số chipset GeForce RTX/GTX, Quadro RTX, RTX A, RTX Ada, RTX PRO Blackwell, Data Center" },
          { name: "Wikipedia – List of AMD graphics processing units", url: "https://en.wikipedia.org/wiki/List_of_AMD_graphics_processing_units", note: "Bảng Radeon RX 5000/6000/7000/9000, Radeon Pro W7000" },
          { name: "Wikipedia – Intel Arc", url: "https://en.wikipedia.org/wiki/Intel_Arc", note: "Arc A Series, Arc B Series" },
          { name: "AMD – Radeon AI PRO R9700", url: "https://www.amd.com/en/products/graphics/workstations/radeon-ai-pro/ai-9000-series/amd-radeon-ai-pro-r9700.html", note: "Trang sản phẩm chính thức AMD" },
        ],
        retailers: getRetailers(),
        limitations: [
          "TechPowerUp chặn truy cập tự động (bot-check) nên không dùng làm nguồn collector; thông số lấy từ Wikipedia + trang hãng.",
          "Intel.com trả 403 với truy cập tự động; thông số Intel Arc lấy từ Wikipedia.",
          "Giá là giá niêm yết trên website nhà bán lẻ tại thời điểm thu thập (2026-12-16); có thể thay đổi.",
          "Hàng hết hàng và hàng 'chỉ bán kèm build PC' không được dùng để tính giá thị trường hiện tại.",
        ],
      },
      stats,
      lastCollect: getLastCollectTime(),
    });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi máy chủ", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
