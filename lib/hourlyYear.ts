/** Reads the API's `hourly_kw`: 8,760 average kW values for a 365-day year,
 * starting 1 January 00:00 local time. One hour at x kW is x kWh. */

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Day of the year (0-based) on which each month starts. */
export const MONTH_START = MONTH_DAYS.map((_, m) => MONTH_DAYS.slice(0, m).reduce((a, d) => a + d, 0));
export const DAYS = 365;

export function hasHourly(hourly: number[] | undefined): hourly is number[] {
  return hourly?.length === DAYS * 24;
}

/** Month 0–11 of a 0-based day. */
export function monthOf(day: number): number {
  return MONTH_START.findLastIndex((start) => start <= day);
}

export function dayLabel(day: number): string {
  const m = monthOf(day);
  return `${day - MONTH_START[m] + 1} ${MONTHS[m]}`;
}

export function dayCurve(hourly: number[], day: number): number[] {
  return hourly.slice(day * 24, day * 24 + 24);
}

export function dailyTotals(hourly: number[]): number[] {
  return Array.from({ length: DAYS }, (_, d) => dayCurve(hourly, d).reduce((a, v) => a + v, 0));
}

/** Linear-interpolated percentile of sorted values, q from 0 to 1. */
export function percentile(sorted: number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/** For each hour of the day, the output exceeded on 90% and 10% of days.
 * month: 0–11, or null for the whole year. */
export function hourBand(hourly: number[], month: number | null): { low: number[]; high: number[] } {
  const first = month == null ? 0 : MONTH_START[month];
  const days = month == null ? DAYS : MONTH_DAYS[month];
  const low: number[] = [];
  const high: number[] = [];
  for (let h = 0; h < 24; h++) {
    const values = Array.from({ length: days }, (_, d) => hourly[(first + d) * 24 + h]).sort((a, b) => a - b);
    low.push(percentile(values, 0.1));
    high.push(percentile(values, 0.9));
  }
  return { low, high };
}
