"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Box, Cpu, Gauge, MemoryStick, Zap } from "lucide-react";
import { BRAND_LABEL, FRESHNESS_LABEL, fmtVnd, fmtNum } from "@/lib/format";
import type { Board } from "@/server/boards";
import { BoardViewer } from "./board-viewer";

type Feature = {
  board: Board; chip: string; brand: string; architecture: string | null;
  vram: number; memory: string | null; bandwidth: number | null; tdp: number | null;
  price: number | null; sources: number; freshness: string; observed: string | null;
};

export function GpuShowcase({ items, catalog }: { items: Feature[]; catalog: string }) {
  const [index, setIndex] = useState(0);
  const gpu = items[index];
  if (!gpu) return (
    <div className="mx-auto max-w-[1400px] px-6 py-12">
      <h1 className="mb-4 text-4xl font-bold">Thị trường GPU Việt Nam</h1>
      <Link href={catalog} className="gi-primary">Tra cứu GPU <ArrowRight size={17} /></Link>
    </div>
  );
  const { board } = gpu;
  const shift = (by: number) => setIndex((i) => (i + by + items.length) % items.length);

  return (
    <section className="showcase" aria-label="GPU tiêu biểu" aria-roledescription="bộ sưu tập">
      <div className="showcase-grid mx-auto max-w-[1400px] px-4 sm:px-6">
        <div key={board.slug} className="showcase-info gi-enter" aria-live="polite" aria-atomic="true">
          <h1 className="instrument-label"><span className="instrument-bars" /> Giá GPU Việt Nam <span>/</span> {BRAND_LABEL[gpu.brand]} {gpu.architecture}</h1>
          <h2>{gpu.chip.replace(/^Radeon /i, "")}</h2>
          <dl className="feature-specs">
            <div><dt><MemoryStick /> VRAM</dt><dd>{gpu.vram} GB <small>{gpu.memory}</small></dd></div>
            <div><dt><Gauge /> Băng thông</dt><dd>{gpu.bandwidth ? fmtNum(gpu.bandwidth) + " GB/s" : "—"}</dd></div>
            <div><dt><Zap /> TDP</dt><dd>{gpu.tdp ? gpu.tdp + " W" : "—"}</dd></div>
          </dl>
          <div className="feature-quote">
            <div>Giá trung vị · Hàng mới {gpu.sources > 0 && <span> / {gpu.sources} nguồn</span>}</div>
            <strong>{gpu.price ? fmtVnd(gpu.price) : "Chưa có giá mới"}</strong>
            <p>
              {gpu.price ? (
                <>{gpu.observed}{gpu.freshness !== "fresh" && <span> · {FRESHNESS_LABEL[gpu.freshness]}</span>}
                  {gpu.sources === 1 && <span> · Chưa đủ đối chiếu</span>}</>
              ) : "Xem thông số và lịch sử giá của phiên bản này."}
            </p>
          </div>
          <div className="feature-actions">
            <Link href={"/gpus/" + board.slug} className="gi-primary">Xem chi tiết <ArrowUpRight size={18} /></Link>
            <Link href={catalog} className="gi-secondary"><Cpu size={16} /> Tra cứu GPU</Link>
          </div>
        </div>
        <BoardViewer key={board.key} board={board} large />
        {items.length > 1 && (
          <div className="feature-nav">
            <div className="feature-toggles" role="group" aria-label="Chọn GPU">
              {items.map((item, i) => (
                <button key={item.board.slug} type="button" aria-pressed={index === i} onClick={() => setIndex(i)}>
                  <span>0{i + 1}</span>
                  {item.chip.replace(/^Radeon /i, "")}
                  {item.board.model && <Box size={14} aria-label="Có mô hình 3D" />}
                </button>
              ))}
            </div>
            <div className="feature-arrows">
              <button type="button" onClick={() => shift(-1)} aria-label="GPU trước"><ArrowLeft size={17} /></button>
              <button type="button" onClick={() => shift(1)} aria-label="GPU tiếp theo"><ArrowRight size={17} /></button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
