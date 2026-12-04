"use client";

import { useSyncExternalStore, type SetStateAction } from "react";

const WIDTH_KEY = "power-monitor-sidebar-width-px";
const HIDDEN_KEY = "power-monitor-sidebar-hidden";
const CHANGE = "power-monitor-sidebar-preferences";
export const DEFAULT_SIDEBAR_WIDTH_PX = 224;
export const MIN_SIDEBAR_WIDTH_PX = 180;
export const MAX_SIDEBAR_WIDTH_PX = 560;

export function clampSidebarWidthPx(width: number) {
  if (!Number.isFinite(width)) return DEFAULT_SIDEBAR_WIDTH_PX;
  return Math.min(MAX_SIDEBAR_WIDTH_PX, Math.max(MIN_SIDEBAR_WIDTH_PX, Math.round(width)));
}

let memoryWidth = DEFAULT_SIDEBAR_WIDTH_PX;
let memoryHidden = false;
let widthWriteFailed = false;
let hiddenWriteFailed = false;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE, onChange);
  };
}

function widthSnapshot() {
  if (widthWriteFailed) return memoryWidth;
  try {
    const raw = window.localStorage.getItem(WIDTH_KEY);
    const value = raw == null ? NaN : Number(raw);
    return Number.isFinite(value) ? clampSidebarWidthPx(value) : DEFAULT_SIDEBAR_WIDTH_PX;
  } catch { return memoryWidth; }
}

function hiddenSnapshot() {
  if (hiddenWriteFailed) return memoryHidden;
  try { return window.localStorage.getItem(HIDDEN_KEY) === "1"; }
  catch { return memoryHidden; }
}

function setWidth(action: SetStateAction<number>) {
  memoryWidth = clampSidebarWidthPx(typeof action === "function" ? action(widthSnapshot()) : action);
  try { window.localStorage.setItem(WIDTH_KEY, String(memoryWidth)); widthWriteFailed = false; }
  catch { widthWriteFailed = true; }
  window.dispatchEvent(new Event(CHANGE));
}

function setHidden(action: SetStateAction<boolean>) {
  memoryHidden = typeof action === "function" ? action(hiddenSnapshot()) : action;
  try { window.localStorage.setItem(HIDDEN_KEY, memoryHidden ? "1" : "0"); hiddenWriteFailed = false; }
  catch { hiddenWriteFailed = true; }
  window.dispatchEvent(new Event(CHANGE));
}

/** SSR keeps a stable default; hydration reads preferences without overwriting saved choices. */
export function useSidebarPreferences() {
  const width = useSyncExternalStore(subscribe, widthSnapshot, () => DEFAULT_SIDEBAR_WIDTH_PX);
  const collapsed = useSyncExternalStore(subscribe, hiddenSnapshot, () => false);
  return { width, collapsed, setWidth, setCollapsed: setHidden };
}
