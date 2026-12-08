// Shared between the API (writes click events) and the worker (stores them).

export const CLICK_STREAM_DEFAULT = "atlinky:clicks";
export const CLICK_GROUP = "analytics-workers";

export type DeviceType = "mobile" | "tablet" | "desktop" | "bot" | "unknown";

export interface ClickEvent {
  linkId: string;
  occurredAt: number; // epoch milliseconds
  country: string; // ISO 3166 code or "unknown"
  device: DeviceType;
  referrer: string; // host name, or "direct"
}

export function classifyDevice(userAgent: string | undefined): DeviceType {
  if (!userAgent) return "unknown";
  const ua = userAgent.toLowerCase();
  if (/bot|crawl|spider|slurp|preview|headless/.test(ua)) return "bot";
  if (/ipad|tablet|nexus 7|playbook|silk/.test(ua)) return "tablet";
  if (/mobile|iphone|android|windows phone/.test(ua)) return "mobile";
  return "desktop";
}

export function referrerHost(referer: string | undefined): string {
  if (!referer) return "direct";
  try {
    const host = new URL(referer).hostname.toLowerCase().replace(/^www\./, "");
    return host ? host.slice(0, 253) : "direct";
  } catch {
    return "direct";
  }
}

export function countryFromHeaders(headers: Record<string, string | string[] | undefined>): string {
  // Set by Cloudflare or similar proxies. No GeoIP database is bundled in Phase 3.
  const raw = headers["cf-ipcountry"] ?? headers["x-country-code"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^[A-Za-z]{2}$/.test(value) ? value.toUpperCase() : "unknown";
}
