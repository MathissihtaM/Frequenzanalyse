"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { CatalogEntry } from "@/lib/data-catalog-types";
import { SOURCE_TABS, groupSources, sourceGroup, type SourceGroupNode, type SourceTab } from "@/lib/source-groups";

const normalized = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Shared navigation for adding a variable and replacing its source. */
export default function SourceBrowser({ entries, locale, labelFor, renderEntry }: {
  entries: readonly CatalogEntry[];
  locale: string;
  labelFor: (entry: CatalogEntry) => string;
  renderEntry: (entry: CatalogEntry) => ReactNode;
}) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => { search.current?.focus(); }, []);
  const [tab, setTab] = useState<SourceTab | "all">("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const matches = useMemo(() => {
    const terms = normalized(query).trim().split(/\s+/).filter(Boolean);
    return entries.filter(entry => {
      const group = sourceGroup(entry);
      const haystack = normalized([labelFor(entry), entry.label, entry.unit, entry.group, ...group.path, SOURCE_TABS.find(t => t.id === group.tab)?.label].join(" "));
      return terms.every(term => haystack.includes(term));
    });
  }, [entries, query, labelFor]);
  const tabs = [{ id: "all" as const, label: "Alle", count: matches.length }, ...SOURCE_TABS.filter(t => entries.some(e => sourceGroup(e).tab === t.id)).map(t => ({ ...t, count: matches.filter(e => sourceGroup(e).tab === t.id).length }))];
  const visible = matches.filter(entry => tab === "all" || sourceGroup(entry).tab === tab);
  const renderGroup = (node: SourceGroupNode, parent: string): ReactNode => {
    const key = `${parent}/${node.label}`;
    const regionId = `${id}-${encodeURIComponent(key)}`;
    const open = expanded[key] ?? Boolean(query.trim());
    return <section key={key} className="source-browser-group">
      <button type="button" className="source-browser-group-toggle" aria-expanded={open} aria-controls={regionId} onClick={() => setExpanded(prev => ({ ...prev, [key]: !open }))}>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span><span>{node.label}</span><span className="source-browser-badge">{node.count}</span>
      </button>
      <div id={regionId} hidden={!open} className={node.children.length ? "source-browser-nested" : "source-browser-entries"}>
        {open && <>
        {node.children.map(child => renderGroup(child, key))}
        {node.entries.map(entry => <div key={entry.id}>{renderEntry(entry)}</div>)}
        </>}
      </div>
    </section>;
  };
  return <div className="source-browser">
    <input ref={search} type="search" className="pm-picker-search" aria-label="Quellen durchsuchen" placeholder="Alle Quellen durchsuchen …" value={query} onChange={event => { setQuery(event.target.value); setTab("all"); setExpanded({}); }} />
    <div role="tablist" aria-label="Quellengruppen" className="source-browser-tabs">
      {tabs.map(item => <button key={item.id} id={`${id}-tab-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} aria-controls={`${id}-panel`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={event => {
        const index = tabs.findIndex(t => t.id === tab);
        const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); setTab(tabs[next]!.id); document.getElementById(`${id}-tab-${tabs[next]!.id}`)?.focus(); }
      }}>{item.label}<span className="source-browser-badge">{item.count}</span></button>)}
    </div>
    <span className="pm-picker-count" role="status">{query.trim() ? `${visible.length} Treffer` : `${visible.length} Quellen`} · insgesamt {entries.length}</span>
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="source-browser-results">
      {visible.length === 0 && <p className="pm-picker-count">Keine passenden Quellen.</p>}
      {tab === "all" ? SOURCE_TABS.map(item => {
        const members = visible.filter(entry => sourceGroup(entry).tab === item.id);
        return members.length ? renderGroup({ label: item.label, count: members.length, entries: [], children: groupSources(members, locale) }, "all") : null;
      }) : groupSources(visible, locale).map(node => renderGroup(node, tab))}
    </div>
  </div>;
}
