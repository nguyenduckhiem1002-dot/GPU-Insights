/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Metadata is computed locally. Keep canonical + social tags inside the initial <head>.
  htmlLimitedBots: /.*/,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.hstatic.net" },
      { protocol: "https", hostname: "cdn-files.hacom.vn" },
      { protocol: "https", hostname: "hanoicomputercdn.com" },
      { protocol: "https", hostname: "bizweb.dktcdn.net" },
      { protocol: "https", hostname: "hqdigital.bizweb.vn" },
      { protocol: "https", hostname: "kccshop.vn" },
      { protocol: "https", hostname: "cdn.hstatic.net" },
      { protocol: "https", hostname: "product.hstatic.net" },
      { protocol: "https", hostname: "cdn.hstatic.net" },
    ],
  },
  outputFileTracingIncludes: {
    "/*": ["./data/gpu-insights.db", "./src/db/schema.sql", "./data/price-observations/*.json"],
    "/gpus/*": ["./public/models/*.glb", "./public/hardware/*.webp"],
  },
  serverExternalPackages: ["better-sqlite3"],
};
export default nextConfig;
