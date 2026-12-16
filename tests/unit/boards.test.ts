import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { boardFor, featuredSlugs } from "@/server/boards";

it("only advertises matching photo and model assets for the three curated variants", () => {
  const keys = new Set<string>();
  for (const slug of featuredSlugs) {
    const board = boardFor(slug)!;
    expect(board.slug).toBe(slug);
    const localPoster = "/hardware/" + board.key + "." + board.ext;
    expect(board.poster).toBe(existsSync(join("public", localPoster)) ? localPoster : board.image);
    expect(new URL(board.image).protocol).toBe("https:");
    expect(board.link).toMatch(/^https:\/\//);
    const path = "/models/" + board.key + ".glb";
    expect(board.model).toBe(existsSync(join("public", path)) ? path : null);
    keys.add(board.key);
  }
  expect(keys.size).toBe(3);
});

it("never invents a photo or model for an unknown variant, size or file path", () => {
  for (const slug of ["", "rtx-5090-24gb", "../rtx-5090-32gb", "arc-b580-12gb.glb"]) {
    expect(boardFor(slug)).toBeNull();
  }
});

it("serves locally licensed GLBs for exact detail variants without assigning them to other VRAM sizes", () => {
  for (const slug of ["rtx-3080-10gb", "rtx-3090-24gb"]) {
    const board = boardFor(slug)!;
    expect(board.model).toMatch(/^\/models\/.+\.glb$/);
    expect(board.poster).toMatch(/^\/hardware\/.+\.webp$/);
    expect(board.modelCredit?.license).toBe("CC BY 4.0");
    expect(board.detailOnly).toBe(true);
    expect(existsSync(join("public", board.poster))).toBe(true);
  }
  expect(boardFor("rtx-3080-12gb")).toBeNull();
  expect(boardFor("rtx-3090-ti-24gb")).toBeNull();
});
