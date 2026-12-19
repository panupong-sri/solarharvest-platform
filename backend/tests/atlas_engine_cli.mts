// Runs the web app's atlas engine for test_atlas.py: cases on stdin, yields out.
import { readFileSync } from "node:fs";
import { decodeSite, simulate, sunAngles, sunVector, type Setup } from "../../lib/atlas/engine.ts";

const root = new URL("../../public/atlas/", import.meta.url);
const { sites } = JSON.parse(readFileSync(new URL("sites.json", root), "utf8"));
const cases: { site: string; setup: Setup }[] = JSON.parse(readFileSync(0, "utf8"));
const out = cases.map(({ site, setup }) => {
  const info = sites.find((s: { id: string }) => s.id === site);
  const file = readFileSync(new URL(`sites/${site}.bin`, root));
  const r = simulate(decodeSite(info, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), setup);
  const sun = [12, 4000.5].map((h) => sunAngles(sunVector(info, h)));
  return { total: r.total, irradiation: r.irradiation, hourly: Array.from(r.hourly), sun };
});
process.stdout.write(JSON.stringify(out));
