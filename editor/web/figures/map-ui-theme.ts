import type { PgmWebMapStyleId } from "./power-grid-config";

export type PgmMapUiTheme = "light" | "dark";

/** UI-Farbschema passend zur Basiskarte (nicht Seiten-Dark-Mode). */
export function pgmMapUiTheme(mapStyleId: PgmWebMapStyleId): PgmMapUiTheme {
  switch (mapStyleId) {
    case "dark":
    case "satellite":
    case "hybrid":
      return "dark";
    default:
      return "light";
  }
}

export const PGM_MAP_UI: Record<
  PgmMapUiTheme,
  {
    scheme: string;
    legendBtn: string;
    mapControlBtn: string;
    legendPanel: string;
    legendMuted: string;
    legendBorder: string;
    legendGhost: string;
    searchWrap: string;
    searchInput: string;
    searchDropdown: string;
    searchOsmHeader: string;
    searchOsmItem: string;
    attribution: string;
    attributionLink: string;
    ctrlIcon: string;
    detailPanel: string;
    detailBorder: string;
    detailTitle: string;
    detailMuted: string;
    detailClose: string;
  }
> = {
  light: {
    scheme: "[color-scheme:light]",
    legendBtn:
      "inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--fg-muted)] shadow-[var(--shadow-sm)] backdrop-blur-sm hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    mapControlBtn:
      "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] text-[var(--fg-muted)] shadow-[var(--shadow-sm)] backdrop-blur-sm hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    legendPanel:
      "rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] text-[var(--fg-default)] shadow-[var(--shadow-sm)] backdrop-blur-sm",
    legendMuted: "text-[var(--fg-subtle)]",
    legendBorder: "border-[var(--border-default)]",
    legendGhost: "text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    searchWrap: "[color-scheme:light]",
    searchInput:
      "h-[var(--pm-map-search-height,2.375rem)] w-full rounded border border-[var(--border-input)] bg-[var(--bg-surface)] py-0 pl-7 pr-3 text-sm leading-none text-[var(--fg-default)] shadow-[var(--shadow-sm)] placeholder:text-[var(--fg-faint)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:ring-offset-0",
    searchDropdown:
      "rounded border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]",
    searchOsmHeader: "bg-[var(--bg-surface-muted)] text-[var(--fg-muted)]",
    searchOsmItem: "text-[var(--fg-default)] hover:bg-[var(--bg-hover)] border-[var(--border-default)]",
    attribution: "text-[var(--fg-subtle)]",
    attributionLink: "text-[var(--fg-muted)] hover:text-[var(--fg-strong)]",
    ctrlIcon: "text-[var(--fg-default)] hover:bg-[var(--bg-hover)]",
    detailPanel:
      "rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] pgm-dark:bg-[var(--bg-surface)] text-[var(--fg-default)] shadow-[var(--shadow-sm)]",
    detailBorder: "border-[var(--border-default)]",
    detailTitle: "text-[var(--fg-strong)]",
    detailMuted: "text-[var(--fg-subtle)]",
    detailClose: "text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
  },
  dark: {
    scheme: "[color-scheme:dark]",
    legendBtn:
      "inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_92%,transparent)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--fg-muted)] shadow-[var(--shadow-sm)] backdrop-blur-sm hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    mapControlBtn:
      "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_92%,transparent)] text-[var(--fg-muted)] shadow-[var(--shadow-sm)] backdrop-blur-sm hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    legendPanel:
      "rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] text-[var(--fg-default)] shadow-[var(--shadow-sm)] backdrop-blur-sm",
    legendMuted: "text-[var(--fg-subtle)]",
    legendBorder: "border-[var(--border-default)]",
    legendGhost: "text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
    searchWrap: "[color-scheme:dark]",
    searchInput:
      "h-[var(--pm-map-search-height,2.375rem)] w-full rounded border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] py-0 pl-7 pr-3 text-sm leading-none text-[var(--fg-default)] shadow-[0_0_0_2px_rgba(0,0,0,0.35)] placeholder:text-[var(--fg-faint)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:ring-offset-0",
    searchDropdown:
      "rounded border border-[var(--border-default)] bg-[color-mix(in_srgb,var(--bg-surface)_95%,transparent)] shadow-[0_0_0_2px_rgba(0,0,0,0.35)]",
    searchOsmHeader: "bg-[var(--bg-surface-muted)] text-[var(--fg-muted)]",
    searchOsmItem:
      "text-[var(--fg-default)] hover:bg-[var(--bg-hover)] border-[var(--border-default)]",
    attribution: "text-[var(--fg-subtle)]",
    attributionLink: "text-[var(--fg-muted)] hover:text-[var(--fg-strong)]",
    ctrlIcon: "text-[var(--fg-default)] hover:bg-[var(--bg-hover)]",
    detailPanel:
      "rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--fg-default)] shadow-sm",
    detailBorder: "border-[var(--border-default)]",
    detailTitle: "text-[var(--fg-strong)]",
    detailMuted: "text-[var(--fg-subtle)]",
    detailClose: "text-[var(--fg-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)]",
  },
};
