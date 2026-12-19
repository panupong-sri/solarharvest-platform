/**
 * Faithful port of the Advisor panel from pv-calculator.html
 * (ADVISOR_TIERS + updateAdvisorPanel, lines ~7911-7981).
 * Source: IEC 62548, IEA-PVPS T1-36, NREL best-practice guidelines, SMA/ABB design guides.
 */

export type AdvisorTier = {
  label: string;
  minKwp: number;
  maxKwp: number;
  voltage: number;
  modWpMin: number;
  modWpMax: number;
  modIscMax: number;
  invKwMin: number;
  invKwMax: number;
  mpsTypMin: number;
  mpsTypMax: number;
  dcacMin: number;
  dcacMax: number;
  note: string;
};

export const ADVISOR_TIERS: AdvisorTier[] = [
  {
    label: "Residential",
    minKwp: 0,
    maxKwp: 10,
    voltage: 1000,
    modWpMin: 300,
    modWpMax: 420,
    modIscMax: 10.0,
    invKwMin: 3,
    invKwMax: 10,
    mpsTypMin: 18,
    mpsTypMax: 22,
    dcacMin: 1.1,
    dcacMax: 1.15,
    note: "Single or 3-phase string inverter. IEC 60364-7-712 at 1000 V DC (IEC/global standard).",
  },
  {
    label: "Small commercial",
    minKwp: 10,
    maxKwp: 100,
    voltage: 1000,
    modWpMin: 380,
    modWpMax: 500,
    modIscMax: 11.0,
    invKwMin: 15,
    invKwMax: 60,
    mpsTypMin: 18,
    mpsTypMax: 24,
    dcacMin: 1.1,
    dcacMax: 1.2,
    note: "3-phase string inverters, 1000 V. Target string Vmp 700–900 V for best MPPT utilisation.",
  },
  {
    label: "Commercial / C&I",
    minKwp: 100,
    maxKwp: 1000,
    voltage: 1000,
    modWpMin: 400,
    modWpMax: 550,
    modIscMax: 11.5,
    invKwMin: 60,
    invKwMax: 250,
    mpsTypMin: 20,
    mpsTypMax: 26,
    dcacMin: 1.15,
    dcacMax: 1.25,
    note: "Central or large string inverters, 1000 V IEC. Consider 1500 V above 500 kWp to ease Idcmax constraints.",
  },
  {
    label: "Utility — small (1–10 MWp)",
    minKwp: 1000,
    maxKwp: 10000,
    voltage: 1000,
    modWpMin: 450,
    modWpMax: 600,
    modIscMax: 12.0,
    invKwMin: 100,
    invKwMax: 500,
    mpsTypMin: 20,
    mpsTypMax: 26,
    dcacMin: 1.2,
    dcacMax: 1.3,
    note: "1000 V or 1500 V. Higher string voltage strongly recommended — doubling string voltage halves Idcmax stress. IEA-PVPS T1-36.",
  },
  {
    label: "Utility — large (> 10 MWp)",
    minKwp: 10000,
    maxKwp: Infinity,
    voltage: 1500,
    modWpMin: 500,
    modWpMax: 700,
    modIscMax: 13.0,
    invKwMin: 250,
    invKwMax: 5000,
    mpsTypMin: 28,
    mpsTypMax: 35,
    dcacMin: 1.2,
    dcacMax: 1.35,
    note: "1500 V IEC 62548. Bifacial 500–700 Wp standard. Higher string voltage substantially reduces Idcmax requirements and DC cable losses vs 1000 V.",
  },
];

/** The CEC library has no maximum input voltage: its Vdcmax column repeats
 * the top of the MPPT window, which sits at 800–850 V on 1000 V class units
 * and around 1200 V on 1500 V class units. So voltage class is matched on
 * the MPPT window, at this share of the system voltage. */
const MPPT_TOP_SHARE = 0.8;

export type AdvisorRecommendation = {
  tier: AdvisorTier;
  invCount: number;
  /** Lowest acceptable top of the inverter's MPPT window, V. */
  mpptHighMin: number;
  dcacMid: number;
  mpsMid: number;
  modWpMid: number;
};

export function getAdvisorRecommendation(kwp: number): AdvisorRecommendation | null {
  if (!kwp || isNaN(kwp) || kwp <= 0) return null;
  const tier = ADVISOR_TIERS.find((t) => kwp >= t.minKwp && kwp < t.maxKwp);
  if (!tier) return null;

  const invKwMid = (tier.invKwMin + tier.invKwMax) / 2;
  const invCount = Math.max(1, Math.round(kwp / invKwMid));
  const modWpMid = (tier.modWpMin + tier.modWpMax) / 2;
  const mpsMid = Math.round((tier.mpsTypMin + tier.mpsTypMax) / 2);
  const dcacMid = parseFloat(((tier.dcacMin + tier.dcacMax) / 2).toFixed(2));
  const mpptHighMin = Math.round(tier.voltage * MPPT_TOP_SHARE);

  return { tier, invCount, mpptHighMin, dcacMid, mpsMid, modWpMid };
}
