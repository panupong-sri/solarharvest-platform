// Runs the Atlas engine for every place, solar type and arrangement.
// Called by build_atlas.py, which writes the result to public/atlas/compare.json.
import { readFileSync } from "node:fs";
import { angleMap, decodeSite, simulate, type Arrangement, type SolarType } from "../../lib/atlas/engine.ts";
import { EW_TILT, STANDARD } from "../../lib/atlas/setups.ts";

const root = new URL("../../public/atlas/", import.meta.url);
const { sites } = JSON.parse(readFileSync(new URL("sites.json", root), "utf8"));
const out = sites.map((info: { id: string }) => {
  const file = readFileSync(new URL(`sites/${info.id}.bin`, root));
  const site = decodeSite(info as never, file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const run = (type: SolarType, arrangement: Arrangement) => {
    const setup = { ...STANDARD, type, arrangement };
    const best = arrangement === "fixed" ? angleMap(site, setup).best : { tilt: EW_TILT, azimuth: 180 };
    const year = simulate(site, { ...setup, tilt: best.tilt, azimuth: best.azimuth });
    return { tilt: best.tilt, total: Math.round(year.total * 10) / 10, light: Math.round(year.irradiation * 10) / 10 };
  };
  return {
    id: info.id,
    farm: { fixed: run("farm", "fixed"), ew: run("farm", "ew"), single: run("farm", "single"), dual: run("farm", "dual") },
    floating: run("floating", "fixed"),
    rooftop: run("rooftop", "fixed"),
  };
});
process.stdout.write(JSON.stringify(out));
