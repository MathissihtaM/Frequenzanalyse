"use client";
import "@/lib/i18n/ns/figures";

import { useEffect, useMemo, useRef, useState } from "react";

import { fetchEntsoeBlobs } from "@/lib/fetch-entsoe-blobs";
import {
  OUTAGE_PRODUCTION_BLOB_PATH,
  type EntsoeOutageDoc,
  type ParsedOutageEvent,
  isOutageActiveAt,
  parseOutageEventsFromDoc,
  searchOutageEvents,
  sortOutageEventsByStartDesc,
} from "@/lib/entsoe-outages";
import { formatMw } from "@/lib/i18n/format";
import { formatDeLocalDateTimeShort } from "@/lib/format-local-datetime";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { useTranslations } from "@/lib/i18n/locale-context";

function fmtMw(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "–";
  return formatMw(n);
}

function fmtRange(ev: ParsedOutageEvent): string {
  const a =
    ev.startMs != null ? formatDeLocalDateTimeShort(ev.startMs) : "?";
  const b = ev.endMs != null ? formatDeLocalDateTimeShort(ev.endMs) : "…";
  return `${a} – ${b}`;
}

const DISPLAY_CAP = 400;

type PanelProps = {
  /** Standard: Produktionsausfälle (A77). */
  blobPath?: string;
  loadingMessage?: string;
  /** Optional: Filter aus URL/Deep-Link; wird nur beim ersten Laden übernommen. */
  initialSearch?: string;
};

export default function ProductionOutagesPanel({
  blobPath = OUTAGE_PRODUCTION_BLOB_PATH,
  loadingMessage,
  initialSearch,
}: PanelProps) {
  const t = useTranslations();
  const resolvedLoadingMessage = loadingMessage ?? t("figures.outagesLoading");
  const appliedInitialSearch = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>();
  const [lastFetchEnd, setLastFetchEnd] = useState<string | undefined>();
  const [events, setEvents] = useState<ParsedOutageEvent[]>([]);
  const [search, setSearch] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  /** Nur anzeigen, wenn `path` noch dem aktuellen `blobPath` entspricht (kein Reset per Effect nötig). */
  const [resolvedHeading, setResolvedHeading] = useState<{
    path: string;
    title: string | null;
  } | null>(null);

  useEffect(() => {
    if (appliedInitialSearch.current) return;
    const s = initialSearch?.trim();
    if (!s) return;
    appliedInitialSearch.current = true;
    setSearch(s);
  }, [initialSearch]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    void fetchEntsoeBlobs([blobPath], { fullDocument: true, documentSignal: controller.signal }).then((entries) => {
      if (cancelled) return;
      const entry = entries[0];
      if (!entry?.ok) {
        setError(
          dataLoadFailedMessage(
            typeof entry?.json?.error === "string" ? entry.json.error : null,
          ),
        );
        setEvents([]);
        setUpdatedAt(undefined);
        setLastFetchEnd(undefined);
        setResolvedHeading({ path: blobPath, title: null });
        setLoading(false);
        return;
      }
      const doc = entry.json as EntsoeOutageDoc;
      const parsed = sortOutageEventsByStartDesc(parseOutageEventsFromDoc(doc));
      setEvents(parsed);
      setUpdatedAt(typeof doc.updatedAt === "string" ? doc.updatedAt : undefined);
      setLastFetchEnd(
        typeof doc.details?.last_fetch_end === "string"
          ? doc.details.last_fetch_end
          : undefined,
      );
      const t = typeof doc.title === "string" ? doc.title.trim() : "";
      setResolvedHeading({ path: blobPath, title: t.length > 0 ? t : null });
      setError(null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [blobPath]);

  const filtered = useMemo(() => {
    let rows = searchOutageEvents(events, search);
    if (onlyActive) {
      // „Aktiv“ bezieht sich auf den Moment des Renderns / der Eingabe (nicht minütlich nachgezogen).
      /* eslint-disable-next-line react-hooks/purity -- Zeitfilter „jetzt“ für Ausfallintervalle */
      const now = Date.now();
      rows = rows.filter((ev) => isOutageActiveAt(ev, now));
    }
    return rows;
  }, [events, search, onlyActive]);

  const displayed = filtered.slice(0, DISPLAY_CAP);
  const capped = filtered.length > DISPLAY_CAP;

  return (
    <div className="space-y-4">
      {resolvedHeading?.path === blobPath && resolvedHeading.title ? (
        <p className="text-sm font-medium text-neutral-800 dark:text-neutral-100">
          {resolvedHeading.title}
        </p>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            placeholder={t("figures.outagesSearchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-[14rem] rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
              className="rounded border-neutral-300 dark:border-neutral-600"
            />
            {t("figures.outagesOnlyActive")}
          </label>
        </div>
        <div className="text-xs text-neutral-500 dark:text-neutral-400 space-y-0.5 text-right">
          {updatedAt ? (
            <p>
              {t("figures.outagesDocUpdated")}{" "}
              <time dateTime={updatedAt}>{formatDeLocalDateTimeShort(updatedAt)}</time>
            </p>
          ) : null}
          {lastFetchEnd ? (
            <p>
              {t("figures.outagesLastKnownData")}{" "}
              <time dateTime={lastFetchEnd}>{formatDeLocalDateTimeShort(lastFetchEnd)}</time>
            </p>
          ) : null}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-neutral-500">{resolvedLoadingMessage}</p>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          {error}
        </div>
      ) : null}

      {!loading && !error ? (
        <>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {t("figures.outagesEntryCount", { count: filtered.length })}
            {capped ? t("figures.outagesDisplayCap", { cap: DISPLAY_CAP }) : ""}
          </p>
          <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400">
                  <th className="px-3 py-2">{t("figures.outagesColUnit")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColEic")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColPeriod")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColAvailable")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColRatedCapacity")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColType")}</th>
                  <th className="px-3 py-2">{t("figures.outagesColZone")}</th>
                </tr>
              </thead>
              <tbody>
                {displayed.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-neutral-500">
                      {t("figures.outagesNoFilterResults")}
                    </td>
                  </tr>
                ) : (
                  displayed.map((ev) => (
                    <tr
                      key={ev.mrid}
                      className="border-b border-neutral-100 dark:border-neutral-800/80 hover:bg-neutral-50/80 dark:hover:bg-neutral-900/50"
                    >
                      <td className="px-3 py-2 align-top text-neutral-900 dark:text-neutral-100">
                        {ev.production_resource_name || "–"}
                      </td>
                      <td className="px-3 py-2 align-top font-mono text-[11px] text-neutral-600 dark:text-neutral-400 break-all max-w-[10rem]">
                        {ev.production_resource_id || "–"}
                      </td>
                      <td className="px-3 py-2 align-top text-xs text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                        {fmtRange(ev)}
                      </td>
                      <td className="px-3 py-2 align-top text-xs">{fmtMw(ev.avail_qty)}</td>
                      <td className="px-3 py-2 align-top text-xs">{fmtMw(ev.nominal_power)}</td>
                      <td className="px-3 py-2 align-top text-xs text-neutral-600 dark:text-neutral-400">
                        {ev.plant_type || "–"}
                      </td>
                      <td className="px-3 py-2 align-top text-xs text-neutral-600 dark:text-neutral-400">
                        {ev.biddingzone_domain || "–"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
