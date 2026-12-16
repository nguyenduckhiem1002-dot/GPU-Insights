"use client";

import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ScatterChart,
  Scatter,
  ZAxis,
  Cell,
  PieChart,
  Pie,
  Legend,
} from "recharts";
import { Card, fmtShortVnd, BRAND_LABEL } from "@/components/ui";

export interface HomeDatum {
  slug: string;
  name: string;
  brand: string;
  series: string;
  segment: string;
  vramGb: number;
  price: number | null;
  aiScore: number;
  tdpW: number | null;
  pricePerGb: number | null;
  bandwidth: number | null;
  fps: number | null;
}

const BRAND_COLORS: Record<string, string> = { nvidia: "#a9e955", amd: "#f87171", intel: "#22d3ee", unknown: "#94a3b8" };

function ChartCard({ title, subtitle, children, className }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <div className="border-b px-4 py-3">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[11px]" style={{ color: "var(--muted)" }}>{subtitle}</p> : null}
      </div>
      <div className="p-2">{children}</div>
    </Card>
  );
}


/** Rút gọn tên GPU cho nhãn trục biểu đồ (tránh xuống dòng đè chữ). */
function shortName(name: string): string {
  return name
    .replace(/^GeForce\s+/i, "")
    .replace(/\s+Workstation Edition/i, "")
    .replace(/\s+Ada Generation/i, "")
    .replace(/\s+Generation/i, "")
    .replace(/\s+Blackwell/i, "")
    .replace(/\s+Max-Q/i, "")
    .replace(/\s+Dual Slot/i, "")
    .replace(/\s+GPU accelerator/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

const axisStyle = { fontSize: 11, fill: "var(--muted)" };
const gridStroke = "var(--border)";
const tooltipStyle: React.CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  fontSize: 12,
  color: "var(--text)",
};

/** Formatter an toàn kiểu cho Recharts v3 */
function tip(label: (v: number, item?: unknown) => string) {
  return (value: unknown, _name: unknown, item?: unknown): [string, string] => {
    const v = typeof value === "number" ? value : Number(value);
    return [label(v, item), ""];
  };
}

export function HomeCharts({ variants }: { variants: HomeDatum[] }) {
  const priced = useMemo(() => variants.filter((v) => v.price != null), [variants]);

  const scatterByBrand = useMemo(() => {
    const groups: Record<string, HomeDatum[]> = {};
    for (const v of priced) (groups[v.brand] ??= []).push(v);
    return groups;
  }, [priced]);

  const byVram = useMemo(() => {
    const m = new Map<number, number[]>();
    for (const v of priced) {
      if (!m.has(v.vramGb)) m.set(v.vramGb, []);
      m.get(v.vramGb)!.push(v.price!);
    }
    return [...m.entries()]
      .map(([vram, arr]) => {
        arr.sort((a, b) => a - b);
        const med = arr.length % 2 ? arr[Math.floor(arr.length / 2)] : Math.round((arr[arr.length / 2 - 1] + arr[arr.length / 2]) / 2);
        return { vram: `${vram}GB`, vramNum: vram, median: med, count: arr.length };
      })
      .sort((a, b) => a.vramNum - b.vramNum);
  }, [priced]);

  const bySegment = useMemo(() => {
    const buckets = [
      { label: "< 5 tr", min: 0, max: 5 },
      { label: "5–10 tr", min: 5, max: 10 },
      { label: "10–15 tr", min: 10, max: 15 },
      { label: "15–25 tr", min: 15, max: 25 },
      { label: "25–40 tr", min: 25, max: 40 },
      { label: "40–80 tr", min: 40, max: 80 },
      { label: "≥ 80 tr", min: 80, max: Infinity },
    ].map((b) => ({ ...b, value: 0 }));
    for (const v of priced) {
      const p = v.price! / 1_000_000;
      const b = buckets.find((x) => p >= x.min && p < x.max);
      if (b) b.value++;
    }
    return buckets;
  }, [priced]);

  const byBrand = useMemo(() => {
    const m: Record<string, number> = {};
    for (const v of priced) m[v.brand] = (m[v.brand] ?? 0) + 1;
    return Object.entries(m).map(([brand, value]) => ({ name: BRAND_LABEL[brand] ?? brand, brand, value }));
  }, [priced]);

  const topBw = useMemo(
    () =>
      [...priced]
        .filter((v) => v.bandwidth)
        .sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0))
        .slice(0, 10)
        .map((v) => ({ name: shortName(v.name), bw: v.bandwidth, brand: v.brand })),
    [priced],
  );

  const valueAi = useMemo(
    () =>
      [...priced]
        .filter((v) => v.aiScore >= 35)
        .map((v) => ({ name: shortName(v.name), value: Math.round((v.aiScore / (v.price! / 1_000_000)) * 10) / 10, brand: v.brand }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8),
    [priced],
  );

  const perfPerW = useMemo(
    () =>
      [...priced]
        .filter((v) => v.tdpW && v.tdpW > 0)
        .map((v) => ({ name: shortName(v.name), value: Math.round((v.aiScore / (v.tdpW as number)) * 1000) / 10, tdp: v.tdpW, brand: v.brand }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8),
    [priced],
  );

  return (
    <div className="market-charts grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <ChartCard title="Tương quan giá và điểm AI" subtitle="Trục ngang: giá trung vị · Trục dọc: điểm AI · Kích thước: VRAM" className="xl:col-span-2">
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis type="number" dataKey="price" name="Giá" tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis type="number" dataKey="aiScore" name="Điểm AI" domain={[0, 100]} tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <ZAxis type="number" dataKey="vramGb" range={[30, 180]} name="VRAM" />
              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                contentStyle={tooltipStyle}
                formatter={tip((v) => (v > 100_000 ? fmtShortVnd(v) : String(v)))}
                labelFormatter={(_, payload) => (payload && payload[0] ? String((payload[0].payload as HomeDatum).name) : "")}
              />
              {Object.entries(scatterByBrand).map(([brand, arr]) => (
                <Scatter isAnimationActive={false} key={brand} name={BRAND_LABEL[brand] ?? brand} data={arr} fill={BRAND_COLORS[brand] ?? "#94a3b8"} fillOpacity={0.75} stroke="none" />
              ))}
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Phân bổ theo hãng" subtitle={`${priced.length} phiên bản có giá`}>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie isAnimationActive={false} data={byBrand} dataKey="value" nameKey="name" innerRadius={62} outerRadius={95} paddingAngle={2} stroke="var(--surface)" strokeWidth={2}>
                {byBrand.map((b) => (
                  <Cell key={b.brand} fill={BRAND_COLORS[b.brand] ?? "#94a3b8"} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => `${v} phiên bản`)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Giá trung vị theo dung lượng VRAM" subtitle="Trung vị của các phiên bản có giá trong từng mức VRAM">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byVram} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="vram" tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={(v) => `${(Number(v) / 1_000_000).toFixed(0)}tr`} tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} width={42} />
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => fmtShortVnd(v))} cursor={{ fill: "var(--surface-2)" }} />
              <Bar isAnimationActive={false} dataKey="median" radius={[6, 6, 0, 0]} fill="var(--accent)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Phân bổ theo phân khúc giá" subtitle="Số phiên bản GPU theo khoảng giá (triệu đồng)">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bySegment} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis dataKey="label" tick={{ ...axisStyle, fontSize: 10 }} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} width={28} />
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => `${v} phiên bản`)} cursor={{ fill: "var(--surface-2)" }} />
              <Bar isAnimationActive={false} dataKey="value" radius={[6, 6, 0, 0]} fill="var(--accent-2)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Băng thông bộ nhớ — Top 10" subtitle="GB/s · Một trong các yếu tố ảnh hưởng đến tốc độ suy luận LLM.">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topBw} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis type="number" tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" tick={{ ...axisStyle, fontSize: 10 }} stroke={gridStroke} tickLine={false} axisLine={false} width={150} interval={0} />
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => `${v} GB/s`)} cursor={{ fill: "var(--surface-2)" }} />
              <Bar isAnimationActive={false} dataKey="bw" radius={[0, 5, 5, 0]}>
                {topBw.map((b, i) => (
                  <Cell key={i} fill={BRAND_COLORS[b.brand] ?? "#94a3b8"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Điểm AI trên mỗi triệu đồng" subtitle="Giá trị AI = điểm AI ÷ giá (triệu ₫), top 8">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={valueAi} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis type="number" tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" tick={{ ...axisStyle, fontSize: 10 }} stroke={gridStroke} tickLine={false} axisLine={false} width={150} interval={0} />
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => `${v} điểm/tr`)} cursor={{ fill: "var(--surface-2)" }} />
              <Bar isAnimationActive={false} dataKey="value" radius={[0, 5, 5, 0]}>
                {valueAi.map((b, i) => (
                  <Cell key={i} fill={BRAND_COLORS[b.brand] ?? "#94a3b8"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Hiệu năng trên điện năng" subtitle="Điểm AI trên mỗi 100W TDP — càng cao càng hiệu quả (top 8)">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={perfPerW} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
              <XAxis type="number" tick={axisStyle} stroke={gridStroke} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" tick={{ ...axisStyle, fontSize: 10 }} stroke={gridStroke} tickLine={false} axisLine={false} width={150} interval={0} />
              <Tooltip contentStyle={tooltipStyle} formatter={tip((v) => `${v} điểm / 100W`)} cursor={{ fill: "var(--surface-2)" }} />
              <Bar isAnimationActive={false} dataKey="value" radius={[0, 5, 5, 0]}>
                {perfPerW.map((b, i) => (
                  <Cell key={i} fill={BRAND_COLORS[b.brand] ?? "#94a3b8"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  );
}
