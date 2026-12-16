import { describe, expect, it } from "vitest";
import { boardIdentity, groupBoards } from "@/lib/board-offers";
import { parseGpuName } from "@/lib/normalize";
import type { ListingDetail } from "@/server/queries";

const slug = "rtx-5060-8gb";
function listing(id: number, rawTitle: string, priceSale: number, overrides: Partial<ListingDetail> = {}): ListingDetail {
  return {
    id, retailerName: "Shop " + id, retailerSlug: String(id), retailerWebsite: "", rawTitle, url: "", imageUrl: null,
    priceSale, priceList: null, condition: "new", stockStatus: "in_stock", warrantyMonths: null, lastSeenAt: "",
    verifiedAt: null, priceNote: null, priceKind: "retail", priceUpdatedAt: null, isCurrentOffer: true, ...overrides,
  };
}

describe("Board and retailer comparison", () => {
  it("groups matching boards but computes minima only for eligible new offers", () => {
    const groups = groupBoards(slug, [
      listing(1, "Gigabyte RTX 5060 WINDFORCE OC 8G (GV-N5060WF2OC-8GD)", 14_500_000),
      listing(2, "NVIDIA GeForce RTX 5060 Gigabyte WINDFORCE OC | 8GB GDDR7, 450W", 13_500_000),
      listing(3, "VGA GIGABYTE RTX 5060 WINDFORCE OC-8GD", 11_000_000, { priceKind: "bundle", isCurrentOffer: false }),
      listing(4, "GIGABYTE RTX 5060 WINDFORCE OC 8GB", 8_000_000, { condition: "used" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].offers.map((o) => o.id)).toEqual([2, 1, 3]);
    expect(groups[0].best?.priceSale).toBe(13_500_000);
    expect(groups[0].ref?.code).toBe("GV-N5060WF2OC-8GD");
  });

  it("never borrows specs for a different revision, chip or unrecognized part number", () => {
    const ventus = "MSI GeForce RTX 5060 VENTUS 2X OC 8GB";
    const groups = groupBoards(slug, ["", " V1", " WHITE", " V2"].map((suffix, i) => listing(i, ventus + suffix, 14_000_000)));
    expect(groups.map((g) => g.ref?.code)).toEqual(["G5060-8V2C", "G5060-8V2CV1", undefined, undefined]);
    expect(boardIdentity("rtx-5050-8gb", ventus).ref).toBeNull();
    expect(boardIdentity(slug, "Gigabyte RTX 5060 WINDFORCE OC 8G (GV-N5060WF2OCV2-8GD)").ref).toBeNull();
    expect(parseGpuName("Gigabyte RTX 5060 Ti GAMING OC 16GD (GV-N506TGAMINGOC-16GD)").vramGb).toBe(16);
  });

  it("does not merge conflicting codes or incomplete names", () => {
    const groups = groupBoards(slug, [
      listing(1, "Gigabyte RTX 5060 WINDFORCE OC 8G (GV-N5060WF2OC-8GD)", 14_500_000),
      listing(2, "Gigabyte RTX 5060 WINDFORCE OC 8G (GV-N5060WF2OCV2-8GD)", 13_500_000),
      listing(3, "MSI RTX 5060 8GB", 15_000_000),
      listing(4, "MSI RTX 5060 8GB", 12_000_000),
    ]);
    expect(groups).toHaveLength(4);
  });
});
