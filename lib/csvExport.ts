/**
 * Client-side CSV export — port of _csvDownload/exportCSV_* from
 * pv-calculator.html (lines ~9113-9301). Export formatting is freely
 * restylable (not correctness-critical); columns are equivalent to the
 * original, not byte-identical.
 */
import type { CalculateResponse } from "./types";
import type { FinancialResult } from "./financial";
import type { SelfConsumption } from "./financial";
import type { BatteryOptimizerResult } from "./battery";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSimpleResultsCsv(result: CalculateResponse, params: { lat: number; lon: number; peakpower: number; tilt: number; azimuth: number }) {
  const monthly = result.outputs.monthly.fixed.map((m) => m.E_m);
  let csv = "SolarHarvest — Simple Results\n";
  csv += `Latitude,${params.lat}\nLongitude,${params.lon}\n`;
  csv += `Capacity (kWp),${params.peakpower}\nTilt (deg),${params.tilt}\nAzimuth (deg),${params.azimuth}\n`;
  csv += `Annual Generation (kWh),${result.outputs.totals.fixed.E_y}\n`;
  if (result.row_shading_loss_pct != null) csv += `Row shading loss included (%),${result.row_shading_loss_pct}\n`;
  if (result.p50) csv += `P50 (kWh),${result.p50}\n`;
  if (result.p90) csv += `P90 (kWh),${result.p90}\n`;
  csv += "\nMonth,Generation (kWh)\n";
  MONTHS.forEach((m, i) => (csv += `${m},${(monthly[i] ?? 0).toFixed(1)}\n`));
  downloadCsv("solarharvest_simple_results.csv", csv);
}

export function exportSelfConsumptionCsv(sc: SelfConsumption) {
  const annGen = sc.monthly_gen.reduce((a, v) => a + v, 0);
  let csv = "Energy Balance — Monthly Breakdown\n";
  csv += "Month,PV Generation (kWh),From Solar (kWh),Grid Import (kWh),Exported to Grid (kWh)\n";
  MONTHS.forEach((m, i) => {
    const imp = Math.max(0, sc.monthly_load[i] - sc.monthly_sc[i]);
    csv += `${m},${sc.monthly_gen[i]},${sc.monthly_sc[i]},${imp.toFixed(1)},${sc.monthly_export[i]}\n`;
  });
  const annImp = Math.max(0, sc.annual_load - sc.annual_sc);
  const ssPct = sc.annual_load > 0 ? ((sc.annual_sc / sc.annual_load) * 100).toFixed(1) : "0";
  const scPct = annGen > 0 ? ((sc.annual_sc / annGen) * 100).toFixed(1) : "0";
  csv += `\nAnnual Load (kWh),${sc.annual_load.toFixed(0)}\n`;
  csv += `Annual Generation (kWh),${annGen.toFixed(0)}\n`;
  csv += `Self-Consumed (kWh),${sc.annual_sc.toFixed(0)}\n`;
  csv += `Grid Import (kWh),${annImp.toFixed(0)}\n`;
  csv += `Exported to Grid (kWh),${sc.annual_export.toFixed(0)}\n`;
  csv += `Self-Sufficiency (%),${ssPct}\n`;
  csv += `Self-Consumption Ratio (%),${scPct}\n`;
  downloadCsv("energy_balance.csv", csv);
}

export function exportFinancialCsv(result: FinancialResult) {
  let csv = "SolarHarvest — Financial Analysis\n";
  csv += `NPV ($),${result.npv.toFixed(0)}\n`;
  csv += `IRR (%),${result.irr != null ? (result.irr * 100).toFixed(2) : ""}\n`;
  csv += `LCOE ($/kWh),${result.lcoe != null ? result.lcoe.toFixed(4) : ""}\n`;
  csv += `Payback (yr),${result.payback != null ? result.payback.toFixed(2) : ""}\n\n`;
  csv += "Year,Generation (kWh),Rate ($/kWh),Revenue ($),O&M ($),Net ($),Cumulative ($)\n";
  result.rows.forEach((r) => {
    csv += `${r.year},${r.gen.toFixed(0)},${r.rate.toFixed(4)},${r.rev.toFixed(0)},${r.om.toFixed(0)},${r.net.toFixed(0)},${r.cum.toFixed(0)}\n`;
  });
  downloadCsv("solarharvest_financial_analysis.csv", csv);
}

export function exportBatteryCsv(result: BatteryOptimizerResult) {
  let csv = "SolarHarvest — Battery Optimizer Sweep\n\n";
  csv += "Capacity (kWh),Usable (kWh),Self-Sufficiency (%),Self-Consumption (%),Import (kWh),Export (kWh),Saving ($/yr),Payback (yr)\n";
  result.sweep.forEach((s) => {
    const pb = s.cap === 0 ? "" : s.payback >= 99 ? ">99" : s.payback.toFixed(1);
    csv += `${s.cap.toFixed(1)},${s.usable.toFixed(1)},${s.selfSufficiency.toFixed(1)},${s.selfConsumption.toFixed(1)},${Math.round(s.annImport)},${Math.round(s.annExport)},${Math.round(s.saving)},${pb}\n`;
  });
  downloadCsv("solarharvest_battery_sweep.csv", csv);
}
