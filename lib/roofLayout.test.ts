import { describe, it, expect } from "vitest";
import { geodesicArea } from "./roofLayout";

describe("geodesicArea", () => {
  it("approximates a small equatorial square via the flat-Earth cross-check", () => {
    const R = 6378137.0;
    const d2r = Math.PI / 180;
    const lat0 = 0;
    const dLatDeg = 0.001;
    const dLngDeg = 0.001;
    const points = [
      { lat: lat0, lng: 0 },
      { lat: lat0, lng: dLngDeg },
      { lat: lat0 + dLatDeg, lng: dLngDeg },
      { lat: lat0 + dLatDeg, lng: 0 },
    ];
    const area = geodesicArea(points);
    const flatWidth = dLngDeg * d2r * R * Math.cos(lat0 * d2r);
    const flatHeight = dLatDeg * d2r * R;
    const expected = flatWidth * flatHeight;
    expect(area).toBeCloseTo(expected, -1); // within ~tens of m² at this scale
  });

  it("returns 0 for fewer than 3 points", () => {
    expect(geodesicArea([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }])).toBe(0);
  });
});
