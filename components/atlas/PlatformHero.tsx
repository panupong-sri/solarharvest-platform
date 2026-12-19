import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const SUN = "var(--color-solar-300)";
const AMBER = "var(--color-solar-500)";
const BLUE = "var(--color-blueprint-400)";
const LINE = "var(--color-night-600)";
const SOFT = "var(--color-haze-400)";

/* Drawings only: none of them shows a real result. */

function YieldArt() {
  const bars = [20, 26, 34, 40, 44, 42, 38, 36, 32, 28, 22, 18];
  return (
    <>
      <circle cx="30" cy="24" r="8" fill={SUN} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} x1="30" x2="30" y1="11" y2="7" stroke={SUN} strokeWidth="2" transform={`rotate(${a} 30 24)`} />
      ))}
      <path d="M14 66 L26 44 H58 L46 66 Z M36 44 L24 66 M47 44 L35 66 M20 55 H52" fill="none" stroke={BLUE} strokeWidth="1.5" />
      {bars.map((h, i) => (
        <rect key={i} x={78 + i * 9.5} y={66 - h} width="6.5" height={h} fill={AMBER} />
      ))}
    </>
  );
}

function CircuitArt() {
  return (
    <>
      {[14, 44].map((y) =>
        [0, 1, 2].map((i) => (
          <g key={`${y}-${i}`} fill="none" stroke={BLUE} strokeWidth="1.5">
            <rect x={10 + i * 26} y={y} width="20" height="20" />
            <path d={`M${20 + i * 26} ${y} v20 M${10 + i * 26} ${y + 10} h20`} strokeWidth="0.75" />
            <path d={`M${30 + i * 26} ${y + 10} h6`} stroke={AMBER} />
          </g>
        )),
      )}
      <path d="M88 24 H98 V54 H88 M98 39 H112 M144 39 H158" fill="none" stroke={AMBER} strokeWidth="1.5" />
      <rect x="112" y="23" width="32" height="32" fill="none" stroke={SUN} strokeWidth="1.5" />
      <path d="M118 39 q5 -12 10 0 t10 0" fill="none" stroke={SUN} strokeWidth="1.5" />
      <path d="M170 14 L160 66 M170 14 L180 66 M158 26 H182 M161 39 H179 M164 46 L178 56 M176 46 L162 56" fill="none" stroke={SOFT} strokeWidth="1.5" />
    </>
  );
}

function BatteryArt() {
  return (
    <>
      <path d="M10 66 C40 66 42 16 66 16 S92 66 122 66 Z" fill={AMBER} fillOpacity="0.3" stroke={AMBER} strokeWidth="1.5" />
      <path d="M10 50 C24 40 34 54 50 50 S84 46 96 32 S114 42 122 48" fill="none" stroke={BLUE} strokeWidth="2" />
      <rect x="144" y="20" width="32" height="46" fill="none" stroke={SOFT} strokeWidth="1.5" />
      <rect x="154" y="14" width="12" height="6" fill={SOFT} />
      {[0, 1, 2].map((i) => (
        <rect key={i} x="148" y={53 - i * 11} width="24" height="8" fill={SUN} />
      ))}
    </>
  );
}

function MoneyArt() {
  const flow = [-32, -24, -16, -8, 5, 12, 19, 26, 32];
  return (
    <>
      <line x1="10" x2="182" y1="42" y2="42" stroke={LINE} strokeWidth="1.5" />
      {flow.map((v, i) => (
        <rect key={i} x={14 + i * 19} y={v > 0 ? 42 - v : 42} width="12" height={Math.abs(v)} fill={v > 0 ? AMBER : BLUE} />
      ))}
    </>
  );
}

function WikiArt() {
  return (
    <>
      <path d="M96 20 C80 10 52 10 34 16 V64 C52 58 80 58 96 68 C112 58 140 58 158 64 V16 C140 10 112 10 96 20 Z M96 20 V68" fill="none" stroke={SOFT} strokeWidth="1.5" />
      <path d="M44 50 C56 50 58 26 66 26 S76 50 86 50" fill="none" stroke={SUN} strokeWidth="2" />
      <path d="M108 28 H146 M108 37 H146 M108 46 H132" fill="none" stroke={BLUE} strokeWidth="2" />
    </>
  );
}

const CARDS = [
  {
    href: "/simple",
    title: "Simple Cal",
    text: "Yearly, monthly and hourly yield for almost any place. Enter a system size, or trace your roof on the map.",
    action: "Estimate a yield",
    Art: YieldArt,
  },
  {
    href: "/advanced",
    title: "Advanced Cal",
    text: "Pick real modules and inverters, design the strings, then see every loss and the wiring in 3D.",
    action: "Design a system",
    Art: CircuitArt,
  },
  {
    href: "/battery",
    title: "Battery",
    text: "Match your solar with your hourly load, and find the battery size that pays back best.",
    action: "Size a battery",
    Art: BatteryArt,
  },
  {
    href: "/financial",
    title: "Financial",
    text: "Turn the energy into money: building and running costs, NPV, IRR, LCOE and payback.",
    action: "Check the finances",
    Art: MoneyArt,
  },
  {
    href: "/wiki",
    title: "Wiki",
    text: "Learn the physics and economics behind each number, with figures you can play with.",
    action: "Start learning",
    Art: WikiArt,
  },
];

const button = "inline-flex items-center gap-2 border px-4 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solar-300";

/** First thing visitors see: the simulators and the wiki, ahead of the Atlas. */
export function PlatformHero() {
  return (
    <section aria-labelledby="platform" className="border-b border-night-700">
      <div className="mx-auto max-w-[1480px] px-4 pt-10 pb-10 sm:px-6 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="max-w-3xl">
            <h1 id="platform" className="text-4xl leading-tight font-semibold text-balance text-haze-100 sm:text-5xl">
              Explore, simulate and learn solar power
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-haze-300">
              See where solar works best, then design your own system: its yield, battery and finances. The wiki explains how it all works.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/simple" className={cn(button, "border-solar-500 bg-solar-500 font-semibold text-night-950 hover:border-solar-300 hover:bg-solar-300")}>
              Start a simple calculation
              <ArrowRight aria-hidden className="size-4" />
            </Link>
            <a href="#atlas" className={cn(button, "border-night-600 text-haze-100 hover:bg-night-800")}>
              Explore the Atlas
              <ArrowDown aria-hidden className="size-4" />
            </a>
          </div>
        </div>

        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {CARDS.map(({ href, title, text, action, Art }) => (
            <li key={href} className="min-w-0 sm:last:col-span-2 xl:last:col-span-1">
              <Link
                href={href}
                className="group flex h-full gap-4 border border-night-700 bg-night-900 p-4 transition-colors hover:border-solar-500 sm:flex-col sm:gap-3 focus-visible:outline-2 focus-visible:outline-solar-300"
              >
                <svg viewBox="0 0 192 80" aria-hidden className="h-auto w-24 shrink-0 self-start sm:w-48">
                  <Art />
                </svg>
                <div className="flex min-w-0 flex-1 flex-col">
                  <h2 className="text-lg font-semibold text-haze-100">{title}</h2>
                  <p className="mt-1 mb-3 text-[13px] leading-relaxed text-haze-300">{text}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 text-[13px] font-medium text-solar-300">
                    {action}
                    <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
