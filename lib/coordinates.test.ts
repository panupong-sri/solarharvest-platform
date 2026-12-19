import { execSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseOutline, parsePoint } from "./coordinates";

describe("parsePoint", () => {
  it("reads common forms", () => {
    for (const t of ["13.7563, 100.5018", " 13.7563 100.5018 ", "(13.7563, 100.5018)", "13.7563°; 100.5018°"]) {
      expect(parsePoint(t).value, t).toEqual({ lat: 13.7563, lng: 100.5018 });
    }
    expect(parsePoint("−33.9, 18.6").value).toEqual({ lat: -33.9, lng: 18.6 });
  });

  it("explains mistakes", () => {
    expect(parsePoint("100.5018, 13.7563").error).toContain("swapped");
    expect(parsePoint("95, 120").error).toContain("Latitude must");
    expect(parsePoint("13, 190").error).toContain("Longitude must");
    for (const t of ["", "13.7563", "Bangkok", "13,75, 100,5", "13.1, 100.2, 5"]) expect(parsePoint(t).error, t).toContain("decimal");
  });
});

describe("parseOutline", () => {
  const corners = ["13.7560, 100.5010", "13.7560, 100.5020", "13.7570, 100.5020", "13.7570, 100.5010"];

  it("reads corners, skips blank lines and drops a repeated first corner", () => {
    expect(parseOutline(corners.join("\n")).value).toHaveLength(4);
    expect(parseOutline(`\n${corners.join("\n\n")}\n${corners[0]}\n`).value).toHaveLength(4);
  });

  it("explains mistakes", () => {
    expect(parseOutline(corners.slice(0, 2).join("\n")).error).toContain("at least three");
    expect(parseOutline(`${corners[0]}\nhello`).error).toMatch(/^Line 2/);
    expect(parseOutline("13, 100\n13.001, 100\n13.002, 100").error).toContain("enclose");
    expect(parseOutline("13, 100\n13, 101\n14, 101").error).toContain("200 km²");
  });
});

it("keeps map sources we have no licence for out of the app", () => {
  const found = execSync(`grep -rlE "arcgisonline|react-leaflet|google\\.com/vt" app components lib package.json --exclude=coordinates.test.ts || true`, {
    cwd: join(__dirname, ".."),
    encoding: "utf8",
  });
  expect(found).toBe("");
});
