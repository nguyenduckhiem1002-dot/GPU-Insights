import { NextResponse } from "next/server";
import { getStats, getRetailers, getLastCollectTime } from "@/server/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stats = getStats();
    return NextResponse.json(
      { stats, retailers: getRetailers(), lastCollect: getLastCollectTime(), now: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" } },
    );
  } catch (e) {
    return NextResponse.json({ error: "Lỗi dữ liệu", detail: String(e).slice(0, 200) }, { status: 500 });
  }
}
