/** Reine Konstanten — in API-Routen & Client nutzbar (ohne React-Hooks). */
export const MS_DAY = 86_400_000;
export const MS_HOUR = 3_600_000;

/** Max. sync lookahead in backend (intraday wind/solar forecasts). */
export const ENTSOE_MAX_LOOKAHEAD_MS = 72 * MS_HOUR;
