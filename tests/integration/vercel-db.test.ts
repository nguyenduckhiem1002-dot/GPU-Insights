import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";

it("reads and migrates the shipped SQLite snapshot without writing in the Vercel bundle", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpu-readonly-fixture-"));
  const source = path.join(dir, "db.sqlite");
  fs.copyFileSync(path.resolve("data/gpu-insights.db"), source);
  const bytes = fs.readFileSync(source);
  fs.chmodSync(source, 0o400);
  fs.chmodSync(dir, 0o500);
  vi.stubEnv("GPU_INSIGHTS_DB", source);
  vi.stubEnv("VERCEL", "1");
  vi.resetModules();
  let privateDir: string | undefined;
  try {
    const { getDb, resetDb } = await import("../../src/server/db");
    const db = getDb();
    const used = db.name;
    privateDir = path.dirname(used);
    try {
      expect(used).not.toBe(source);
      expect(getDb()).toBe(db);
      expect((db.prepare("SELECT COUNT(*) AS n FROM listings").get() as { n: number }).n).toBeGreaterThan(0);
      expect(db.prepare("SELECT price_updated_at FROM listings LIMIT 1").get()).toHaveProperty("price_updated_at");
      expect(() => resetDb()).toThrow(/serverless/);
      expect(fs.readFileSync(source)).toEqual(bytes);
      expect(fs.readdirSync(dir)).toEqual(["db.sqlite"]);
    } finally {
      db.close();
    }
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
    fs.chmodSync(dir, 0o700);
    fs.rmSync(dir, { recursive: true, force: true });
    if (privateDir && privateDir !== dir) fs.rmSync(privateDir, { recursive: true, force: true });
  }
});
