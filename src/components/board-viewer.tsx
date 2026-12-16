"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Image as Photo, Rotate3D } from "lucide-react";
import type { Board } from "@/server/boards";
import { GpuImage } from "./gpu-image";

type Mode = "photo" | "loading" | "model" | "failed";

/** The photos remain usable without JS, WebGL, or any model files. */
export function BoardViewer({ board, large = false }: { board: Board; large?: boolean }) {
  const [mode, setMode] = useState<Mode>("photo");
  const host = useRef<HTMLDivElement>(null);
  const active = mode === "loading" || mode === "model";

  useEffect(() => {
    const el = host.current;
    const file = board.model;
    if (!active || !file || !el) return;
    let cancelled = false;
    const fail = () => { if (!cancelled) setMode("failed"); };
    const timeout = window.setTimeout(fail, 45000);
    // Arc, Radeon and RTX pages share the same chunk. No viewer or GLB traffic before intent.
    import("@google/model-viewer").then(() => {
      if (cancelled) return;
      const viewer = document.createElement("model-viewer");
      viewer.setAttribute("alt", "Mô hình 3D minh họa " + board.sku);
      viewer.setAttribute("camera-controls", "");
      viewer.setAttribute("touch-action", "pan-y");
      viewer.setAttribute("disable-pan", "");
      viewer.setAttribute("interaction-prompt", "none");
      viewer.setAttribute("shadow-intensity", "0.85");
      viewer.setAttribute("camera-orbit", board.orbit || "20deg 72deg auto");
      viewer.setAttribute("loading", "eager");
      viewer.addEventListener("error", fail);
      viewer.addEventListener("load", () => {
        window.clearTimeout(timeout);
        if (!cancelled) setMode("model");
      });
      el.replaceChildren(viewer);
      viewer.setAttribute("src", file);
    }).catch(fail);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      el.replaceChildren();
    };
  }, [active, board.model, board.orbit, board.sku]);

  return (
    <figure className={"board-viewer " + (large ? "board-large" : "board-small")} data-sku={board.key}>
      <div
        className="board-stage"
        onPointerMove={(event) => {
          if (active || !large || event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          const stage = event.currentTarget;
          const rect = stage.getBoundingClientRect();
          stage.style.setProperty("--tilt-x", (0.5 - (event.clientY - rect.top) / rect.height) * 14 + "deg");
          stage.style.setProperty("--tilt-y", ((event.clientX - rect.left) / rect.width - 0.5) * 18 + "deg");
        }}
        onPointerLeave={({ currentTarget }) => {
          currentTarget.style.removeProperty("--tilt-x");
          currentTarget.style.removeProperty("--tilt-y");
        }}
      >
        <div aria-hidden="true" className="board-dial"><span /></div>
        <div aria-hidden="true" className="board-sight" />
        {mode !== "model" && (
          <div className="board-stand">
            <div className="board-photo">
              <GpuImage src={board.poster} alt={board.sku} width={850} height={850} eager={large} />
            </div>
          </div>
        )}
        <div className="board-webgl" ref={host} aria-hidden={mode !== "model"} hidden={!active} />
        {board.model && (
          <button type="button" className="view-toggle" onClick={() => setMode(active ? "photo" : "loading")}>
            {active ? <><Photo size={15} /> Xem ảnh</> : <><Box size={16} /> Xem 3D</>}
          </button>
        )}
        {active && <span role="status" className="board-status">
          {mode === "loading" ? "Đang tải mô hình…" : <><Rotate3D size={15} /> Kéo để xoay · Chụm để thu phóng</>}
        </span>}
      </div>
      <figcaption>
        {mode === "failed" && <span role="alert">Không tải được mô hình, đang hiển thị ảnh. </span>}
        {mode === "model" ? "Mô hình 3D minh họa" : board.renderPoster ? "Ảnh kết xuất 3D" : "Ảnh minh họa"}: {board.sku}
        {" · "}<a className="hover:underline" href={board.link} target="_blank" rel="noopener noreferrer nofollow">{board.source} ↗</a>
        {board.modelCredit && (
          <span className="mt-1 block">
            3D: <a className="underline" href={board.modelCredit.sourceUrl} target="_blank" rel="noopener noreferrer">{board.modelCredit.author}</a>
            {" · "}<a className="underline" href={board.modelCredit.licenseUrl} target="_blank" rel="noopener noreferrer">{board.modelCredit.license}</a>
            {" · "}{board.modelCredit.changes}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
