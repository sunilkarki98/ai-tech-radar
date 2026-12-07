export type HeroTimeFilter = "today" | "upcoming";

export function isHeroTimestampToday(timestamp: number, nowMs = Date.now()): boolean {
  if (!Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(nowMs)) return false;
  const date = new Date(timestamp);
  const now = new Date(nowMs);
  return date.getUTCFullYear() === now.getUTCFullYear()
    && date.getUTCMonth() === now.getUTCMonth()
    && date.getUTCDate() === now.getUTCDate();
}

export function formatHeroNewsTime(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(timestamp);
}
