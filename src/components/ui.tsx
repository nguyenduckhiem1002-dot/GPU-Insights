"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/* ---------------- Button ---------------- */
type BtnVariant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type BtnSize = "sm" | "md" | "lg" | "icon";

const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-[var(--accent)] text-[#04110f] hover:brightness-110 font-semibold",
  secondary: "bg-[var(--surface-2)] text-[var(--text)] hover:brightness-110 border",
  ghost: "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]",
  outline: "border text-[var(--text)] hover:bg-[var(--surface-2)]",
  danger: "bg-[var(--danger)] text-white hover:brightness-110",
};
const btnSizes: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px] rounded-lg gap-1.5",
  md: "h-9 px-4 text-sm rounded-lg gap-2",
  lg: "h-11 px-5 text-[15px] rounded-xl gap-2",
  icon: "size-9 rounded-lg",
};

export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }>(
  function Button({ className, variant = "secondary", size = "md", type = "button", ...props }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn("inline-flex items-center justify-center whitespace-nowrap transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none", btnVariants[variant], btnSizes[size], className)}
        {...props}
      />
    );
  },
);

/* ---------------- Badge ---------------- */
type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "info" | "violet";
const tones: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: "var(--surface-2)", fg: "var(--muted)" },
  accent: { bg: "var(--accent-soft)", fg: "var(--accent)" },
  ok: { bg: "rgba(74, 222, 128, 0.13)", fg: "var(--ok)" },
  warn: { bg: "rgba(245, 158, 11, 0.14)", fg: "var(--warn)" },
  danger: { bg: "rgba(248, 113, 113, 0.14)", fg: "var(--danger)" },
  info: { bg: "rgba(34, 211, 238, 0.12)", fg: "var(--accent-2)" },
  violet: { bg: "rgba(167, 139, 250, 0.14)", fg: "#a78bfa" },
};

export function Badge({ tone = "neutral", className, children, title }: { tone?: Tone; className?: string; children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-none", className)}
      style={{ background: tones[tone].bg, color: tones[tone].fg }}
    >
      {children}
    </span>
  );
}

/* ---------------- Card ---------------- */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("gi-card", className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeader({ title, desc, icon, action, className }: { title: string; desc?: string; icon?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-end justify-between gap-4", className)}>
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          {icon}
          {title}
        </h2>
        {desc ? (
          <p className="mt-1 text-[13px]" style={{ color: "var(--muted)" }}>
            {desc}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/* ---------------- Tooltip (lightweight, accessible) ---------------- */
export function InfoTip({ text, children }: { text: string; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <span className="relative inline-flex items-center">
      <span
        tabIndex={0}
        aria-label={text}
        className="gi-tip inline-flex cursor-help items-center"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children ?? "?"}
      </span>
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-lg border px-3 py-2 text-[12px] font-normal leading-snug shadow-xl"
          style={{ background: "var(--surface)", color: "var(--text)" }}
        >
          {text}
        </span>
      )}
    </span>
  );
}

/* ---------------- States ---------------- */
export function EmptyState({ title, desc, icon, action }: { title: string; desc?: string; icon?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="gi-card flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      {icon ? <div className="mb-1 grid size-10 place-items-center rounded-xl" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>{icon}</div> : null}
      <p className="text-sm font-medium">{title}</p>
      {desc ? <p className="max-w-md text-[13px]" style={{ color: "var(--muted)" }}>{desc}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Đã có lỗi xảy ra", desc, onRetry }: { title?: string; desc?: string; onRetry?: () => void }) {
  return (
    <div className="gi-card flex flex-col items-center justify-center gap-2 border-[var(--danger)] px-6 py-12 text-center">
      <p className="text-sm font-semibold" style={{ color: "var(--danger)" }}>{title}</p>
      {desc ? <p className="max-w-md text-[13px]" style={{ color: "var(--muted)" }}>{desc}</p> : null}
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>Thử lại</Button>
      ) : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("gi-skeleton rounded-lg", className)} />;
}


/* ---------------- Format helpers (re-export từ lib thuần, dùng được cả server) ---------------- */
export { fmtVnd, fmtShortVnd, fmtNum, fmtDate, fmtDateTime, timeAgo, BRAND_LABEL, SEGMENT_LABEL, CONDITION_LABEL, FRESHNESS_LABEL } from "@/lib/format";
