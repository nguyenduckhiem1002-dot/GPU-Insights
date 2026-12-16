export function fmtVnd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "Chưa có dữ liệu";
  return new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " ₫";
}

export function fmtShortVnd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${(Math.round(m * 10) / 10).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`;
  }
  return new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " ₫";
}

export function fmtNum(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return "Chưa có dữ liệu";
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(n);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "Chưa có dữ liệu";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
  } catch {
    return iso;
  }
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "Chưa có dữ liệu";
  try {
    const d = new Date(iso);
    return d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "Chưa có dữ liệu";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export const BRAND_LABEL: Record<string, string> = { nvidia: "NVIDIA", amd: "AMD", intel: "Intel", unknown: "Khác" };
export const SEGMENT_LABEL: Record<string, string> = { gaming: "Gaming", workstation: "Workstation", datacenter: "Data Center", unknown: "Khác" };
export const CONDITION_LABEL: Record<string, string> = { new: "Hàng mới", used: "Hàng cũ", refurbished: "Tân trang" };
export const FRESHNESS_LABEL: Record<string, string> = {
  fresh: "Mới cập nhật",
  needs_refresh: "Cần cập nhật (>24h)",
  stale: "Quá hạn (>72h)",
  unknown: "Chưa rõ",
};
