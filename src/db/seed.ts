/**
 * Seed DB từ catalog.json (thông số chipset + variant) và danh sách AI model tham chiếu.
 * Không tạo dữ liệu giá — giá đến từ collector.
 */
import fs from "node:fs";
import path from "node:path";
import { resetDb } from "../server/db";

interface CatalogChip {
  slug: string; name: string; brand: string; family: string; series: string; segment: string;
  architecture: string | null; launchDate: string | null; processNm: string | null;
  cudaCores: number | null; streamProcessors: number | null; xeCores: number | null;
  tensorCores: number | null; rtCores: number | null; baseClockMhz: number | null; boostClockMhz: number | null;
  fp32Tflops: number | null; fp16Tflops: number | null; bf16Tflops: number | null;
  fp8Tflops: number | null; int8Tops: number | null;
  tdpW: number | null; psuRecommendedW: number | null; pcie: string | null;
  supportsCuda: boolean; supportsRocm: boolean; supportsOneapi: boolean;
  cudaSupport?: string; rocmSupport?: string; oneapiSupport?: string; frameworkSourceUrl?: string | null;
  specSourceUrl: string; specSourceName: string; notes: string | null;
}
interface CatalogVariant {
  chipSlug: string; slug: string; name: string; vramGb: number; memoryType: string | null;
  memoryBusBits: number | null; memoryBandwidthGbs: number | null; memoryClockMhz: number | null;
  formFactor: string; variantNote: string | null;
}

const catalog = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "data/catalog.json"), "utf8")) as {
  chips: CatalogChip[];
  variants: CatalogVariant[];
};

// AI models tham chiếu — cấu hình kiến trúc công khai (model card trên Hugging Face).
// Chỉ dùng thông số cấu hình công bố; không phải giá, không phải benchmark.
const AI_MODELS: {
  slug: string; name: string; family: string; totalParamsB: number; activeParamsB: number | null;
  layers: number; hiddenSize: number; numKvHeads: number; numAttentionHeads: number; headDim: number;
  nativeContext: number; sourceUrl: string;
}[] = [
  { slug: "llama-3.1-8b", name: "Llama 3.1 8B", family: "Llama", totalParamsB: 8, activeParamsB: 8, layers: 32, hiddenSize: 4096, numKvHeads: 8, numAttentionHeads: 32, headDim: 128, nativeContext: 131072, sourceUrl: "https://huggingface.co/meta-llama/Llama-3.1-8B" },
  { slug: "llama-3.3-70b", name: "Llama 3.3 70B", family: "Llama", totalParamsB: 70, activeParamsB: 70, layers: 80, hiddenSize: 8192, numKvHeads: 8, numAttentionHeads: 64, headDim: 128, nativeContext: 131072, sourceUrl: "https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct" },
  { slug: "qwen2.5-7b", name: "Qwen2.5 7B", family: "Qwen", totalParamsB: 7.6, activeParamsB: 7.6, layers: 28, hiddenSize: 3584, numKvHeads: 4, numAttentionHeads: 28, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/Qwen/Qwen2.5-7B-Instruct" },
  { slug: "qwen2.5-14b", name: "Qwen2.5 14B", family: "Qwen", totalParamsB: 14.7, activeParamsB: 14.7, layers: 48, hiddenSize: 5120, numKvHeads: 8, numAttentionHeads: 40, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/Qwen/Qwen2.5-14B-Instruct" },
  { slug: "qwen3-8b", name: "Qwen3 8B", family: "Qwen", totalParamsB: 8.2, activeParamsB: 8.2, layers: 36, hiddenSize: 4096, numKvHeads: 8, numAttentionHeads: 32, headDim: 128, nativeContext: 40960, sourceUrl: "https://huggingface.co/Qwen/Qwen3-8B" },
  { slug: "qwen3-30b-a3b", name: "Qwen3 30B-A3B (MoE)", family: "Qwen", totalParamsB: 30.5, activeParamsB: 3.3, layers: 48, hiddenSize: 2048, numKvHeads: 4, numAttentionHeads: 32, headDim: 128, nativeContext: 40960, sourceUrl: "https://huggingface.co/Qwen/Qwen3-30B-A3B" },
  { slug: "qwen3-32b", name: "Qwen3 32B", family: "Qwen", totalParamsB: 32.8, activeParamsB: 32.8, layers: 64, hiddenSize: 5120, numKvHeads: 8, numAttentionHeads: 64, headDim: 128, nativeContext: 40960, sourceUrl: "https://huggingface.co/Qwen/Qwen3-32B" },
  { slug: "deepseek-r1-distill-7b", name: "DeepSeek-R1-Distill-Qwen 7B", family: "DeepSeek", totalParamsB: 7.6, activeParamsB: 7.6, layers: 28, hiddenSize: 3584, numKvHeads: 4, numAttentionHeads: 28, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/deepseek-ai/DeepSeek-R1-Distill-Qwen-7B" },
  { slug: "deepseek-r1-distill-14b", name: "DeepSeek-R1-Distill-Qwen 14B", family: "DeepSeek", totalParamsB: 14.7, activeParamsB: 14.7, layers: 48, hiddenSize: 5120, numKvHeads: 8, numAttentionHeads: 40, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/deepseek-ai/DeepSeek-R1-Distill-Qwen-14B" },
  { slug: "deepseek-r1-671b", name: "DeepSeek-R1 671B (MoE)", family: "DeepSeek", totalParamsB: 671, activeParamsB: 37, layers: 61, hiddenSize: 7168, numKvHeads: 128, numAttentionHeads: 128, headDim: 192, nativeContext: 131072, sourceUrl: "https://huggingface.co/deepseek-ai/DeepSeek-R1" },
  { slug: "gemma-3-12b", name: "Gemma 3 12B", family: "Gemma", totalParamsB: 12.2, activeParamsB: 12.2, layers: 48, hiddenSize: 3840, numKvHeads: 8, numAttentionHeads: 16, headDim: 128, nativeContext: 131072, sourceUrl: "https://huggingface.co/google/gemma-3-12b-it" },
  { slug: "gemma-3-27b", name: "Gemma 3 27B", family: "Gemma", totalParamsB: 27.2, activeParamsB: 27.2, layers: 62, hiddenSize: 5376, numKvHeads: 16, numAttentionHeads: 32, headDim: 128, nativeContext: 131072, sourceUrl: "https://huggingface.co/google/gemma-3-27b-it" },
  { slug: "mistral-7b", name: "Mistral 7B", family: "Mistral", totalParamsB: 7.2, activeParamsB: 7.2, layers: 32, hiddenSize: 4096, numKvHeads: 8, numAttentionHeads: 32, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.3" },
  { slug: "mixtral-8x7b", name: "Mixtral 8x7B (MoE)", family: "Mistral", totalParamsB: 46.7, activeParamsB: 12.9, layers: 32, hiddenSize: 4096, numKvHeads: 8, numAttentionHeads: 32, headDim: 128, nativeContext: 32768, sourceUrl: "https://huggingface.co/mistralai/Mixtral-8x7B-Instruct-v0.1" },
  { slug: "phi-4-14b", name: "Phi-4 14B", family: "Phi", totalParamsB: 14.7, activeParamsB: 14.7, layers: 40, hiddenSize: 5120, numKvHeads: 10, numAttentionHeads: 40, headDim: 128, nativeContext: 16384, sourceUrl: "https://huggingface.co/microsoft/phi-4" },
  { slug: "llama-3.1-405b", name: "Llama 3.1 405B", family: "Llama", totalParamsB: 405, activeParamsB: 405, layers: 126, hiddenSize: 16384, numKvHeads: 8, numAttentionHeads: 128, headDim: 128, nativeContext: 131072, sourceUrl: "https://huggingface.co/meta-llama/Llama-3.1-405B" },
];

const db = resetDb();

// Tạo index cho cột slug nếu cần
const insertChip = db.prepare(`INSERT INTO gpu_chips
  (slug,name,brand,family,series,segment,architecture,launch_date,process_nm,cuda_cores,stream_processors,xe_cores,tensor_cores,rt_cores,base_clock_mhz,boost_clock_mhz,fp32_tflops,fp16_tflops,bf16_tflops,fp8_tflops,int8_tops,tdp_w,psu_recommended_w,pcie,supports_cuda,supports_rocm,supports_oneapi,cuda_support,rocm_support,oneapi_support,framework_source_url,spec_source_url,spec_source_name,spec_verified_at,notes)
  VALUES (@slug,@name,@brand,@family,@series,@segment,@architecture,@launchDate,@processNm,@cudaCores,@streamProcessors,@xeCores,@tensorCores,@rtCores,@baseClockMhz,@boostClockMhz,@fp32Tflops,@fp16Tflops,@bf16Tflops,@fp8Tflops,@int8Tops,@tdpW,@psuRecommendedW,@pcie,@supportsCuda,@supportsRocm,@supportsOneapi,@cudaSupport,@rocmSupport,@oneapiSupport,@frameworkSourceUrl,@specSourceUrl,@specSourceName,@specVerifiedAt,@notes)`);

const insertVariant = db.prepare(`INSERT INTO gpu_variants
  (chip_id,slug,name,vram_gb,memory_type,memory_bus_bits,memory_bandwidth_gbs,memory_clock_mhz,form_factor,variant_note)
  VALUES (@chipId,@slug,@name,@vramGb,@memoryType,@memoryBusBits,@memoryBandwidthGbs,@memoryClockMhz,@formFactor,@variantNote)`);

const nowIso = new Date().toISOString();
const chipIdBySlug = new Map<string, number>();

const insertChips = db.transaction(() => {
  for (const c of catalog.chips) {
    const res = insertChip.run({
      slug: c.slug, name: c.name, brand: c.brand, family: c.family, series: c.series, segment: c.segment,
      architecture: c.architecture ?? null, launchDate: c.launchDate ?? null, processNm: c.processNm ?? null,
      cudaCores: c.cudaCores ?? null, streamProcessors: c.streamProcessors ?? null, xeCores: c.xeCores ?? null,
      tensorCores: c.tensorCores ?? null, rtCores: c.rtCores ?? null,
      baseClockMhz: c.baseClockMhz ?? null, boostClockMhz: c.boostClockMhz ?? null,
      fp32Tflops: c.fp32Tflops ?? null, fp16Tflops: c.fp16Tflops ?? null, bf16Tflops: c.bf16Tflops ?? null,
      fp8Tflops: c.fp8Tflops ?? null, int8Tops: c.int8Tops ?? null,
      tdpW: c.tdpW ?? null, psuRecommendedW: c.psuRecommendedW ?? null, pcie: c.pcie ?? null,
      supportsCuda: c.supportsCuda ? 1 : 0, supportsRocm: c.supportsRocm ? 1 : 0, supportsOneapi: c.supportsOneapi ? 1 : 0,
      cudaSupport: c.cudaSupport ?? null, rocmSupport: c.rocmSupport ?? null, oneapiSupport: c.oneapiSupport ?? null, frameworkSourceUrl: c.frameworkSourceUrl ?? null,
      specSourceUrl: c.specSourceUrl, specSourceName: c.specSourceName, specVerifiedAt: nowIso, notes: c.notes ?? null,
    });
    chipIdBySlug.set(c.slug, Number(res.lastInsertRowid));
  }
  for (const v of catalog.variants) {
    const chipId = chipIdBySlug.get(v.chipSlug);
    if (!chipId) continue;
    insertVariant.run({
      chipId, slug: v.slug, name: v.name, vramGb: v.vramGb, memoryType: v.memoryType ?? null,
      memoryBusBits: v.memoryBusBits ?? null, memoryBandwidthGbs: v.memoryBandwidthGbs ?? null,
      memoryClockMhz: v.memoryClockMhz ?? null, formFactor: v.formFactor, variantNote: v.variantNote ?? null,
    });
  }
});
insertChips();

const insertModel = db.prepare(`INSERT INTO ai_models
  (slug,name,family,total_params_b,active_params_b,layers,hidden_size,num_kv_heads,num_attention_heads,head_dim,native_context,source_url)
  VALUES (@slug,@name,@family,@totalParamsB,@activeParamsB,@layers,@hiddenSize,@numKvHeads,@numAttentionHeads,@headDim,@nativeContext,@sourceUrl)`);
db.transaction(() => {
  for (const m of AI_MODELS) insertModel.run(m);
})();

// Ghi nhận retailer catalogue tĩnh (chỉ tên + website, giá do collector)
const RETAILERS = [
  { slug: "gearvn", name: "GearVN", website: "https://gearvn.com", collector: "gearvn", notes: "Listing + JSON-LD sản phẩm (Cloudflare; collector dùng Playwright/curl)" },
  { slug: "hacom", name: "HACOM", website: "https://hacom.vn", collector: "hacom", notes: "JSON-LD Product đầy đủ (chipset, VRAM, giá, tồn kho); collector dùng Playwright" },
  { slug: "memoryzone", name: "MemoryZone", website: "https://memoryzone.com.vn", collector: "memoryzone", notes: "Listing HTML + giá; collector dùng Playwright" },
  { slug: "tncstore", name: "TNC Store", website: "https://tncstore.vn", collector: "tncstore", notes: "productData JSON + HTML; collector dùng Playwright" },
  { slug: "kccshop", name: "KCCShop", website: "https://kccshop.vn", collector: "kccshop", notes: "Listing + JSON-LD; collector dùng Playwright" },
  { slug: "tinhocngoisao", name: "Tin Học Ngôi Sao", website: "https://www.tinhocngoisao.com", collector: "tinhocngoisao", notes: "Listing HTML (pdPrice, VRAM, CUDA); collector dùng Playwright" },
  { slug: "phongvu", name: "Phong Vũ", website: "https://phongvu.vn", collector: "phongvu", notes: "Danh mục /c/vga-card-man-hinh; render bằng JS, collector cuộn trang + Playwright" },
  { slug: "hoanghapc", name: "Hoàng Hà PC", website: "https://hoanghapc.vn", collector: "hoanghapc", notes: "Listing .p-item + .p-price; collector dùng Playwright" },
  { slug: "nguyencongpc", name: "Nguyễn Công PC", website: "https://nguyencongpc.vn", collector: "nguyencongpc", notes: "Listing .product-item; giá bán lẻ tách khỏi giá ưu đãi build PC" },
];
const insertRetailer = db.prepare(`INSERT OR IGNORE INTO retailers (slug,name,website,collector,notes) VALUES (@slug,@name,@website,@collector,@notes)`);
db.transaction(() => {
  for (const r of RETAILERS) insertRetailer.run(r);
})();

console.log(`Seeded: ${catalog.chips.length} chips, ${catalog.variants.length} variants, ${AI_MODELS.length} AI models, ${RETAILERS.length} retailers`);
db.close();
