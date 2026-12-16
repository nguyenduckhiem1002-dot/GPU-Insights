import { NextResponse } from "next/server";
import { getVariantsWithPrices, getPriceHistory, getAllVariants } from "@/server/queries";

export const dynamic = "force-dynamic";

/** GET /api/history?slug=rtx-5060-8gb&days=30 | ?variantId=1 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug");
    const variantId = url.searchParams.get("variantId");
    const daysParam = url.searchParams.get("days");
    const days = daysParam && /^\d+$/.test(daysParam) ? parseInt(daysParam, 10) : null;

    const variants = getVariantsWithPrices();
    let target = variants.find((v) => v.slug === slug || v.chipSlug === slug);
    if (!target && variantId) target = variants.find((v) => v.id === Number(variantId));
    if (!target) return NextResponse.json({ error: "Không tìm thấy GPU" }, { status: 404 });

    const history = getPriceHistory(target.id, days);
    return NextResponse.json({
      slug: target.slug,
      name: target.name,
      days: days ?? 0,
      history,
      note: history.length <= 1 ? "Mới có 1 điểm dữ liệu — đang thu thập lịch sử giá." : null,
      allVariants: variants.filter((v) => v.newPrice).map((v) => ({ slug: v.slug, name: v.name, vramGb: v.vramGb, brand: v.brand })),
    });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi máy chủ", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
