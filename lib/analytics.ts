export type RadarAnalyticsParameter = string | number | boolean;
export type RadarAnalyticsParameters = Record<string, RadarAnalyticsParameter>;

declare global {
  interface Window {
    gtag?: (command: "event", eventName: string, parameters?: RadarAnalyticsParameters) => void;
    dataLayer?: unknown[];
  }
}

/** Track stable product events only. Never pass user-entered text or personal data. */
export function trackRadarEvent(eventName: string, parameters: RadarAnalyticsParameters = {}): void {
  if (typeof window === "undefined") return;
  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, parameters);
    return;
  }
  const dataLayer = window.dataLayer ?? (window.dataLayer = []);
  dataLayer.push(["event", eventName, parameters]);
}
