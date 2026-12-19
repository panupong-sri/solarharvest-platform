/** Chart.js options shared by the hourly result charts. */
export const TOOLTIP = {
  backgroundColor: "#ffffff",
  titleColor: "#17202B",
  bodyColor: "#3C4859",
  borderColor: "#D8E1EC",
  borderWidth: 1,
  padding: 10,
};
export const GRID = "#E9EEF5";
export const TICK = "#3C4859";
export const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/** Enough digits for the size of the system. */
export function kw(v: number): string {
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} kW`;
}

export function kwh(v: number): string {
  return `${v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 1 })} kWh`;
}
