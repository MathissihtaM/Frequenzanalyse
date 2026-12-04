import { operationText } from "@/lib/i18n/operations";
import type { SupportedLocale } from "@/lib/i18n/locales";
import type { GridDisplayProvenance, GridObservation } from "@/lib/grid-data";

function displayValue(value: unknown): string {
  if (value == null || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
}

export default function GridFieldComparisons({ provenance, observations, locale }: {
  provenance: Record<string, GridDisplayProvenance>;
  observations: GridObservation[];
  locale: SupportedLocale;
}) {
  const fields = Object.entries(provenance);
  if (!fields.length) return null;
  const sourceNames = new Map(observations.map((observation) => [observation.source_id, observation.source_name || observation.source_id]));
  const sourceLabel = (sourceId: string) => sourceNames.get(sourceId) || sourceId;
  return (
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold">{operationText("gridFieldComparisons", undefined, locale)}</summary>
      <p className="mt-2 text-[11px] text-neutral-500 pgm-dark:text-[var(--fg-muted)]">{operationText("gridFieldSelectionExplanation", undefined, locale)}</p>
      <div className="mt-2 space-y-3">
        {fields.map(([field, entry]) => (
          <section key={field} className="rounded border border-neutral-200 p-2 pgm-dark:border-[var(--border-default)]">
            <h5 className="break-words font-mono text-[11px] font-semibold">{field}</h5>
            <div className="mt-1 rounded bg-teal-50 p-2 text-[11px] pgm-dark:bg-teal-950">
              <p className="font-medium">{operationText(entry.source_id === undefined ? "gridNoSelectedValue" : "gridSelectedForMap", undefined, locale)}</p>
              {Object.hasOwn(entry, "value") && <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{displayValue(entry.value)}</p>}
              {entry.source_id !== undefined && <p className="mt-1 break-words text-neutral-500 pgm-dark:text-[var(--fg-muted)]">{sourceLabel(entry.source_id)} · {entry.source_record_id}</p>}
              {entry.context != null && <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{operationText("gridValueContext", undefined, locale)} {displayValue(entry.context)}</p>}
            </div>
            {entry.context_difference && <p className="mt-2 text-[11px] text-neutral-500 pgm-dark:text-[var(--fg-muted)]">{operationText("gridValueContextDifference", undefined, locale)}</p>}
            <ul className="mt-2 space-y-2 text-[11px]" aria-label={operationText("gridAllSourceValues", undefined, locale)}>
              {entry.alternatives.map((alternative, index) => <li key={`${alternative.source_id}:${alternative.source_record_id}:${index}`} className="border-l-2 border-neutral-200 pl-2 pgm-dark:border-[var(--border-default)]">
                <p className="break-words font-medium">{sourceLabel(alternative.source_id)}{alternative.selected && <span className="ml-2 font-normal text-teal-700 pgm-dark:text-teal-300">{operationText("gridSelectedForMap", undefined, locale)}</span>}</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{displayValue(alternative.value)}</p>
                <p className="mt-0.5 break-all text-[10px] text-neutral-500 pgm-dark:text-[var(--fg-muted)]">{alternative.source_id} · {alternative.source_record_id}</p>
                {alternative.context != null && <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{operationText("gridValueContext", undefined, locale)} {displayValue(alternative.context)}</p>}
                {alternative.raw_field && <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{operationText("gridOriginalField", undefined, locale)} {alternative.raw_field}{Object.hasOwn(alternative, "raw_value") ? ` = ${displayValue(alternative.raw_value)}` : ""}</p>}
              </li>)}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
