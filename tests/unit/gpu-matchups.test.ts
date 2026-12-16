import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gpuMatchups } from "../../src/lib/gpu-matchup-guides";

const allCatalog = JSON.parse(readFileSync("data/catalog.json", "utf8")) as unknown;
const catalog = JSON.stringify(allCatalog);
describe("curated GPU matchup articles", () => {
  it("uses unique URL slugs and avoids mirrored duplicate pairs", () => {
    expect(gpuMatchups.length).toBe(10);
    expect(new Set(gpuMatchups.map(g => g.slug)).size).toBe(gpuMatchups.length);
    expect(new Set(gpuMatchups.map(g => [...g.gpuSlugs].sort().join("|"))).size).toBe(gpuMatchups.length);
  });
  it("uses catalog GPU IDs, distinct editorial copy and official source links", () => {
    expect(new Set(gpuMatchups.map(g => g.title)).size).toBe(gpuMatchups.length);
    expect(new Set(gpuMatchups.map(g => g.description)).size).toBe(gpuMatchups.length);
    for (const g of gpuMatchups) {
      expect(g.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)+$/);
      expect(g.gpuSlugs.length).toBe(2);
      expect(g.gpuSlugs[0]).not.toBe(g.gpuSlugs[1]);
      for (const slug of g.gpuSlugs) expect(catalog).toContain(JSON.stringify(slug));
      expect(g.verdict.length).toBeGreaterThan(35);
      expect(g.chooseFirst).not.toBe(g.chooseSecond);
      expect(g.checks.length).toBeGreaterThanOrEqual(2);
      expect(g.sources.length).toBeGreaterThan(0);
      for (const { url } of g.sources) {
        const u = new URL(url);
        expect(u.protocol).toBe("https:");
        expect(u.hostname).toMatch(/(?:^|\.)(?:nvidia|amd|intel|asus|msi|gigabyte)\.com$/);
      }
    }
  });
});
