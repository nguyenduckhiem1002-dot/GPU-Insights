"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Ảnh sản phẩm thật từ nhà bán lẻ.
 * Không dùng placeholder/AI image. Nếu thiếu hoặc tải lỗi → trạng thái thiếu ảnh rõ ràng.
 * Dùng <img> trực tiếp vì ảnh đến từ nhiều CDN nhà bán; bật lazy loading.
 */
export function GpuImage({
  src,
  alt,
  className,
  eager = false,
  compact = false,
  width,
  height,
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  eager?: boolean;
  compact?: boolean;
  width?: number;
  height?: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);

  if (!src || failed === src) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-lg text-center",
          compact ? "min-h-[72px] px-2 py-2" : "min-h-[140px] px-4 py-6",
          className,
        )}
        style={{ background: "var(--surface-2)", color: "var(--muted)" }}
        role="img"
        aria-label={`Thiếu ảnh: ${alt}`}
      >
        <ImageOff className={compact ? "size-4" : "size-5"} />
        {!compact ? <span className="text-[11px]">Chưa có ảnh sản phẩm</span> : null}
      </div>
    );
  }

  return (
     
    <img
      key={src}
      ref={(image) => { if (image?.complete && !image.naturalWidth) setFailed(src); }}
      src={src}
      alt={alt}
      className={className}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      referrerPolicy="no-referrer"
      width={width}
      height={height}
      onError={() => setFailed(src)}
    />
  );
}
