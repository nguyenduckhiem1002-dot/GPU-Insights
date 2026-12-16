"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Box, ChevronLeft, ChevronRight, Cpu, Scale, Timer, SlidersHorizontal } from "lucide-react";
import { BRAND_LABEL, fmtNum, fmtShortVnd, fmtVnd } from "@/lib/format";
import type { Board } from "@/server/boards";
import { BoardViewer } from "./board-viewer";

export type ShowcaseItem = {
  board: Board;
  chip: string;
  vram: number;
  memory: string | null;
  tdp: number | null;
  price: number | null;
  sources: number;
  editions: { label: string; price: number; retailer: string }[];
};
type MarketData = {
  showcase: ShowcaseItem[];
  prices: { brand: string; bins: number[] }[];
  picks: { slug: string; name: string; price: number; sources: number }[];
  coverage: { brand: string; count: number }[];
  summary: { variants: number; retailers: number; priced: number; points: number; date: string };
};

const tones: Record<string, string> = { nvidia: "#6b9b3d", amd: "#c3545e", intel: "#3277ab" };
const short = (chip: string) => chip.replace(/^(?:GeForce|Radeon) /i, "");
const getLabel = (index: number, length: number) =>
  index === length - 1 ? "Từ " + index * 2 + " triệu" : index * 2 + " đến dưới " + (index + 1) * 2 + " triệu";

function Distribution({ prices }: Pick<MarketData, "prices">) {
  const [filter, setFilter] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const data = prices.filter((p) => !filter || p.brand === filter);
  const counts = Array.from({ length: prices[0]?.bins.length ?? 31 }, (_, i) => data.reduce((a, p) => a + p.bins[i], 0));
  const sum = counts.reduce((a, n) => a + n, 0);
  const peak = Math.max(1, ...counts);
  const selected = hover ?? (sum ? counts.indexOf(peak) : 0);
  const w = 930;
  const xStep = w / counts.length;
  const points = counts.map((value, i) => [xStep * (i + 0.5), 126 - 113 * value / peak]);
  const graph = points.map(([x, y]) => x + "," + y).join(" ");
  const band = getLabel(selected, counts.length);
  return (
    <section className="db-panel db-chart" aria-labelledby="dashboard-title">
      <div className="db-topline">
        <h1 className="panel-title" id="dashboard-title">Giá GPU Việt Nam</h1>
        <select value={filter} onChange={(e) => {setFilter(e.target.value); setHover(null);}} aria-label="Lọc phân bố giá theo hãng">
          <option value="">Tất cả hãng</option>
          {prices.map((p) => <option key={p.brand} value={p.brand}>{BRAND_LABEL[p.brand] ?? p.brand}</option>)}
        </select>
      </div>
      <div className="db-metric">
        <span>{fmtNum(sum)} báo giá <span className="db-retail-type">mua rời </span>· triệu ₫</span>
        {sum > 0 && <span className="db-band">{band} <b>{counts[selected]}</b></span>}
      </div>
      {sum ? <>
        <div className="db-graph" onPointerMove={({currentTarget: el, clientX}) => {
          const rect = el.getBoundingClientRect();
          setHover(Math.min(counts.length - 1, Math.max(0, Math.floor((clientX - rect.left) / rect.width * counts.length))));
        }} onPointerLeave={() => setHover(null)}>
          <svg width="100%" height="100%" viewBox="0 0 930 128" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="db-stroke">
                <stop stopColor="#6c9eb9" /><stop offset=".45" stopColor="#8ebbd1" />
                <stop offset=".7" stopColor="#b7deeb" /><stop offset="1" stopColor="#9ebcf2" />
              </linearGradient>
              <linearGradient id="db-fade" x2="0" y2="1">
                <stop stopColor="#7cb8d8" stopOpacity=".25" /><stop offset="1" stopColor="#7cb8d8" stopOpacity="0"/>
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4, 5, 6].map(i => <line key={i} x1={i * 5 * xStep} x2={i * 5 * xStep} y1="0" y2="126" stroke="#ffffff20" />)}
            {[42, 84, 126].map(i => <line key={i} y1={i} y2={i} x1="0" x2="930" stroke="#ffffff12" />)}
            <polygon points={points[0][0] + ",126 " + graph + " " + points.at(-1)![0] + ",126"} fill="url(#db-fade)" />
            {points.map(([x, y], i) => <g key={i} opacity={i === selected ? 1 : .55}>
              {Array.from({length: 6}, (_, j) =>
                <rect key={j} x={x - 11 + 4 * j} y={y} width="2" height={126-y} rx="1"
                  fill={i === selected ? "#b2def3" : i < 7 ? "#4f8ca9" : i < 16 ? "#649cba" : i < 23 ? "#7db1cc" : "#94b8dd"} />)}
            </g>)}
            <polyline points={graph} fill="none" stroke="url(#db-stroke)" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <line x1={points[selected][0]} x2={points[selected][0]} y1="0" y2="126" stroke="#ffffffb0" strokeDasharray="4 3" />
          </svg>
          <span className="db-cursor" style={{left: (100 * points[selected][0] / w) + "%", top: (100 * points[selected][1] / 128) + "%"}} />
          <input type="range" min="0" max={counts.length - 1} step="1" value={selected}
            aria-label="Số báo giá theo khoảng giá, triệu đồng" aria-valuetext={band + ": " + counts[selected] + " báo giá"}
            onChange={(e) => setHover(Number(e.currentTarget.value))} />
        </div>
        <div className="db-axis" aria-hidden="true">
          {["0", "10", "20", "30", "40", "50", "60+"].map((label, i) =>
            <span key={label} style={{ left: (100 * 5 * i / counts.length) + "%" }}>{label}</span>)}
        </div>
      </> : <p className="db-no-data">Chưa có giá mua rời còn hiệu lực.</p>}
    </section>
  );
}

function Coverage({ summary, coverage }: Pick<MarketData, "summary" | "coverage">) {
  return <section className="db-panel db-coverage">
    <div className="db-topline">
      <h2 className="panel-title">Độ phủ thị trường</h2>
      <Link href="/sources" className="db-arrow" aria-label="Nguồn và phương pháp"><ArrowUpRight size={17} /></Link>
    </div>
    <Link className="db-overview" href="/gpus">
      <strong>{summary.priced}<span>/{summary.variants}</span></strong>
      <span>phiên bản có giá</span>
    </Link>
    <div className="db-brand-list">
      {coverage.map(({brand, count}) => (
        <Link key={brand} href={"/gpus?brand=" + brand} className="db-brand-line">
          <span>{BRAND_LABEL[brand] ?? brand}</span>
          <span className="db-dot-line" style={{color: tones[brand]}} aria-hidden="true">
            {Array.from({length: count}, (_, j) => <i key={j} />)}
          </span>
          <strong>{count}</strong>
        </Link>
      ))}
    </div>
    <div className="db-counters">
      <Link href="/sources"><strong>{summary.retailers}</strong> cửa hàng</Link>
      <Link href="/prices"><strong>{fmtNum(summary.points)}</strong> điểm lịch sử</Link>
    </div>
  </section>;
}

function Picks({ picks }: Pick<MarketData, "picks">) {
  return <div className="db-stack">
    <section className="db-panel db-picks">
      <div className="db-topline">
        <h2 className="panel-title">Nhiều nguồn đối chiếu</h2>
        <Link className="db-arrow" href="/gpus?view=table" aria-label="Bảng giá GPU"><SlidersHorizontal size={15} /></Link>
      </div>
      <div className="db-tickets">
        {picks.map((p) => (
          <Link key={p.slug} href={"/gpus/" + p.slug} className="db-ticket">
            <span><strong>{p.name}</strong><small>{p.sources} nguồn · Trung vị</small></span>
            <span className="db-ticks" aria-hidden="true">{Array.from({length: p.sources}, (_, j) => <i key={j} />)}</span>
            <b>{fmtShortVnd(p.price)}</b>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        ))}
        {picks.length === 0 && <p className="db-no-data">Chưa có đủ nguồn để đối chiếu.</p>}
      </div>
    </section>
    <Link className="db-panel db-advisor" href="/advisor">
      <span><small>Ngân sách & nhu cầu</small>Chọn GPU phù hợp</span>
      <span aria-hidden="true"><ArrowUpRight size={22} /></span>
    </Link>
  </div>;
}

function Spotlight({ item, flip, count, current }: { item: ShowcaseItem; flip: (offset: number) => void; count: number; current: number }) {
  const { board, chip } = item;
  return <section className="db-panel db-spotlight" aria-label="GPU tiêu biểu" aria-roledescription="bộ sưu tập">
    <div className="db-topline">
      <Link href={"/gpus/" + board.slug} className="db-spotlight-title">
        <h2>{short(chip)}</h2><ArrowUpRight size={17} />
      </Link>
      {count > 1 && <div className="db-pager">
        <button type="button" aria-label="GPU trước" onClick={() => flip(-1)}><ChevronLeft size={18} /></button>
        <button type="button" aria-label="GPU tiếp theo" onClick={() => flip(1)}><ChevronRight size={18} /></button>
      </div>}
    </div>
    <div className="db-lightbox" key={board.key} aria-live="polite">
      <BoardViewer board={board} large />
    </div>
    <span className="db-pages" aria-label={`Mẫu ${current + 1} trên ${count}`}>{Array.from({length:count}, (_, j) => <i key={j} className={j === current ? "db-on" : ""} />)}</span>
  </section>;
}

function Editions({ item }: { item: ShowcaseItem }) {
  const { chip, vram, memory, tdp, board, price, sources, editions } = item;
  const current = "/gpus/" + board.slug;
  return <section className="db-panel db-editions" aria-live="polite">
    <div className="db-topline">
      <h2 className="panel-title">So sánh phiên bản</h2>
      <Link href={current} className="db-arrow" aria-label="Mở chi tiết GPU"><ArrowUpRight size={17} /></Link>
    </div>
    <div className="db-spec-block">
      <div>
        <strong>{short(chip)}</strong>
        <span>{vram} GB {memory} {tdp ? " · " + tdp + " W" : ""}</span>
      </div>
      <span className="db-chip" aria-hidden="true"><Cpu size={36} strokeWidth={1.25} /></span>
    </div>
    <div className="db-median">
      <span>{sources ? "Trung vị · " + sources + " nguồn" : "Giá trung vị"}</span>
      <strong>{price ? fmtVnd(price) : "Chưa có giá"}</strong>
    </div>
    <div className="db-edition-rows">
      {editions.map((e) => (
        <Link key={e.label} href={current + "#phien-ban"} title={e.retailer} className="db-edition">
          <span>{e.label}</span><strong>{fmtShortVnd(e.price)}</strong>
        </Link>
      ))}
    </div>
    <Link className="db-bar" href={current + (editions.length ? "#phien-ban" : "")}>
      {editions.length > 1 ? <><Scale size={16}/> So giá từng bản</> : "Xem thông số và nơi bán"}
      <ArrowRight size={17}/>
    </Link>
  </section>;
}

export function MarketDashboard({ showcase, prices, picks, coverage, summary }: MarketData) {
  const [index, setIndex] = useState(0);
  const item = showcase[index];
  return <>
    <div className="db-grid">
      <Distribution prices={prices} />
      {item && <Spotlight item={item} flip={(n) => setIndex((i) => (i+n+showcase.length)%showcase.length)}
        count={showcase.length} current={index} />}
      <Coverage summary={summary} coverage={coverage} />
      <Picks picks={picks} />
      {item && <Editions item={item} />}
    </div>
    <div className="db-foot">
      <Link href="/sources"><Timer size={15}/> Lần kiểm tra gần nhất: {summary.date} (VN)</Link>
      <nav className="db-model-links" aria-label="Mô hình GPU 3D">
        <span><Box size={16} /> Xem 3D</span>
        <Link href="/gpus/rtx-3080-10gb">RTX 3080 <ArrowUpRight size={13}/></Link>
        <Link href="/gpus/rtx-3090-24gb">RTX 3090 <ArrowUpRight size={13}/></Link>
      </nav>
      <Link href="/prices">Xem lịch sử giá <ArrowUpRight size={15}/></Link>
    </div>
  </>;
}
