import { describe, it, expect } from "vitest";
import { parseGpuName, normalizeKey, slugify } from "@/lib/normalize";

describe("parseGpuName — chuẩn hoá tên GPU", () => {
  it("nhận diện RTX 4060 Ti 8GB từ tên nhà bán", () => {
    const p = parseGpuName("VGA ASUS DUAL GeForce RTX 4060 Ti 8GB OC");
    expect(p.brand).toBe("nvidia");
    expect(p.chipset).toBe("GeForce RTX 4060 Ti");
    expect(p.vramGb).toBe(8);
    expect(p.isAccessory).toBe(false);
  });

  it("phân biệt RTX 4060 Ti 8GB và 16GB", () => {
    const a = parseGpuName("Card màn hình Zotac GeForce RTX 4060 Ti 8GB Twin Edge");
    const b = parseGpuName("Card màn hình Zotac GeForce RTX 4060 Ti 16GB Twin Edge");
    expect(a.chipset).toBe(b.chipset);
    expect(a.vramGb).toBe(8);
    expect(b.vramGb).toBe(16);
  });

  it("nhận diện Radeon RX 9070 XT", () => {
    const p = parseGpuName("Card màn hình AMD Radeon RX 9070 XT 16GB GDDR6");
    expect(p.brand).toBe("amd");
    expect(p.chipset).toBe("Radeon RX 9070 XT");
    expect(p.vramGb).toBe(16);
  });

  it("nhận diện Intel Arc B580", () => {
    const p = parseGpuName("Card màn hình SPARKLE Intel Arc B580 TWINSTAR OC 12GB GDDR6");
    expect(p.brand).toBe("intel");
    expect(p.chipset).toBe("Arc B580");
    expect(p.vramGb).toBe(12);
  });

  it("nhận diện '5070TI' không có khoảng trắng", () => {
    const p = parseGpuName("Card màn hình Asus PRIME RTX 5070TI 16G GDDR7 OC");
    expect(p.chipset).toBe("GeForce RTX 5070 Ti");
    expect(p.vramGb).toBe(16);
    expect(p.isAccessory).toBe(false);
  });

  it("phát hiện laptop là không phải GPU desktop", () => {
    const p = parseGpuName("Laptop MSI Katana 15 RTX 5060 8GB");
    expect(p.isLaptop).toBe(true);
    expect(p.isAccessory).toBe(true);
  });

  it("phát hiện máy nguyên bộ / build pc", () => {
    const p = parseGpuName("PC Gaming RTX 5060 Ti 16GB Core i5");
    expect(p.isBundle).toBe(true);
    expect(p.isAccessory).toBe(true);
  });

  it("phát hiện phụ kiện (bracket, cáp)", () => {
    expect(parseGpuName("Bộ dựng VGA Lian Li Multi-Directional Vertical GPU Bracket kèm PCIe 5.0 Riser").isAccessory).toBe(true);
    expect(parseGpuName("Cáp chuyển HDMI to VGA").isAccessory).toBe(true);
  });

  it("nhận diện workstation RTX A2000 12GB", () => {
    const p = parseGpuName("Card màn hình NVIDIA RTX A2000 12GB BULK");
    expect(p.chipset).toBe("RTX A2000");
    expect(p.vramGb).toBe(12);
    expect(p.isAccessory).toBe(false);
  });

  it("nhận diện RTX 4000 SFF Ada Generation (không nhầm GeForce RTX 4000)", () => {
    const p = parseGpuName("Card màn hình NVIDIA RTX 4000 SFF Ada Generation (20GB GDDR6) (Leadtek)");
    expect(p.chipset).toBe("RTX 4000 SFF Ada Generation");
    expect(p.vramGb).toBe(20);
  });

  it("nhận diện RTX PRO 6000 Blackwell Max-Q workstation (không coi là laptop)", () => {
    const p = parseGpuName("VGA Leadtek NVIDIA RTX PRO 6000 Blackwell Max-Q WORKSTATION 96GB GDDR7");
    expect(p.chipset).toBe("RTX PRO 6000");
    expect(p.vramGb).toBe(96);
    expect(p.isLaptop).toBe(false);
  });

  it("nhận diện Radeon AI PRO R9700", () => {
    const p = parseGpuName("Card màn hình Gigabyte Radeon AI PRO R9700 AI TOP 32G");
    expect(p.chipset).toBe("Radeon AI PRO R9700");
    expect(p.vramGb).toBe(32);
  });

  it("phát hiện hàng cũ", () => {
    const p = parseGpuName("Card màn hình Zotac RTX 3080 10GB hàng cũ");
    expect(p.conditionHint).toBe("used");
  });
});

describe("normalizeKey / slugify", () => {
  it("bỏ dấu tiếng Việt", () => {
    expect(normalizeKey("Card màn hình Đồ họa")).toBe("card man hinh do hoa");
  });
  it("slugify", () => {
    expect(slugify("GeForce RTX 4060 Ti")).toBe("geforce-rtx-4060-ti");
  });
});
