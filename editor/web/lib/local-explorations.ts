import { withPvDaytime } from "./pv-daytime";
import { containsRetiredOperator, migrateSavedEvaluation, stripRetiredOperators } from "./retired-operators.mjs";
import type { SavedExploration, SavedExplorationConfig } from "./user-data";

export type LocalExploration = SavedExploration & { folder?: string; pvDaytimeReviewed?: boolean };

const prefix = "powermonitor:analytics:local:";
const syncKey = "powermonitor:analytics:repo-sync-v1";
const changeEvent = "pm-local-explorations-changed";
const endpoint = "/api/local-evaluations";
let initialSync: Promise<void> | null = null;

function localItems(): LocalExploration[] {
  const entries: LocalExploration[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) {
      const saved = loadLocalExploration(key.slice(prefix.length));
      if (saved) entries.push(saved);
    }
  }
  return entries;
}

async function updateRepository(body: object) {
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error("Die Auswertung konnte nicht im Projekt gespeichert werden.");
}

async function syncRepository() {
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error("Die Projekt-Auswertungen konnten nicht geladen werden.");
  const remote = await response.json() as LocalExploration[];
  if (!Array.isArray(remote)) throw new Error("Ungültige Projekt-Auswertungen");
  for (let index = 0; index < remote.length; index++) {
    if (containsRetiredOperator(remote[index])) {
      remote[index] = migrateSavedEvaluation(remote[index]!);
      await updateRepository({ action: "save", item: remote[index] });
    }
  }
  const byId = new Map(remote.map(item => [item.id, item]));
  if (!localStorage.getItem(syncKey)) {
    for (const item of localItems()) {
      const existing = byId.get(item.id);
      if (!existing || item.savedAt > existing.savedAt) {
        await updateRepository({ action: "save", item });
        byId.set(item.id, item);
      }
    }
  }
  for (const item of localItems()) localStorage.removeItem(prefix + item.id);
  for (const item of byId.values()) localStorage.setItem(prefix + item.id, JSON.stringify(item));
  localStorage.setItem(syncKey, "1");
  window.dispatchEvent(new Event(changeEvent));
}

function ensureSynced() {
  return initialSync ??= syncRepository();
}

export function waitForLocalExplorations() {
  return ensureSynced();
}

export function loadLocalExploration(id: string): LocalExploration | null {
  const raw = localStorage.getItem(prefix + id);
  if (!raw) return null;
  const original = JSON.parse(raw) as LocalExploration;
  const saved = migrateSavedEvaluation(original);
  if (saved !== original) localStorage.setItem(prefix + id, JSON.stringify(saved));
  return saved.pvDaytimeReviewed ? saved : { ...saved, config: withPvDaytime(saved.config) };
}

export async function saveLocalExploration(name: string, config: SavedExplorationConfig, existingId?: string, folder = "") {
  config = stripRetiredOperators(config);
  await ensureSynced();
  const id = existingId?.startsWith("local-") ? existingId : "local-" + crypto.randomUUID();
  const saved = { id, name, config, pvDaytimeReviewed: true, folder: folder.split("/").map(part => part.trim()).filter(Boolean).join("/"), savedAt: new Date().toISOString() };
  await updateRepository({ action: "save", item: saved });
  localStorage.setItem(prefix + id, JSON.stringify(saved));
  window.dispatchEvent(new Event(changeEvent));
  return saved;
}

export async function deleteLocalExploration(id: string) {
  await ensureSynced();
  await updateRepository({ action: "delete", id });
  localStorage.removeItem(prefix + id);
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeLocalExplorations(update: (items: LocalExploration[]) => void) {
  const refresh = () => {
    update(localItems().sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  };
  refresh();
  void ensureSynced().catch(error => console.error(error));
  window.addEventListener(changeEvent, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(changeEvent, refresh);
    window.removeEventListener("storage", refresh);
  };
}
