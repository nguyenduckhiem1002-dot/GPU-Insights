"use client";

import { useMemo, useState } from "react";
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area } from "recharts";
import { Card, EmptyState, fmtShortVnd, Button } from "@/components/ui";
import { LineChart as LineIcon } from "lucide-react";

interface HistoryPoint {
  date: string;
  median: number;
  min: number;
  max: number;
  count: number;
}

const RANGES: { label: string; days: number | null }[] = [
  { label: "7 ngày", days: 7 },
  { label: "30 ngày", days: 30 },
  { label: "90 ngày", days: 90 },
  { label: "6 tháng", days: 180 },
  { label: "1 năm", days: 365 },
  { label: "Toàn bộ", days: null },
];

export function PriceHistoryChart({ history, name, compact = false }: { history: HistoryPoint[]; name: string; compact?: boolean }) {
  const [days, setDays] = useState<number | null>(null);
  const data = useMemo(() => {
    if (!days) return history;
    const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
    return history.filter((h) => h.date >= cutoff);
  }, [history, days]);

  if (history.length === 0) {
    return (
      <EmptyState
        icon={<LineIcon className="size-5" />}
        title="Chưa có dữ liệu lịch sử giá"
        desc="Collector chưa ghi nhận điểm đo nào cho phiên bản này. Lịch sử giá sẽ được tích luỹ dần theo các lần thu thập — không có dữ liệu giả."
      />
    );
  }

  return (
    <Card className={compact ? "p-3" : "p-4"}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Lịch sử giá median — {name}</h3>
          <p className="text-[11px]" style={{ color: "var(--muted)" }}>
            {history.length <= 1
              ? "Mới có 1 điểm dữ liệu — đang thu thập lịch sử giá."
              : `${history.length} ngày có dữ liệu · mỗi ngày lấy median từ các nhà bán (giá thực tế đã đo)`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setDays(r.days)}
              className={`rounded-md border px-2 py-0.5 text-[11px] ${days === r.days ? "border-[var(--accent)] font-semibold" : "text-[var(--muted)]"}`}
              style={days === r.days ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {data.length <= 1 ? (
        <div className="grid h-[220px] place-items-center rounded-lg text-center" style={{ background: "var(--surface-2)" }}>
          <div>
            <div className="font-mono-num text-3xl font-semibold">{data[0] ? fmtShortVnd(data[0].median) : "—"}</div>
            <div className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>
              {data[0] ? `Ghi nhận ngày ${data[0].date} · ${data[0].count} nguồn` : "Không có dữ liệu trong khoảng này"}
            </div>
            <div className="mt-2 text-[11px]" style={{ color: "var(--warn)" }}>Đang thu thập lịch sử giá — chưa đủ điểm để vẽ xu hướng.</div>
          </div>
        </div>
      ) : (
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <defs>
                <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} tickFormatter={(d) => String(d).slice(5)} />
              <YAxis tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={{ fontSize: 11, fill: "var(--muted)" }} stroke="var(--border)" tickLine={false} axisLine={false} width={44} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12, color: "var(--text)" }}
                formatter={(v: unknown) => [fmtShortVnd(Number(v)), "Median"]}
              />
              <Area type="monotone" dataKey="median" stroke="var(--accent)" strokeWidth={2} fill="url(#priceGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="mt-2 flex items-center gap-3 text-[11px]" style={{ color: "var(--muted)" }}>
        <Button size="sm" variant="ghost" className="h-6 px-1 text-[11px]">Nguồn: collector (website nhà bán lẻ)</Button>
      </div>
    </Card>
  );
}
