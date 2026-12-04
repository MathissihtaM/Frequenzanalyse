export const STATISTICS_WEEKLY_VIEWS_DOC = "statistics_weekly_views";

/** Firestore-safe key for href (no slashes/dots in field names). */
export function weeklyHrefKey(href: string): string {
  return href.replace(/\//g, "_") || "_root";
}

export function decodeWeeklyHrefKey(key: string): string {
  if (key.startsWith("/")) return key;
  const stripped = key.startsWith("_") ? key.slice(1) : key;
  return `/${stripped.replace(/_/g, "/")}`;
}

function currentWeekKey(d = new Date()): string {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function getStatisticsWeekKey(): string {
  return currentWeekKey();
}
