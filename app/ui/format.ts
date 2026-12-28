// Display and canvas helpers shared across the Command Centre.

const fmt = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
export const fmt1 = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 1 });
export const pct = (n: number, d = 0) => `${(n * 100).toFixed(d)}%`;
export const money = (n: number) => fmt.format(Number.isFinite(n) ? n : 0);
export const preciseReturn = (rate: number) => `${(rate * 100).toLocaleString("en-AU", { minimumFractionDigits: 1, maximumFractionDigits: 6 })}%`;
export const cashDollars = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2 }).format;
export const compactMoney = (n: number) => n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}m` : `$${Math.round(n / 1_000)}k`;
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/* Read a theme token off a live element so canvas drawing follows light/dark. */
export function themeInk(element: Element | null, token: string, fallback: string) {
  if (!element) return fallback;
  const value = getComputedStyle(element).getPropertyValue(token).trim();
  return value || fallback;
}
