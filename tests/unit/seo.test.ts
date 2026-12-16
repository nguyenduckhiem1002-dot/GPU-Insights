import { describe, expect, it, vi } from "vitest";
import { catalogPage, catalogUrl } from "@/lib/catalog";
import { absolute, catalogMetadata, gpuMetadata, gpuName, jsonLd, pageMetadata, publicPages } from "@/server/seo";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

vi.mock("@/server/queries", () => ({
  getAllVariants: () => [{ slug: "rtx-4060-ti-16gb" }, { slug: "rtx-4060-ti-8gb" }],
}));

describe("GPU search and social metadata", () => {
  it("maps the public pages and exact VRAM variants, not private or filtered URLs", () => {
    const urls = sitemap().map(row => row.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const path of Object.keys(publicPages) as Array<keyof typeof publicPages>) {
      const meta = pageMetadata(path);
      expect(urls).toContain(meta.alternates?.canonical);
      expect(meta.openGraph?.url).toBe(absolute(path));
      expect(meta.twitter?.images).toBeTruthy();
    }
    expect(urls).toContain(absolute("/gpus/rtx-4060-ti-8gb"));
    expect(urls).toContain(absolute("/gpus/rtx-4060-ti-16gb"));
    expect(urls.some(url => /\/api|\/favorites|\?/.test(url))).toBe(false);
    expect(robots().sitemap).toEqual(absolute("/sitemap.xml"));
  });

  it("distinguishes catalog pages and keeps filter and invalid URLs out of search", () => {
    expect(catalogMetadata({ page: "1" }, 55).alternates?.canonical).toBe(absolute("/gpus"));
    expect(catalogMetadata({ page: "2", utm_source: "abc" }, 55).alternates?.canonical).toBe(absolute("/gpus?page=2"));
    for (const params of [{ q: "rtx" }, { brand: "amd" }, { page: "4" }, { page: "2.5" }, { page: ["2", "3"] }]) {
      expect(catalogMetadata(params, 55).robots).toMatchObject({ index: false });
    }
    expect(catalogPage("2.5")).toBe(1);
    expect(catalogUrl(1, "page=3&brand=intel")).toBe("/gpus?brand=intel");
    expect(catalogUrl(3)).toBe("/gpus?page=3");
  });

  it("does not promise offers when quotes expire or double the memory size", () => {
    const meta = gpuMetadata({
      slug: "arc-b580-12gb", name: "Arc B580 12GB", brand: "intel", memoryType: "GDDR6",
      memoryBandwidthGbs: 456, tdpW: 190, newPrice: null,
    });
    expect(meta.alternates?.canonical).toBe(absolute("/gpus/arc-b580-12gb"));
    expect(meta.description).not.toMatch(/giá tham khảo|nơi bán/);
    expect(gpuName("Radeon RX 6750 GRE 10GB 10GB")).toBe("Radeon RX 6750 GRE 10GB");
  });

  it("escapes a literal closing tag in JSON-LD without changing the text", () => {
    const name = "</script><script>";
    const encoded = jsonLd({ name });
    expect(encoded).not.toContain("<");
    expect(JSON.parse(encoded)).toEqual({ "@context": "https://schema.org", name });
  });
});
