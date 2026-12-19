"use client";

import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { C } from "@/components/wiki/figures/kit";
import { cn } from "@/lib/utils";
import { acSide, drawnItems, systemHierarchy, type AcPhases } from "@/lib/systemHierarchy";
import type { InverterSpecs, ModuleSpecs } from "@/lib/types";
import { InfoTip } from "@/components/ui/info-tip";
import type { DefinitionId } from "@/lib/definitions";

const num = (v: number, digits: number) =>
  v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const volts = (v: number) => `${num(v, 1)} V`;
const amps = (a: number) => `${num(a, a < 10 ? 2 : a < 1000 ? 1 : 0)} A`;
const watts = (w: number, peak = false) => {
  const [v, prefix, digits] = w >= 1e6 ? [w / 1e6, "M", 2] : w >= 1000 ? [w / 1000, "k", w < 10000 ? 2 : 1] : [w, "", 1];
  return `${num(v as number, digits as number)} ${prefix}W${peak ? "p" : ""}`;
};
const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
const cleanName = (name: string) => name.replace(/_+/g, " ").trim();

type Tone = "key" | "ok" | "bad";

/** How one module builds up to the whole system, with the ratings at each level. */
export function SystemHierarchy({
  module,
  inverter,
  mps,
  strPerInv,
  nInv,
  vocColdV,
  tMinC,
  vmpOk,
  vocOk,
  acVolts,
  acPhases,
  onAcChange,
}: {
  module: ModuleSpecs;
  inverter: InverterSpecs;
  mps: number;
  strPerInv: number;
  nInv: number;
  /** One module's Voc at the design minimum temperature. */
  vocColdV: number;
  tMinC: number;
  /** Results of the designer's own voltage checks. null = not checked. */
  vmpOk: boolean | null;
  vocOk: boolean | null;
  acVolts: number | null;
  acPhases: AcPhases | null;
  onAcChange: (partial: { acVolts?: number | null; acPhases?: AcPhases | null }) => void;
}) {
  const ac = acSide(inverter, acVolts, acPhases);
  const h = systemHierarchy(module, inverter, { mps, strPerInv, nInv }, vocColdV, ac);
  const vmpTone: Tone = vmpOk === false ? "bad" : vmpOk ? "ok" : "key";
  const vocTone: Tone | undefined = vocOk === false ? "bad" : vocOk ? "ok" : undefined;
  const coldLabel = `Voc at ${tMinC}°C`;
  const hasMppt = !!(inverter.Mppt_low_V && inverter.Mppt_high_V);

  return (
    <section aria-label="System hierarchy" className="space-y-4 border border-paper-200 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
            System hierarchy <InfoTip id="systemHierarchy" />
          </div>
          <p className="mt-1 text-xs text-ink-600">
            {plural(h.system.modules, "module")} in {plural(h.system.strings, "string")} on {plural(nInv, "inverter")}
          </p>
        </div>
        <div className="flex items-end gap-3">
          <div>
            <Label htmlFor="ac-volts" info="acVoltage" className="mb-1 text-xs">
              AC voltage (V)
              {acVolts === null && (
                <span className={cn("font-normal", ac.assumed ? "text-solar-700" : "text-ink-500")}>
                  {ac.assumed ? "assumed" : "from CEC"}
                </span>
              )}
            </Label>
            <Input
              id="ac-volts"
              type="number"
              min={1}
              placeholder={String(ac.volts)}
              value={acVolts ?? ""}
              onChange={(e) => onAcChange({ acVolts: Number(e.target.value) > 0 ? Number(e.target.value) : null })}
              className="h-7 w-28 px-2 text-xs"
            />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium">
              Phases <InfoTip id="acPhases" />
            </div>
            <div className="flex">
              {([1, 3] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={ac.phases === p}
                  aria-label={`${p}-phase`}
                  onClick={() => onAcChange({ acPhases: p })}
                  className={cn(
                    "h-7 w-9 border text-xs",
                    ac.phases === p ? "border-solar-500 bg-solar-50 text-solar-700" : "border-paper-200 text-ink-600",
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ol className="flex flex-col lg:flex-row">
        <Level n={1} title="Module" subtitle={cleanName(module.name) || "Custom module"} art={<ModuleArt />}>
          <Row label="Vmp" info="vmp" value={volts(h.module.vmp)} />
          <Row label="Imp" info="imp" value={amps(h.module.imp)} />
          <Row label="Power" info="dcPower" value={watts(h.module.dcW, true)} />
          <Row label={coldLabel} info="vocCold" value={volts(h.module.vocCold)} minor />
          <Row label="Isc" info="isc" value={amps(h.module.isc)} minor />
        </Level>

        <Level
          n={2}
          title="String"
          subtitle={`${plural(mps, "module")} in series`}
          art={<StringArt count={mps} />}
          join={{ count: mps, how: "in series", adds: "voltage adds" }}
        >
          <Row label="Vmp" info="vmp" value={volts(h.string.vmp)} tone={vmpTone} />
          <Row label="Imp" info="imp" value={amps(h.string.imp)} />
          <Row label="Power" info="dcPower" value={watts(h.string.dcW, true)} />
          <Row label={coldLabel} info="vocCold" value={volts(h.string.vocCold)} tone={vocTone} minor />
          <Row label="Isc" info="isc" value={amps(h.string.isc)} minor />
        </Level>

        <Level
          n={3}
          title="Inverter"
          subtitle={`${plural(strPerInv, "string")} · ${plural(h.inverter.modules, "module")}`}
          art={<InverterArt count={strPerInv} mps={mps} />}
          join={{ count: strPerInv, how: "in parallel", adds: "current adds" }}
        >
          <Group>DC in</Group>
          <Row label="Vmp" info="vmp" value={volts(h.inverter.vmp)} tone={vmpTone === "key" ? undefined : vmpTone} />
          <Row label="Imp" info="imp" value={amps(h.inverter.imp)} tone="key" />
          <Row label="Power" info="dcPower" value={watts(h.inverter.dcW, true)} />
          <Row label={coldLabel} info="vocCold" value={volts(h.inverter.vocCold)} tone={vocTone} minor />
          <Row label="Isc" info="isc" value={amps(h.inverter.isc)} minor />
          {hasMppt && <Row label="MPPT range" info="mpptWindow" value={`${inverter.Mppt_low_V}–${inverter.Mppt_high_V} V`} minor />}
          <Group>AC out (rated)</Group>
          <Row label="Voltage" info="acVoltage" value={`${ac.volts} V`} />
          <Row label="Current" info="acCurrent" value={amps(h.inverter.acA)} />
          <Row label="Power" info="acPower" value={watts(h.inverter.acW)} />
        </Level>

        <Level
          n={4}
          title="System"
          subtitle={`${plural(nInv, "inverter")} · ${plural(h.system.modules, "module")}`}
          art={<SystemArt count={nInv} />}
          join={{ count: nInv, how: "in parallel", adds: "AC current and power add" }}
        >
          <Group>DC installed</Group>
          <Row label="Power" info="dcPower" value={watts(h.system.dcW, true)} tone="key" />
          <Row label="DC/AC" info="dcAcRatio" value={`${h.system.dcAc.toFixed(2)}×`} />
          <Group>AC out (rated)</Group>
          <Row label="Voltage" info="acVoltage" value={`${ac.volts} V`} />
          <Row label="Current" info="acCurrent" value={amps(h.system.acA)} tone="key" />
          <Row label="Power" info="acPower" value={watts(h.system.acW)} tone="key" />
        </Level>
      </ol>

      <p className="text-xs text-ink-500">
        Module ratings are at 25 °C cell temperature (STC). Orange marks the current and power that grow
        at a step. ✓ and ✗ are the voltage checks above.
        {ac.assumed && " This inverter has no AC voltage in the data, so enter your grid voltage."} AC voltage and phases
        only affect the AC current shown here. To size cables and breakers, add the safety factors in your local code.
      </p>
    </section>
  );
}

function Level({
  n,
  title,
  subtitle,
  art,
  join,
  children,
}: {
  n: number;
  title: string;
  subtitle: string;
  art: ReactNode;
  /** How this level is built from the one before it. */
  join?: { count: number; how: string; adds: string };
  children: ReactNode;
}) {
  return (
    <li className={cn("flex min-w-0 flex-col lg:flex-row", join ? "lg:flex-[1.42]" : "lg:flex-1")}>
      {join && (
        <div className="flex shrink-0 items-center justify-center gap-2 py-2 text-center text-[11px] leading-tight text-ink-600 lg:w-[76px] lg:flex-col lg:gap-0.5 lg:px-1 lg:py-0">
          <span className="font-mono text-sm font-semibold text-ink-900">×{join.count.toLocaleString("en-US")}</span>
          <span>{join.how}</span>
          <span aria-hidden className="text-base leading-none text-solar-600">
            <span className="lg:hidden">↓</span>
            <span className="hidden lg:inline">→</span>
          </span>
          <span className="text-solar-700">{join.adds}</span>
        </div>
      )}
      <div className="min-w-0 flex-1 border border-paper-200 bg-paper-50 p-3">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-[11px] text-ink-500">{n}</span>
          <span className="text-sm font-semibold text-ink-900">{title}</span>
        </div>
        <p className="truncate text-[11px] text-ink-600" title={subtitle}>
          {subtitle}
        </p>
        <svg viewBox="0 0 160 72" className="mx-auto my-2 block h-auto w-full max-w-[200px]" aria-hidden>
          {art}
        </svg>
        <dl>{children}</dl>
      </div>
    </li>
  );
}

function Group({ children }: { children: ReactNode }) {
  return (
    <div className="mt-2 mb-0.5 font-mono text-[10px] tracking-wide text-ink-500 uppercase first:mt-0">{children}</div>
  );
}

function Row({ label, info, value, tone, minor }: { label: string; info: DefinitionId; value: string; tone?: Tone; minor?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-paper-100 py-1 text-xs last:border-b-0">
      <dt className="text-ink-600">
        {label} <InfoTip id={info} />
      </dt>
      <dd
        className={cn(
          "font-mono whitespace-nowrap",
          minor ? "text-ink-600" : "text-ink-900",
          tone && "font-semibold",
          tone === "key" && "text-solar-700",
          tone === "ok" && "text-positive",
          tone === "bad" && "text-negative",
        )}
      >
        {tone === "ok" && "✓ "}
        {tone === "bad" && "✗ "}
        {value}
      </dd>
    </div>
  );
}

/* ---------------------------------------------------------------- drawings */

function Panel({ x, y, w, h, cols, rows }: { x: number; y: number; w: number; h: number; cols: number; rows: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={C.blue} stroke={C.ink} strokeWidth={1} />
      {Array.from({ length: cols - 1 }, (_, i) => (
        <line key={`c${i}`} x1={x + ((i + 1) * w) / cols} x2={x + ((i + 1) * w) / cols} y1={y} y2={y + h} stroke={C.sky} strokeWidth={0.6} />
      ))}
      {Array.from({ length: rows - 1 }, (_, i) => (
        <line key={`r${i}`} x1={x} x2={x + w} y1={y + ((i + 1) * h) / rows} y2={y + ((i + 1) * h) / rows} stroke={C.sky} strokeWidth={0.6} />
      ))}
    </g>
  );
}

function Gap({ x, y, vertical = false, spread = 5 }: { x: number; y: number; vertical?: boolean; spread?: number }) {
  return (
    <g fill={C.muted}>
      {[-spread, 0, spread].map((d) => (
        <circle key={d} cx={vertical ? x : x + d} cy={vertical ? y + d : y} r={spread < 5 ? 1 : 1.4} />
      ))}
    </g>
  );
}

function Tag({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text x={x} y={y} fontSize={9} fill={C.muted} textAnchor="middle" className="font-mono">
      {children}
    </text>
  );
}

function InverterBox({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={C.surface} stroke={C.ink} strokeWidth={1.2} />
      <line x1={x} y1={y + h} x2={x + w} y2={y} stroke={C.ink} strokeWidth={0.8} />
      <line x1={x + w * 0.16} x2={x + w * 0.42} y1={y + h * 0.3} y2={y + h * 0.3} stroke={C.sun} strokeWidth={1.4} />
      <path
        d={`M${x + w * 0.56},${y + h * 0.72} q${w * 0.08},${-h * 0.22} ${w * 0.16},0 t${w * 0.16},0`}
        fill="none"
        stroke={C.green}
        strokeWidth={1.4}
      />
    </g>
  );
}

function ModuleArt() {
  return (
    <g>
      <Panel x={60} y={4} w={40} h={62} cols={4} rows={6} />
    </g>
  );
}

function StringArt({ count }: { count: number }) {
  const items = drawnItems(count, 5);
  const step = 30;
  const x0 = 80 - (items.length * step) / 2;
  return (
    <g>
      {items.length > 0 && <line x1={2} x2={158} y1={30} y2={30} stroke={C.sun} strokeWidth={1.6} />}
      {items.map((item, i) =>
        item === null ? (
          <g key="gap">
            <rect x={x0 + i * step + 4} y={24} width={22} height={12} fill={C.surface} />
            <Gap x={x0 + i * step + step / 2} y={30} />
          </g>
        ) : (
          <g key={item}>
            <Panel x={x0 + i * step + 4} y={13} w={22} h={34} cols={2} rows={4} />
            <Tag x={x0 + i * step + step / 2} y={60}>
              {item}
            </Tag>
          </g>
        ),
      )}
    </g>
  );
}

/** Rows for up to four parallel branches, centred on y = 36. */
function branchY(i: number, n: number) {
  return 36 + (i - (n - 1) / 2) * 18;
}

function InverterArt({ count, mps }: { count: number; mps: number }) {
  const items = drawnItems(count, 4);
  const modules = drawnItems(mps, 4);
  const n = items.length;
  return (
    <g>
      {n > 0 && (
        <g stroke={C.sun} strokeWidth={1.6}>
          <line x1={92} x2={92} y1={branchY(0, n)} y2={branchY(n - 1, n)} />
          <line x1={92} x2={114} y1={36} y2={36} />
        </g>
      )}
      {items.map((item, i) => {
        const y = branchY(i, n);
        return item === null ? (
          <Gap key="gap" x={50} y={y} vertical />
        ) : (
          <g key={item}>
            <line x1={20} x2={92} y1={y} y2={y} stroke={C.sun} strokeWidth={1.6} />
            {modules.map((m, j) =>
              m === null ? (
                <g key="gap">
                  <rect x={24 + j * 16} y={y - 3} width={14} height={6} fill={C.surface} />
                  <Gap x={31 + j * 16} y={y} spread={3.5} />
                </g>
              ) : (
                <Panel key={m} x={25 + j * 16} y={y - 6} w={12} h={12} cols={2} rows={2} />
              ),
            )}
            <Tag x={9} y={y + 3}>
              {item}
            </Tag>
          </g>
        );
      })}
      <InverterBox x={114} y={20} w={32} h={32} />
    </g>
  );
}

function SystemArt({ count }: { count: number }) {
  const items = drawnItems(count, 4);
  const n = items.length;
  return (
    <g>
      {n > 0 && (
        <g stroke={C.green} strokeWidth={1.6}>
          <line x1={84} x2={84} y1={branchY(0, n)} y2={branchY(n - 1, n)} />
          <line x1={84} x2={110} y1={36} y2={36} />
        </g>
      )}
      {items.map((item, i) => {
        const y = branchY(i, n);
        return item === null ? (
          <Gap key="gap" x={44} y={y} vertical />
        ) : (
          <g key={item}>
            <line x1={52} x2={84} y1={y} y2={y} stroke={C.green} strokeWidth={1.6} />
            <InverterBox x={36} y={y - 7} w={16} h={14} />
            <Tag x={22} y={y + 3}>
              {item}
            </Tag>
          </g>
        );
      })}
      <circle cx={124} cy={36} r={14} fill={C.surface} stroke={C.ink} strokeWidth={1.2} />
      <path d="M115,36 q4.5,-9 9,0 t9,0" fill="none" stroke={C.green} strokeWidth={1.6} />
      <Tag x={124} y={62}>
        Grid
      </Tag>
    </g>
  );
}
