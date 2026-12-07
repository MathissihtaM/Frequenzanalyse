"use client";
import "@/lib/i18n/ns/explorer";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
import type { SavedExplorationConfig } from "@/lib/user-data";
import { measurementRuns } from "@/lib/measurement-runs";

type LibraryItem = { id: string; name: string; folder?: string; description: string; config: SavedExplorationConfig; saved?: LocalExploration };
type Folder = { children: Map<string, Folder>; items: LibraryItem[]; count: number };
const newFolder = (): Folder => ({ children: new Map(), items: [], count: 0 });
const collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
const modes: Record<string,string> = { time: "Zeitreihe", xy: "X–Y", xyz: "X–Y–Z", diurnal: "Tagesprofil", duration: "Dauerlinie" };

function settingsSummary(config: SavedExplorationConfig) {
  const selected = config.measurementRunIds;
  const range = selected?.length === 1 ? measurementRuns.find(run => run.id === selected[0])?.label
    : selected?.length ? `${selected.length} Messreihen` : "Alle Messreihen";
  return [modes[config.plotMode] ?? "Zeitreihe", `${config.series.length} Variablen`, range].filter(Boolean).join(" · ");
}

function LibraryTree({ items, searching, activeId, onOpen, onDelete }: {
  items: LibraryItem[]; searching: boolean; activeId: string | null; onOpen: () => void; onDelete?: (item: LocalExploration) => void;
}) {
  const root = newFolder();
  for (const item of items) {
    let folder = root; folder.count++;
    for (const name of item.folder?.split("/").map(part => part.trim()).filter(Boolean) ?? []) {
      if (!folder.children.has(name)) folder.children.set(name,newFolder());
      folder = folder.children.get(name)!;folder.count++;
    }
    folder.items.push(item);
  }
  function content(folder: Folder, depth = 0) {
    return <ul className="pm-library-tree">
      {[...folder.children].sort(([a],[b]) => collator.compare(a,b)).map(([name,child]) => <li key={name}>
        <details open={searching || depth === 0}>
          <summary className="pm-library-folder"><span className="pm-library-chevron" aria-hidden>›</span><Icon name="folder" size={15}/><span>{name}</span><small>{child.count}</small></summary>
          <div className="pm-library-children">{content(child,depth+1)}</div>
        </details>
      </li>)}
      {folder.items.map(item => <li key={item.id} className="pm-library-row" data-active={activeId === item.id || undefined}>
        <Link href={`/analytics/?${item.saved ? "exp" : "preset"}=${encodeURIComponent(item.id)}`} onClick={onOpen}
          aria-current={activeId === item.id ? "page" : undefined} className="pm-library-link">
          <span className="pm-library-item-name">{item.name}</span>
          <span className="pm-library-item-meta">{settingsSummary(item.config)}</span>
          {item.description && <span className="pm-library-description">{item.description}</span>}
        </Link>
        {item.saved && onDelete && <button type="button" className="pm-library-delete" onClick={() => onDelete(item.saved!)}
          aria-label={`Auswertung „${item.name}“ löschen`} title="Auswertung löschen"><Icon name="trash" size={16}/></button>}
      </li>)}
    </ul>;
  }
  return content(root);
}

export default function ExplorerEvaluationsSidebar({ mobileOpen, onMobileOpenChange }: { mobileOpen: boolean; onMobileOpenChange: (open: boolean) => void }) {
  const t = useTranslations();const { locale } = useLocale();
  const { catalog, loaded } = useStatisticsSourceCatalog(zone);
  const search = useSearchParams();const [items,setItems] = useState<LocalExploration[]>([]);
  const [query,setQuery] = useState("");const [error,setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);const close = () => onMobileOpenChange(false);
  useModalFocus(ref,mobileOpen,close);
  useEffect(() => subscribeLocalExplorations(setItems),[]);
  useEffect(() => { if (!mobileOpen) { setQuery("");setError(""); } },[mobileOpen]);
  const templates: LibraryItem[] = useMemo(() => loaded ? defaultExplorationsForZone(zone)
    .filter(item => seriesUseSelectableSources(item.config.series,catalog)).map(item => {
      const localized = localizedDefaultExploration(item,locale);
      return {id:item.id,name:localized.name,description:localized.description,folder:item.folder,config:item.config};
    }) : [],[loaded,catalog,locale]);
  const own: LibraryItem[] = items.map(item => ({id:item.id,name:withoutLocalZoneLabel(item.name),folder:item.folder,config:item.config,saved:item,
    description:`Gespeichert am ${new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(item.savedAt))}`}));
  const matches = (item: LibraryItem) => `${item.name} ${item.folder ?? ""} ${item.description} ${settingsSummary(item.config)}`.toLocaleLowerCase("de").includes(query.trim().toLocaleLowerCase("de"));
  const shownOwn = own.filter(matches),shownTemplates = templates.filter(matches);
  async function remove(item: LocalExploration) {
    if (!window.confirm(`Auswertung „${withoutLocalZoneLabel(item.name)}“ löschen?`)) return;
    try { await deleteLocalExploration(item.id);if (search.get("exp") === item.id) window.location.replace("/analytics/"); }
    catch {setError("Die Auswertung konnte nicht gelöscht werden.");}
  }
  if (!mobileOpen) return null;
  return <div className="pm-library-overlay">
    <div className="pm-library-backdrop" onClick={close} role="presentation"/>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="analytics-library-title" className="pm-library-dialog">
      <header className="pm-library-header"><div><h2 id="analytics-library-title">Auswertungen öffnen</h2><p>Gespeicherte Auswertungen und Vorlagen</p></div>
        <button type="button" onClick={close} aria-label={t("common.close")} className="pm-library-close"><Icon name="close" size={18}/></button></header>
      <div className="pm-library-search"><Icon name="search" size={17}/><input data-modal-autofocus type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nach Name, Ordner oder Darstellung suchen …" aria-label="Auswertungen suchen"/>
        <span aria-live="polite">{shownOwn.length + shownTemplates.length} Treffer</span></div>
      {error && <p role="alert" className="pm-library-error">{error}</p>}
      <div className="pm-library-columns">
        <section className="pm-library-column"><div className="pm-library-section-head"><h3>Meine Auswertungen <small>{own.length}</small></h3>
          <Link href="/analytics/" onClick={close} className="pm-library-new"><Icon name="plus" size={14}/> Neue Auswertung</Link></div>
          <div className="pm-library-scroll">{shownOwn.length ? <LibraryTree items={shownOwn} searching={!!query.trim()} activeId={search.get("exp")} onOpen={close} onDelete={item => void remove(item)}/>
            : <div className="pm-library-empty"><Icon name="folder" size={24}/><strong>{query ? "Keine passenden Auswertungen" : "Noch keine Auswertungen gespeichert"}</strong><p>{query ? "Suche nach einem anderen Namen oder Ordner." : "Über „Speichern“ im Diagramm legst du eine eigene Auswertung an."}</p></div>}</div>
        </section>
        <section className="pm-library-column"><div className="pm-library-section-head"><h3>Vorlagen <small>{templates.length}</small></h3><span className="pm-library-section-note">Als Ausgangspunkt öffnen</span></div>
          <div className="pm-library-scroll">{shownTemplates.length ? <LibraryTree items={shownTemplates} searching={!!query.trim()} activeId={search.get("preset")} onOpen={close}/>
            : <div className="pm-library-empty"><strong>Keine passenden Vorlagen</strong><p>Suche nach einem anderen Begriff.</p></div>}</div>
        </section>
      </div>
    </div>
  </div>;
}
