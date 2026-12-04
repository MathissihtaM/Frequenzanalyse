/** Shared stat_path / stat_section params for favorite analytics events. */
export function favoriteStatParams(href: string): {
  stat_path: string;
  stat_section?: string;
} {
  const statSection = href.split("/")[2] ?? undefined;
  return { stat_path: href, stat_section: statSection };
}

/** Whether to fire favorite_save_intent before opening the auth modal (once per cycle). */
export function shouldTrackGuestSaveIntent(intentSentForOpenCycle: boolean): boolean {
  return !intentSentForOpenCycle;
}
