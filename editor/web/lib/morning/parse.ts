const MORNING_FILE_RE = /^USER_MORNING_(\d{4}-\d{2}-\d{2})\.md$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseMorningFilename(filename: string): string | null {
  const match = MORNING_FILE_RE.exec(filename);
  return match?.[1] ?? null;
}

export function isIsoDate(value: string): boolean {
  return ISO_DATE_RE.test(value);
}

/** Extract ``**Stand:** …`` from the morning-package markdown header. */
export function extractStandLine(markdown: string): string | null {
  for (const line of markdown.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("**Stand:**")) continue;
    return trimmed.replace(/^\*\*Stand:\*\*\s*/, "").trim() || null;
  }
  return null;
}

/** First H1 line without leading ``#``. */
export function extractTitle(markdown: string): string | null {
  for (const line of markdown.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("# ")) continue;
    return trimmed.slice(2).trim() || null;
  }
  return null;
}

/** Drop leading H1 + Stand line already shown in the page chrome. */
export function stripMorningHeader(markdown: string): string {
  const lines = markdown.split("\n");
  let i = 0;
  if (lines[i]?.trim().startsWith("# ")) i += 1;
  while (i < lines.length && lines[i]?.trim() === "") i += 1;
  if (lines[i]?.trim().startsWith("**Stand:**")) i += 1;
  while (i < lines.length && lines[i]?.trim() === "") i += 1;
  return lines.slice(i).join("\n").trim();
}
