import { BAKERY_TIME_ZONE } from "@/lib/time/edmonton";

/** What the bakery picks in Studio (Site Settings > Seasonal decorations). */
export type SeasonalTheme = "auto" | "christmas" | "off";

/**
 * Whether the Christmas decorations show. "auto" is Dec 1 – Jan 6 on Calgary
 * time, so they turn themselves on and off with nobody having to remember;
 * "christmas" and "off" are the manual overrides.
 */
export function isChristmasSeason(setting?: string | null, now: Date = new Date()): boolean {
  if (setting === "off") return false;
  if (setting === "christmas") return true;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BAKERY_TIME_ZONE,
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return month === 12 || (month === 1 && day <= 6);
}
