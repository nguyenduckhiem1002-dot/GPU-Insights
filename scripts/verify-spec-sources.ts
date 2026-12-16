/**
 * Phase 2 — Kiểm tra URL nguồn thông số & framework tồn tại thực tế và có chứa thông tin dẫn chứng.
 * Chạy: npx tsx scripts/verify-spec-sources.ts
 * Ghi: data/spec-source-verification.json
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const db = new Database(path.resolve(process.cwd(), "data/gpu-insights.db"), { readonly: true });
const UA = "gpu-insights-collector/1.0 (research; Vietnamese GPU pricing project)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url: string): Promise<{ status: number; text: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) });
      if (res.status === 429) { await sleep(3000 * (attempt + 1)); continue; }
      // Follow redirects handled by fetch; for Wikipedia Template URLs the page may 404 → API fallback
      const text = await res.text();
      return { status: res.status, text };
    } catch {
      await sleep(1500);
    }
  }
  return { status: 0, text: "" };
}

async function main() {
  const rows = db.prepare("SELECT slug, name, spec_source_url as specUrl, framework_source_url as fwUrl, cuda_support as cuda, rocm_support as rocm, oneapi_support as oneapi FROM gpu_chips").all() as {
    slug: string; name: string; specUrl: string; fwUrl: string | null; cuda: string | null; rocm: string | null; oneapi: string | null;
  }[];

  const urls = new Map<string, { kind: "spec" | "framework"; chips: string[] }>();
  for (const r of rows) {
    if (!urls.has(r.specUrl)) urls.set(r.specUrl, { kind: "spec", chips: [] });
    urls.get(r.specUrl)!.chips.push(r.name);
    if (r.fwUrl) {
      if (!urls.has(r.fwUrl)) urls.set(r.fwUrl, { kind: "framework", chips: [] });
      urls.get(r.fwUrl)!.chips.push(r.name);
    }
  }

  const results: { url: string; kind: string; status: number; ok: boolean; note: string; namesFound: number; namesChecked: number }[] = [];
  for (const [url, meta] of urls) {
    let { status, text } = await fetchText(url);
    let note = "";
    // Wikipedia Template: URL (namespace) → dùng API để lấy nội dung
    if (url.includes("wikipedia.org/wiki/Template:")) {
      const page = url.split("/wiki/")[1];
      const api = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=text&format=json&formatversion=2`;
      const r2 = await fetchText(api);
      if (r2.status === 200) {
        try {
          const j = JSON.parse(r2.text) as { parse?: { text?: string } };
          text = (j.parse?.text ?? "").replace(/<[^>]+>/g, " ");
          status = 200;
          note = "via Wikipedia API (Template namespace)";
        } catch { note = "API parse error"; }
      }
    }
    const lower = text.toLowerCase();
    // Kiểm tra tên chip (dạng chuẩn hoá) xuất hiện trong trang (bỏ tiền tố thương hiệu chung)
    let found = 0;
    const checked = meta.chips.length > 20 ? meta.chips.slice(0, 20) : meta.chips;
    for (const n of checked) {
      const norm = n.replace(/^GeForce\s+/i, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
      const pageNorm = lower.replace(/[^a-z0-9]/gi, "");
      if (pageNorm.includes(norm)) found++;
    }
    const ok = status === 200 && (meta.kind === "framework" ? text.length > 500 : found > 0);
    results.push({ url, kind: meta.kind, status, ok, note, namesFound: found, namesChecked: checked.length });
    console.log(`${ok ? "OK  " : "FAIL"} [${meta.kind}] ${status} names ${found}/${checked.length} ${url.slice(0, 110)} ${note}`);
    await sleep(800);
  }

  // framework claims vs text
  const rocmText = results.find((r) => r.url.includes("rocm.docs.amd.com"));
  const cudaText = results.find((r) => r.url.includes("nvidia.com"));
  const checks = {
    rocmOfficialCount: rows.filter((r) => r.rocm === "official").length,
    rocmCommunityCount: rows.filter((r) => r.rocm === "community").length,
    rocmUnverifiedCount: rows.filter((r) => r.rocm === "unverified").length,
    cudaOfficialCount: rows.filter((r) => r.cuda === "official").length,
    oneapiOfficialCount: rows.filter((r) => r.oneapi === "official").length,
    rocmDocReachable: !!rocmText?.ok,
    cudaDocReachable: !!cudaText?.ok,
  };
  fs.writeFileSync(path.resolve(process.cwd(), "data/spec-source-verification.json"), JSON.stringify({ checkedAt: new Date().toISOString(), checks, results }, null, 1), "utf8");
  console.log(`\nURLs checked: ${results.length}, ok: ${results.filter((r) => r.ok).length}, failed: ${results.filter((r) => !r.ok).length}`);
  console.log(JSON.stringify(checks));
}
main().catch((e) => { console.error(e); process.exit(1); });
