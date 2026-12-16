import { NextResponse } from "next/server";
import { getVariantBySlug, getListingsForVariant, getPriceHistory, getChipsetAggregate, variantToForecast } from "@/server/queries";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const v = getVariantBySlug(slug);
    if (!v) return NextResponse.json({ error: "Không tìm thấy GPU" }, { status: 404 });
    const listings = getListingsForVariant(v.id);
    const history = getPriceHistory(v.id, null);
    const forecast = variantToForecast(v);
    const chipset = getChipsetAggregate(v.chipId);
    return NextResponse.json({
      variant: v,
      listings,
      history,
      forecast,
      chipset,
      ai: v.ai,
    });
  } catch (e) {
    return NextResponse.json({ error: "Lỗi máy chủ", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
