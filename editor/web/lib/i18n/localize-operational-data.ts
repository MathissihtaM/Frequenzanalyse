import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { formatNumber } from "@/lib/i18n/format";
import { toBcp47, type SupportedLocale } from "@/lib/i18n/locales";
import { operationText, type OperationKey } from "@/lib/i18n/operations";
import sourceMessages from "@/lib/i18n/locales/de/operations.json";
import { GERMAN_MONTHS, localizeGermanDate } from "@/lib/i18n/german-date";

/** Pipeline artifacts contain German display copy alongside locale-neutral measurements. */
const MORNING_KEYS: OperationKey[] = [
  "morningComparisonYesterday", "morningYesterday", "morningToday", "morningTomorrow",
  "morningTrafficLight", "morningKeyMessage", "morningMetric", "morningValue", "morningCell",
  "morningUsMae", "morningTsoMae", "morningBetterThanTso", "morningWorseThanTso",
  "morningEqualTso", "morningSkillPending", "morningExpected", "morningExpectedTso",
  "morningNoAction", "morningActionYes", "morningActionNo", "morningSeeAlerts",
  "morningTrafficExplanation", "morningMaeExplanation", "morningScorecardUpdated",
  "morningNational", "morningZonalAsOf", "morningZonalSkillAsOf", "morningZonalSkillMean",
  "morningNationalSkill", "morningRollingSevenDays", "morningActualStatus",
  "morningForecastVersion", "morningReplayInfo", "morningNotAvailable", "morningTopThree",
  "morningFlopThree", "morningTop", "morningFlop", "morningMeasure", "morningNationalP50",
  "morningPeakHour", "morningPeakP50", "morningPeakBand", "morningSolarShare",
  "morningCausality", "morningSanityFires", "morningDays", "morningDay", "morningMonthlyBalance",
  "morningMonthlyMean", "morningGateMonth", "morningPositiveSkillDays", "morningNegativeSkillDays",
  "morningCoverageAlerts", "morningNoActiveAlerts", "morningSources", "morningYesterdayScorecard",
  "morningTodayForecast", "morningNoCommit", "morningReadOnly", "morningWarn", "morningCritical",
  "morningPooled", "morningStand", "morningSummary",
];
const keyByPhrase = new Map(MORNING_KEYS.map((key) => [sourceMessages[key], key]));
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phrasePattern = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${[...keyByPhrase.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}_])`,
  "gu",
);
export { localizeGermanDate };

function localizeGermanNumbers(text: string, locale: SupportedLocale): string {
  return text.replace(/(?<![\w.])[+−-]?\d+(?:\.\d{3})*,\d+(?!\w)/g, (number) => {
    const value = Number(number.replace(/\./g, "").replace(",", ".").replace("−", "-"));
    const decimals = number.split(",")[1]?.length ?? 0;
    const sign = number.startsWith("+") ? "+" : "";
    return `${sign}${formatNumber(value, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }, locale)}`;
  });
}

/** Translate report prose while keeping code, file paths and source identifiers intact. */
export function localizeMorningMarkdown(markdown: string, locale: SupportedLocale = getClientLocale()): string {
  if (locale === "de") return markdown;
  return markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g).map((part, index) => {
    if (index % 2 === 1) return part;
    const withMonths = part.replace(new RegExp(`\\b(${GERMAN_MONTHS.join("|")}) (\\d{4})\\b`, "g"), (_, month: string, year: string) => {
      const date = new Date(Date.UTC(Number(year), GERMAN_MONTHS.indexOf(month), 1));
      return new Intl.DateTimeFormat(toBcp47(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
    });
    const translated = withMonths.replace(phrasePattern, (phrase) => operationText(keyByPhrase.get(phrase)!, undefined, locale));
    return localizeGermanNumbers(translated, locale);
  }).join("");
}

export function localizeOperationalSourceLabel(label: string, locale: SupportedLocale = getClientLocale()): string {
  const match = /^(Pipeline|Fixtures) · (.+)$/.exec(label);
  return match ? operationText(match[1] === "Pipeline" ? "pipelineSource" : "fixtureSource", { path: match[2] ?? "" }, locale) : label;
}

/** The list endpoint stores the generated one-line summary rather than structured metrics. */
export function localizeBriefingSummary(line: string | null, locale: SupportedLocale = getClientLocale()): string {
  if (!line || locale === "de") return line ?? "—";
  const match = /^(.*?) Gestern ([+−\d.,-]+\s*%) (besser|schlechter) als ÜNB \(zonal, asof\) — heute ([\d.,]+ GWh) erwartet, ([+−\d.,-]+\s*%) vs DA$/.exec(line);
  if (match) {
    return operationText(match[3] === "besser" ? "briefingBetter" : "briefingWorse", {
      light: match[1] ?? "", skill: localizeGermanNumbers(match[2] ?? "", locale),
      energy: localizeGermanNumbers(match[4] ?? "", locale), delta: localizeGermanNumbers(match[5] ?? "", locale),
    }, locale);
  }
  return localizeMorningMarkdown(line, locale);
}


