import { cn } from "@/lib/utils";
import type { DerivedStats } from "@/lib/deriveStats";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

type Tile = {
  label: string;
  info: DefinitionId;
  value: string;
  unit: string;
  note?: string;
  color?: "positive" | "neutral" | "negative" | null;
};

const COLOR_CLASS: Record<NonNullable<Tile["color"]>, string> = {
  positive: "text-positive",
  neutral: "text-ink-900",
  negative: "text-negative",
};

export function StatTiles({ stats }: { stats: DerivedStats }) {
  const tiles: Tile[] = [
    { label: "Annual generation", info: "annualGeneration", value: stats.annualKwh.toLocaleString(undefined, { maximumFractionDigits: 0 }), unit: "kWh / year" },
    { label: "Daily average", info: "dailyAverage", value: stats.dailyKwh.toFixed(2), unit: "kWh / day" },
    { label: "Specific yield", info: "specificYield", value: stats.specificYield.toFixed(0), unit: "kWh / kWp" },
    { label: "Irradiation", info: "irradiation", value: stats.irradiationKwhM2 ? stats.irradiationKwhM2.toFixed(0) : "—", unit: "kWh/m² / yr", note: "on the panel surface, not flat ground" },
    {
      label: "Energy density", info: "energyDensity",
      value: stats.energyDensity.toFixed(0),
      unit: "kWh/m² / yr",
      note: `est. area ${stats.estAreaM2.toFixed(0)} m²`,
    },
    {
      label: "Performance ratio", info: "performanceRatio",
      value: stats.performanceRatio ? stats.performanceRatio.toFixed(1) : "—",
      unit: "%",
      color: stats.performanceRatioColor,
      note: "actual ÷ ideal output",
    },
    { label: "Fill factor", info: "fillFactor", value: stats.fillFactor.toFixed(2), unit: "" },
    { label: "CO₂ offset", info: "co2Offset", value: stats.co2OffsetTonnes.toFixed(2), unit: "t CO₂ / yr", note: "vs grid avg 475 g/kWh" },
    { label: "Capacity factor", info: "capacityFactor", value: stats.capacityFactorPct.toFixed(1), unit: "%", note: "of theoretical max" },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {tiles.map((t) => (
        <div key={t.label} className="border border-paper-200 bg-card p-4">
          <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            {t.label} <InfoTip id={t.info} />
          </div>
          <div className={cn("mt-1 font-mono text-2xl font-semibold", t.color ? COLOR_CLASS[t.color] : "text-ink-900")}>
            {t.value}
            {t.unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>}
          </div>
          {t.note && <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>}
        </div>
      ))}
    </div>
  );
}
