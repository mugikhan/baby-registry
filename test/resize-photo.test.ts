import { describe, expect, it } from "vitest";
import { MAX_PHOTO_WIDTH, planCrop } from "@/lib/resize-photo";

describe("planCrop", () => {
  it("crops a wide image from the centre and shrinks it to 1200 by 900", () => {
    expect(planCrop({ width: 4000, height: 2000 })).toEqual({
      sx: 667,
      sy: 0,
      sw: 2666,
      sh: 2000,
      dw: MAX_PHOTO_WIDTH,
      dh: 900,
    });
  });

  it("crops a tall image from the centre", () => {
    expect(planCrop({ width: 3000, height: 6000 })).toMatchObject({
      sx: 0,
      sy: 1875,
      sw: 3000,
      sh: 2250,
      dw: MAX_PHOTO_WIDTH,
      dh: 900,
    });
  });

  it("keeps a small 4:3 image at its own size", () => {
    expect(planCrop({ width: 800, height: 600 })).toEqual({
      sx: 0,
      sy: 0,
      sw: 800,
      sh: 600,
      dw: 800,
      dh: 600,
    });
  });

  it("never returns a width above 1200", () => {
    for (const [width, height] of [
      [5000, 5000],
      [1201, 100],
      [100, 5000],
      [12000, 9000],
    ] as const) {
      expect(planCrop({ width, height }).dw).toBeLessThanOrEqual(MAX_PHOTO_WIDTH);
    }
  });
});
