// The iOS home-screen icon is a 180 px PNG of public/icon.svg on the mark's background (#262), drawn once and kept in public/.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("apple-icon", () => {
  it("is a 180 by 180 PNG", () => {
    const png = readFileSync("public/apple-icon.png");
    expect([...png.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    // The IHDR chunk follows the signature: width and height as big-endian 32-bit numbers at bytes 16 and 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
  });
});
