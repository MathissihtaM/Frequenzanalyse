import { withPvDaytime } from "./pv-daytime";
import type { SavedExploration, SavedExplorationConfig } from "./user-data";

export type LocalExploration = SavedExploration & { folder?: string; pvDaytimeReviewed?: boolean };

const prefix = "powermonitor:analytics:local:";
const changeEvent = "pm-local-explorations-changed";

export function loadLocalExploration(id: string): LocalExploration | null {
  const raw = localStorage.getItem(prefix + id);
  if (!raw) return null;
  const saved = JSON.parse(raw) as LocalExploration;
  return saved.pvDaytimeReviewed ? saved : { ...saved, config: withPvDaytime(saved.config) };
}

export function saveLocalExploration(name: string, config: SavedExplorationConfig, existingId?: string, folder = "") {
  const id = existingId?.startsWith("local-") ? existingId : "local-" + crypto.randomUUID();
  const saved = { id, name, config, pvDaytimeReviewed: true, folder: folder.split("/").map(part => part.trim()).filter(Boolean).join("/"), savedAt: new Date().toISOString() };
  localStorage.setItem(prefix + id, JSON.stringify(saved));
  window.dispatchEvent(new Event(changeEvent));
  return saved;
}

export function deleteLocalExploration(id: string) {
  localStorage.removeItem(prefix + id);
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeLocalExplorations(update: (items: LocalExploration[]) => void) {
  const refresh = () => {
    const entries: LocalExploration[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) {
        const saved = loadLocalExploration(key.slice(prefix.length));
        if (saved) entries.push(saved);
      }
    }
    update(entries.sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  };
  refresh();
  window.addEventListener(changeEvent, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(changeEvent, refresh);
    window.removeEventListener("storage", refresh);
  };
}
