import { describe, it, expect } from "vitest";
import { GET as getGpus } from "@/app/api/gpus/route";
import { GET as getGpuDetail } from "@/app/api/gpus/[slug]/route";
import { GET as getStatsRoute } from "@/app/api/stats/route";
import { POST as postVram, GET as getVram } from "@/app/api/vram/route";
import { POST as postAdvisor } from "@/app/api/advisor/route";
import { GET as getHistory } from "@/app/api/history/route";
import { GET as getSources } from "@/app/api/sources/route";
import { GET as getAi } from "@/app/api/ai/route";

async function json(res: Response) {
  return res.json();
}

describe("API /api/gpus", () => {
  it("trả danh sách GPU với các trường cốt lõi", async () => {
    const res = await getGpus();
    expect(res.status).toBe(200);
    const j = await json(res);
    expect(j.count).toBe(j.data.length);
    expect(j.count).toBeGreaterThan(100);
    const sample = j.data[0];
    for (const k of ["slug", "name", "brand", "vramGb", "aiScore", "priceNew", "sampleCount"]) expect(sample).toHaveProperty(k);
  });
  it("có nhiều GPU có giá thị trường", async () => {
    const j = await json(await getGpus());
    const priced = j.data.filter((g: { priceNew: number | null }) => g.priceNew != null);
    expect(priced.length).toBeGreaterThan(20);
  });
});

describe("API /api/gpus/[slug]", () => {
  it("trả chi tiết GPU có listings, history, forecast, ai", async () => {
    const res = await getGpuDetail(new Request("http://localhost/api/gpus/rtx-5060-8gb"), { params: Promise.resolve({ slug: "rtx-5060-8gb" }) });
    expect(res.status).toBe(200);
    const j = await json(res);
    expect(j.variant.name).toContain("RTX 5060");
    expect(Array.isArray(j.listings)).toBe(true);
    expect(Array.isArray(j.history)).toBe(true);
    expect(j.forecast.cells).toBeDefined();
    expect(j.ai.score).toBeGreaterThan(0);
  });
  it("404 cho slug không tồn tại", async () => {
    const res = await getGpuDetail(new Request("http://localhost/api/gpus/khong-ton-tai"), { params: Promise.resolve({ slug: "khong-ton-tai" }) });
    expect(res.status).toBe(404);
  });
  it("listings có url và giá là số", async () => {
    const j = await json(await getGpuDetail(new Request("http://localhost/api/gpus/rtx-5060-8gb"), { params: Promise.resolve({ slug: "rtx-5060-8gb" }) }));
    for (const l of j.listings.slice(0, 5)) {
      expect(l.url).toMatch(/^https?:\/\//);
      expect(typeof l.priceSale).toBe("number");
      expect(l.retailerName.length).toBeGreaterThan(0);
    }
  });
});

describe("API /api/stats & /api/sources", () => {
  it("stats có số liệu bao phủ hợp lệ", async () => {
    const j = await json(await getStatsRoute());
    expect(j.stats.chips).toBeGreaterThan(100);
    expect(j.stats.retailersActive).toBeGreaterThanOrEqual(6);
    expect(j.stats.listings).toBeGreaterThan(100);
    expect(j.retailers.length).toBeGreaterThanOrEqual(6);
  });
  it("sources có nguồn thông số và nhà bán lẻ", async () => {
    const j = await json(await getSources());
    expect(j.sources.specs.length).toBeGreaterThanOrEqual(3);
    expect(j.sources.retailers.length).toBeGreaterThanOrEqual(6);
    for (const s of j.sources.specs) expect(s.url).toMatch(/^https?:\/\//);
  });
});

describe("API /api/vram", () => {
  it("GET trả models & quants & công thức", async () => {
    const j = await json(await getVram(new Request("http://localhost/api/vram?slug=rtx-5060-8gb")));
    expect(j.models.length).toBeGreaterThanOrEqual(10);
    expect(j.quants).toEqual(expect.arrayContaining(["FP16", "Q8", "Q4", "Q2"]));
    expect(j.vramGb).toBe(8);
    expect(j.formula.total).toBeDefined();
  });
  it("POST tính đúng trọng số & fit", async () => {
    const res = await postVram(new Request("http://localhost/api/vram", { method: "POST", body: JSON.stringify({ modelSlug: "qwen2.5-7b", quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 1, vramPerGpuGb: 8 }) }));
    expect(res.status).toBe(200);
    const j = await json(res);
    expect(j.breakdown.weightsGb).toBeGreaterThan(3.5);
    expect(j.breakdown.weightsGb).toBeLessThan(4.5);
    expect(j.breakdown.kvCacheGb).toBeGreaterThan(0.3);
    expect(j.fit.verdict).toBeDefined();
    expect(j.totalAvailableGb).toBe(8);
  });
  it("POST model không tồn tại → 404", async () => {
    const res = await postVram(new Request("http://localhost/api/vram", { method: "POST", body: JSON.stringify({ modelSlug: "nope", quant: "Q4", contextLength: 1024, batchSize: 1, gpuCount: 1, vramPerGpuGb: 8 }) }));
    expect(res.status).toBe(404);
  });
  it("POST quant không hợp lệ → 400", async () => {
    const res = await postVram(new Request("http://localhost/api/vram", { method: "POST", body: JSON.stringify({ modelSlug: "qwen2.5-7b", quant: "Q99", contextLength: 1024, batchSize: 1, gpuCount: 1, vramPerGpuGb: 8 }) }));
    expect(res.status).toBe(400);
  });
  it("nhiều GPU → VRAM khả dụng tăng theo số GPU", async () => {
    const one = await json(await postVram(new Request("http://localhost/api/vram", { method: "POST", body: JSON.stringify({ modelSlug: "qwen2.5-14b", quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 1, vramPerGpuGb: 8 }) })));
    const two = await json(await postVram(new Request("http://localhost/api/vram", { method: "POST", body: JSON.stringify({ modelSlug: "qwen2.5-14b", quant: "Q4", contextLength: 8192, batchSize: 1, gpuCount: 2, vramPerGpuGb: 8 }) })));
    expect(two.totalAvailableGb).toBe(16);
    expect(two.fit.headroomGb).toBeGreaterThan(one.fit.headroomGb);
  });
});

describe("API /api/advisor", () => {
  it("trả 5 đề xuất khi có ngân sách", async () => {
    const res = await postAdvisor(new Request("http://localhost/api/advisor", { method: "POST", body: JSON.stringify({ budget: 20_000_000, usage: ["llm_local", "gaming_1440p"], years: 3 }) }));
    expect(res.status).toBe(200);
    const j = await json(res);
    expect(j.picks.length).toBeGreaterThanOrEqual(1);
    for (const p of j.picks) {
      expect(p.candidate.price).toBeLessThanOrEqual(20_000_000 * 1.05);
      expect(p.reasons.length).toBeGreaterThan(0);
    }
  });
  it("ngân sách không hợp lệ → 400", async () => {
    const res = await postAdvisor(new Request("http://localhost/api/advisor", { method: "POST", body: JSON.stringify({ budget: 100, usage: [] }) }));
    expect(res.status).toBe(400);
  });
});

describe("API /api/history & /api/ai", () => {
  it("history trả danh sách variant có giá và lịch sử thực tế", async () => {
    const j = await json(await getHistory(new Request("http://localhost/api/history?slug=rtx-5060-8gb&days=30")));
    expect(j.slug).toBe("rtx-5060-8gb");
    expect(Array.isArray(j.history)).toBe(true);
    expect(j.allVariants.length).toBeGreaterThan(20);
  });
  it("ai trả điểm & tác vụ", async () => {
    const j = await json(await getAi());
    expect(j.data.length).toBeGreaterThan(50);
    expect(j.taskKeys.length).toBeGreaterThan(8);
    expect(j.data[0].ai.tasks).toBeDefined();
  });
});
