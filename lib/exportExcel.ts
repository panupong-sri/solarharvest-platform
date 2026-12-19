/**
 * Excel export — posts a report payload to the existing Flask
 * POST /export/excel endpoint (app/api/export.py, unchanged) and downloads
 * the returned .xlsx as a blob.
 */
import { API_BASE_URL } from "./apiClient";
import type { CalculateResponse } from "./types";


async function postForBlob(path: string, payload: unknown): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Export failed" }));
    throw new Error(body.error ?? "Export failed");
  }
  return res.blob();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export type SimpleExcelParams = {
  lat: number;
  lon: number;
  peakpower: number;
  tilt: number;
  azimuth: number;
  tracking: 0 | 1 | 2;
};

export type SimpleExcelFinancials = {
  cost: number;
  subsidy: number;
  tariff: number;
  escalationPct: number;
  degradationPct: number;
  om: number;
  discountPct: number;
  lifeYears: number;
};

export async function exportSimpleExcel(
  result: CalculateResponse,
  params: SimpleExcelParams,
  financials?: SimpleExcelFinancials
) {
  const trackingLabel = params.tracking === 1 ? "single-axis" : params.tracking === 2 ? "dual-axis" : "fixed";
  const payload = {
    mode: "simple",
    site: { lat: params.lat, lon: params.lon },
    geometry: { tracking: trackingLabel, tilt: params.tilt, azimuth: params.azimuth },
    simple_params: { peakpower: params.peakpower },
    simulation: {
      capacity_kwp: params.peakpower,
      annual_kwh: result.outputs.totals.fixed.E_y,
      monthly_kwh: result.outputs.monthly.fixed.map((m) => m.E_m),
      irr_y: result.outputs.totals.fixed["H(i)_y"],
    },
    financials: financials
      ? {
          cost: financials.cost,
          subsidy: financials.subsidy,
          tariff: financials.tariff,
          escalation: financials.escalationPct,
          degradation: financials.degradationPct,
          om: financials.om,
          discount: financials.discountPct,
          lifetime: financials.lifeYears,
        }
      : {},
  };

  const blob = await postForBlob("/export/excel", payload);
  downloadBlob(blob, `solar_pv_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
