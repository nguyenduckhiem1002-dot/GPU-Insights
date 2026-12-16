/**
 * Áp dụng catalog.json vào DB hiện có (cập nhật thông số chipset theo slug, KHÔNG xoá listings/price_history).
 * Chạy: npx tsx scripts/apply-catalog-specs.ts
 */
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../src/server/db";

const catalog = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/catalog.json"), "utf8")) as {
  chips: {
    slug: string; name: string; brand: string; family: string; series: string; segment: string;
    architecture: string | null; launchDate: string | null; processNm: string | null;
    cudaCores: number | null; streamProcessors: number | null; xeCores: number | null;
    tensorCores: number | null; rtCores: number | null; baseClockMhz: number | null; boostClockMhz: number | null;
    fp32Tflops: number | null; fp16Tflops: number | null; bf16Tflops: number | null; fp8Tflops: number | null; int8Tops: number | null;
    tdpW: number | null; psuRecommendedW: number | null; pcie: string | null;
    supportsCuda: boolean; supportsRocm: boolean; supportsOneapi: boolean;
    cudaSupport?: string; rocmSupport?: string; oneapiSupport?: string; frameworkSourceUrl?: string | null;
    specSourceUrl: string; specSourceName: string; notes: string | null;
  }[];
};

const db = getDb();
const upd = db.prepare(`UPDATE gpu_chips SET
  architecture=@architecture, launch_date=@launchDate, process_nm=@processNm, cuda_cores=@cudaCores, stream_processors=@streamProcessors,
  xe_cores=@xeCores, tensor_cores=@tensorCores, rt_cores=@rtCores, base_clock_mhz=@baseClockMhz, boost_clock_mhz=@boostClockMhz,
  fp32_tflops=@fp32Tflops, fp16_tflops=@fp16Tflops, bf16_tflops=@bf16Tflops, fp8_tflops=@fp8Tflops, int8_tops=@int8Tops,
  tdp_w=@tdpW, psu_recommended_w=@psuRecommendedW, pcie=@pcie,
  supports_cuda=@supportsCuda, supports_rocm=@supportsRocm, supports_oneapi=@supportsOneapi,
  cuda_support=@cudaSupport, rocm_support=@rocmSupport, oneapi_support=@oneapiSupport, framework_source_url=@frameworkSourceUrl,
  spec_source_url=@specSourceUrl, spec_source_name=@specSourceName, spec_verified_at=@specVerifiedAt, notes=@notes
  WHERE slug=@slug`);
const insertNew = db.prepare(`INSERT INTO gpu_chips (slug,name,brand,family,series,segment,architecture,launch_date,process_nm,cuda_cores,stream_processors,xe_cores,tensor_cores,rt_cores,base_clock_mhz,boost_clock_mhz,fp32_tflops,fp16_tflops,bf16_tflops,fp8_tflops,int8_tops,tdp_w,psu_recommended_w,pcie,supports_cuda,supports_rocm,supports_oneapi,cuda_support,rocm_support,oneapi_support,framework_source_url,spec_source_url,spec_source_name,spec_verified_at,notes)
  VALUES (@slug,@name,@brand,@family,@series,@segment,@architecture,@launchDate,@processNm,@cudaCores,@streamProcessors,@xeCores,@tensorCores,@rtCores,@baseClockMhz,@boostClockMhz,@fp32Tflops,@fp16Tflops,@bf16Tflops,@fp8Tflops,@int8Tops,@tdpW,@psuRecommendedW,@pcie,@supportsCuda,@supportsRocm,@supportsOneapi,@cudaSupport,@rocmSupport,@oneapiSupport,@frameworkSourceUrl,@specSourceUrl,@specSourceName,@specVerifiedAt,@notes)`);

const nowIso = new Date().toISOString();
let updated = 0, inserted = 0;
const tx = db.transaction(() => {
  for (const c of catalog.chips) {
    const params = {
      slug: c.slug, name: c.name, brand: c.brand, family: c.family, series: c.series, segment: c.segment,
      architecture: c.architecture ?? null, launchDate: c.launchDate ?? null, processNm: c.processNm ?? null,
      cudaCores: c.cudaCores ?? null, streamProcessors: c.streamProcessors ?? null, xeCores: c.xeCores ?? null,
      tensorCores: c.tensorCores ?? null, rtCores: c.rtCores ?? null, baseClockMhz: c.baseClockMhz ?? null, boostClockMhz: c.boostClockMhz ?? null,
      fp32Tflops: c.fp32Tflops ?? null, fp16Tflops: c.fp16Tflops ?? null, bf16Tflops: c.bf16Tflops ?? null, fp8Tflops: c.fp8Tflops ?? null, int8Tops: c.int8Tops ?? null,
      tdpW: c.tdpW ?? null, psuRecommendedW: c.psuRecommendedW ?? null, pcie: c.pcie ?? null,
      supportsCuda: c.supportsCuda ? 1 : 0, supportsRocm: c.supportsRocm ? 1 : 0, supportsOneapi: c.supportsOneapi ? 1 : 0,
      cudaSupport: c.cudaSupport ?? null, rocmSupport: c.rocmSupport ?? null, oneapiSupport: c.oneapiSupport ?? null, frameworkSourceUrl: c.frameworkSourceUrl ?? null,
      specSourceUrl: c.specSourceUrl, specSourceName: c.specSourceName, specVerifiedAt: nowIso, notes: c.notes ?? null,
    };
    const exists = db.prepare("SELECT id FROM gpu_chips WHERE slug=?").get(c.slug);
    if (exists) { upd.run(params); updated++; }
    else { insertNew.run(params); inserted++; }
  }
});
tx();
const one = (s: string) => (db.prepare(s).get() as { c: number }).c;
console.log(JSON.stringify({ updated, inserted, rocmOfficial: one("SELECT COUNT(*) c FROM gpu_chips WHERE rocm_support='official'"), rocmCommunity: one("SELECT COUNT(*) c FROM gpu_chips WHERE rocm_support='community'"), rocmUnverified: one("SELECT COUNT(*) c FROM gpu_chips WHERE rocm_support='unverified'"), bf16: one("SELECT COUNT(*) c FROM gpu_chips WHERE bf16_tflops IS NOT NULL") }, null, 1));
db.close();
