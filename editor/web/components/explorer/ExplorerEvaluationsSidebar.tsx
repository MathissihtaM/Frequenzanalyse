"use client";
import "@/lib/i18n/ns/explorer";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { deleteLocalExploration, subscribeLocalExplorations, type LocalExploration } from "@/lib/local-explorations";
import { defaultExplorationsForZone } from "@/lib/explorer-defaults";
import { DEFAULT_ZONE as zone } from "@/lib/zone-labels";
import { withoutLocalZoneLabel } from "@/lib/local-exploration-names";
import { localizedDefaultExploration } from "@/lib/i18n/explorer-localize";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useModalFocus } from "@/lib/use-modal-focus";
import { useStatisticsSourceCatalog } from "@/lib/use-statistics-source-catalog";
import { seriesUseSelectableSources } from "@/lib/statistics-source-catalog";

type LibraryItem = { id: string; folder?: string; content: ReactNode };
type Folder = { children: Map<string, Folder>; items: LibraryItem[] };
const newFolder = (): Folder => ({ children: new Map(), items: [] });

function LibraryTree({ items }: { items: LibraryItem[] }) {
  const root = newFolder();
  for (const item of items) {
    let folder = root;
    for (const name of item.folder?.split("/").map(part => part.trim()).filter(Boolean) ?? []) {
      if (!folder.children.has(name)) folder.children.set(name, newFolder());
      folder = folder.children.get(name)!;
    }
    folder.items.push(item);
  }
  return <FolderList folder={root} />;
}

function FolderList({ folder }: { folder: Folder }) {
  return (
    <ul className="space-y-1">
      {[...folder.children].map(([name, child]) => (
        <li key={name}>
          <details>
            <summary className="cursor-pointer rounded px-2 py-1.5 text-sm font-medium hover:bg-[var(--bg-hover)]">{name}</summary>
            <div className="ml-3 border-l border-[var(--border-default)] pl-2"><FolderList folder={child} /></div>
          </details>
        </li>
      ))}
      {folder.items.map(item => <li key={item.id}>{item.content}</li>)}
    </ul>
  );
}

export default function ExplorerEvaluationsSidebar({ mobileOpen, onMobileOpenChange }: {
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations();
  const { locale } = useLocale();
  const { catalog, loaded } = useStatisticsSourceCatalog(zone);
  const search = useSearchParams();

  const [items, setItems] = useState<LocalExploration[]>([]);
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const close = () => onMobileOpenChange(false);
  useModalFocus(ref, mobileOpen, close);
  useEffect(() => subscribeLocalExplorations(setItems), []);

  const templateItems = loaded ? defaultExplorationsForZone(zone)
    .filter(item => seriesUseSelectableSources(item.config.series, catalog))
    .map(item => {
      const template = localizedDefaultExploration(item, locale);
      return {
        id: item.id, folder: item.folder,
        content: <Link className="pm-nav-fav block" title={template.description} onClick={close}
          aria-current={search.get("preset") === item.id ? "page" : undefined}
          href={`/analytics/?preset=${encodeURIComponent(item.id)}`}>{template.name}</Link>,
      };
    }) : [];

  async function remove(item: LocalExploration) {
    if (!window.confirm(`Auswertung „${withoutLocalZoneLabel(item.name)}“ löschen?`)) return;
    try {
      await deleteLocalExploration(item.id);
      if (search.get("exp") === item.id) window.location.replace("/analytics/");
    } catch {
      setError("Die Auswertung konnte nicht gelöscht werden.");
    }
  }

  if (!mobileOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pb-4 pt-[clamp(2rem,24dvh,14rem)]">
      <div className="absolute inset-0 bg-black/40" onClick={close} role="presentation" />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="analytics-library-title"
        className="relative flex max-h-full w-full max-w-5xl flex-col rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-xl">
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--border-default)] px-5 py-3">
          <h2 id="analytics-library-title" className="font-semibold">{t("explorer.evaluations")}</h2>
          <button type="button" onClick={close} aria-label={t("common.close")} className="rounded p-2 hover:bg-[var(--bg-hover)]">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="grid min-h-0 grid-cols-1 gap-6 overflow-y-auto p-5 md:grid-cols-2">
          <section className="min-w-0">
            <h3 className="mb-2 text-sm font-semibold">{t("explorer.templates")}</h3>
            <LibraryTree items={templateItems} />
          </section>
          <section className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t("explorer.myEvaluations")}</h3>
              <Link href="/analytics/" onClick={close} className="pm-nav-fav">{t("explorer.newEvaluation")}</Link>
            </div>
            {error && <p role="alert" className="text-sm">{error}</p>}
            {items.length === 0 && <p className="text-sm text-[var(--fg-subtle)]">{t("explorer.noSavedEvaluations")}</p>}
            <LibraryTree items={items.map(item => ({
              id: item.id, folder: item.folder,
              content: <div className="flex items-center justify-between gap-2">
                <Link href={`/analytics/?exp=${encodeURIComponent(item.id)}`} onClick={close}
                  aria-current={search.get("exp") === item.id ? "page" : undefined}
                  className="pm-nav-fav min-w-0 flex-1">{withoutLocalZoneLabel(item.name)}</Link>
                <button type="button" onClick={() => void remove(item)} aria-label={`${withoutLocalZoneLabel(item.name)} löschen`}
                  title="Auswertung löschen" className="shrink-0 rounded px-2 py-1 text-xs text-[var(--fg-muted)] hover:bg-[var(--bg-hover)]">
                  Löschen
                </button>
              </div>,
            }))} />
          </section>
        </div>
      </div>
    </div>
  );
}


