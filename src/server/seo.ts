import type { Metadata } from "next";
import { PAGE_SIZE, catalogPage, catalogUrl } from "@/lib/catalog";
import { BRAND_LABEL } from "@/lib/format";
import type { VariantWithPrice } from "./queries";

// Never infer a canonical from the request host or a Vercel preview deployment.
export const siteName = "GPU Insights";
export const siteUrl = new URL(process.env.SITE_URL || "https://gpu-insights.vercel.app").origin;
export const absolute = (path: string) => new URL(path, siteUrl).href;
export const gpuPath = (slug: string) => `/gpus/${encodeURIComponent(slug)}`;

export const publicPages = {
  "/": [
    "Giá card đồ họa tại Việt Nam và công cụ so sánh GPU",
    "Tra cứu giá GPU NVIDIA, AMD và Intel từ các cửa hàng Việt Nam. So sánh thông số, lịch sử giá và ước tính VRAM để chạy mô hình AI trên máy.",
  ],
  "/gpus": [
    "Danh sách GPU và giá card đồ họa tại Việt Nam",
    "Lọc card đồ họa theo hãng, VRAM, phân khúc và ngân sách. Xem giá tham khảo theo từng phiên bản GPU và đối chiếu thông số kỹ thuật.",
  ],
  "/prices": [
    "Lịch sử và biến động giá GPU tại Việt Nam",
    "Xem biểu đồ giá card đồ họa theo thời gian, mức giá thấp nhất, cao nhất và số nguồn bán lẻ ghi nhận cho từng GPU.",
  ],
  "/so-sanh": [
    "So sánh từng cặp card đồ họa và giá GPU tại Việt Nam",
    "Xem các cặp GPU thường được cân nhắc cùng nhau. Đối chiếu giá mua rời, VRAM, bộ nguồn và chọn theo nhu cầu thay vì chỉ nhìn tên card.",
  ],
  "/compare": [
    "So sánh GPU theo giá, VRAM và thông số kỹ thuật",
    "Đặt tối đa 4 GPU cạnh nhau để so sánh giá tham khảo, băng thông bộ nhớ, mức tiêu thụ điện và khả năng chạy AI.",
  ],
  "/ai": [
    "Chọn GPU chạy LLM, Stable Diffusion và FLUX",
    "Đối chiếu khả năng chạy mô hình ngôn ngữ, tạo ảnh và tinh chỉnh AI của từng GPU theo VRAM, băng thông và phần mềm hỗ trợ.",
  ],
  "/vram": [
    "Tính VRAM cần thiết để chạy LLM trên máy",
    "Ước tính bộ nhớ GPU cho trọng số, KV cache và phần mềm khi chạy LLM. Đổi mức lượng tử hóa, độ dài ngữ cảnh, kích thước lô và số GPU.",
  ],
  "/advisor": [
    "Tư vấn chọn GPU theo nhu cầu và ngân sách",
    "Tìm card đồ họa phù hợp với ngân sách, bộ nguồn và tác vụ AI. Xem lý do đề xuất và giá tham khảo của từng lựa chọn.",
  ],
  "/sources": [
    "Nguồn giá GPU và phương pháp đánh giá",
    "Xem nguồn thông số và giá bán lẻ GPU, cách loại giá bất thường, tính giá trung vị và ước tính khả năng chạy AI.",
  ],
} as const;

export function metadata(path: string, title: string, description: string, photo?: string | null): Metadata {
  const url = absolute(path);
  const image = photo?.startsWith("https://")
    ? { url: photo, alt: title }
    : { url: absolute("/share-image"), alt: siteName, width: 1200, height: 630 };
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { type: "website", locale: "vi_VN", siteName, title, description, url, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export function pageMetadata(path: keyof typeof publicPages) {
  const [title, description] = publicPages[path];
  return metadata(path, path === "/" ? `${title} | ${siteName}` : title, description);
}

type Params = Record<string, string | string[] | undefined>;

export function catalogMetadata(query: Params, totalItems: number): Metadata {
  const page = catalogPage(typeof query.page === "string" ? query.page : null);
  const filtered = ["q", "brand", "segment", "series", "vramMin", "priceMin", "priceMax", "priced", "stock", "sort", "dir"]
    .some(key => query[key] != null);
  const invalid = (query.page != null && query.page !== String(page)) || page > Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (filtered || invalid) {
    return { ...pageMetadata("/gpus"), alternates: null, robots: { index: false, follow: true } };
  }
  const [title, description] = publicPages["/gpus"];
  return metadata(catalogUrl(page), page > 1 ? `${title} - Trang ${page}` : title, description);
}

// Some catalog entries already include the memory size in the chip name.
export function gpuName(name: string) {
  return name.replace(/(\b\d+GB) \1$/i, "$1");
}

export function gpuMetadata(gpu: Pick<VariantWithPrice, "name" | "slug" | "brand" | "memoryType" | "memoryBandwidthGbs" | "tdpW" | "newPrice">, photo?: string | null) {
  const name = gpuName(gpu.name);
  const specs = [BRAND_LABEL[gpu.brand], gpu.memoryType,
    gpu.memoryBandwidthGbs && `băng thông ${gpu.memoryBandwidthGbs} GB/s`,
    gpu.tdpW && `TDP ${gpu.tdpW} W`].filter(Boolean).join(", ");
  return metadata(gpuPath(gpu.slug),
    `${name}: ${gpu.newPrice ? "giá và thông số" : "thông số và khả năng AI"}`,
    `${name}: ${specs}. ${gpu.newPrice ? "Xem giá tham khảo tại Việt Nam và so sánh nơi bán." : "Xem khả năng chạy AI và đối chiếu với các GPU khác."}`,
    photo,
  );
}

export function jsonLd(data: object) {
  return JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
}
