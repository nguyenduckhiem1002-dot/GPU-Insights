import { getAiModels, getVariantsWithPrices } from "@/server/queries";
import { VramClient } from "@/components/vram-client";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Công cụ tính VRAM — GPU này chạy được AI nào?",
  description: "Ước tính VRAM cần thiết để chạy LLM local: trọng số, KV cache, runtime overhead; hỗ trợ FP16/BF16/Q8/Q6/Q5/Q4/Q3/Q2, context length, batch size, nhiều GPU.",
};

export default async function VramPage() {
  const models = getAiModels();
  const variants = getVariantsWithPrices();
  const gpus = variants.map((v) => ({ slug: v.slug, name: v.name, vramGb: v.vramGb, brand: v.brand, imageUrl: v.imageUrl }));
  return <VramClient models={models} gpus={gpus} />;
}
