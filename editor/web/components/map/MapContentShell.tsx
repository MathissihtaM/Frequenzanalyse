"use client";

import Link from "next/link";

import { getContentShell } from "@/lib/content-shell/get-content-shell";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { useLocale } from "@/lib/i18n/locale-context";

const SHELL_ATTR = "data-map-content-shell";
const PLACEHOLDER_ATTR = "data-map-placeholder";

export function mapContentShellSelector(): string {
  return `[${SHELL_ATTR}]`;
}

export function mapPlaceholderSelector(): string {
  return `[${PLACEHOLDER_ATTR}]`;
}

type Props = {
  locale?: SupportedLocale;
};

function MapGridPlaceholder({ label, ariaLabel }: { label: string; ariaLabel: string }) {
  return (
    <div
      {...{ [PLACEHOLDER_ATTR]: "" }}
      className="relative flex min-h-[min(60vh,520px)] flex-1 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800"
      role="img"
      aria-label={ariaLabel}
      aria-busy="true"
    >
      <svg
        viewBox="0 0 240 140"
        className="absolute inset-0 h-full w-full text-neutral-400 opacity-40 dark:text-neutral-500 dark:opacity-30"
        aria-hidden
      >
        <line x1="0" y1="70" x2="240" y2="70" stroke="currentColor" strokeWidth="1" />
        <line x1="60" y1="0" x2="60" y2="140" stroke="currentColor" strokeWidth="1" />
        <line x1="180" y1="0" x2="180" y2="140" stroke="currentColor" strokeWidth="1" />
        <line x1="0" y1="35" x2="240" y2="35" stroke="currentColor" strokeWidth="0.5" />
        <line x1="0" y1="105" x2="240" y2="105" stroke="currentColor" strokeWidth="0.5" />
        <circle cx="60" cy="70" r="4" fill="currentColor" opacity="0.7" />
        <circle cx="120" cy="35" r="3" fill="currentColor" opacity="0.7" />
        <circle cx="180" cy="70" r="4" fill="currentColor" opacity="0.7" />
        <circle cx="120" cy="105" r="3" fill="currentColor" opacity="0.7" />
        <line x1="60" y1="70" x2="120" y2="35" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
        <line x1="120" y1="35" x2="180" y2="70" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
        <line x1="60" y1="70" x2="120" y2="105" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
        <line x1="120" y1="105" x2="180" y2="70" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
      </svg>
      <p className="relative max-w-md px-4 text-center text-sm text-neutral-600 dark:text-neutral-300">
        {label}
      </p>
    </div>
  );
}

/** PR-CWV-3 (P0-1b): initial HTML shell for /map, updated after language selection. */
export default function MapContentShell({ locale: requestedLocale }: Props) {
  const { locale: activeLocale, t } = useLocale();
  const m = getContentShell(requestedLocale ?? activeLocale);
  const map = m.map;

  const relatedLinks = [
    { href: "/statistics/grid", label: map.links.statisticsGrid },
    { href: "/maps/templates", label: map.links.thematicMaps },
    { href: "/maps/redispatch", label: map.links.redispatch },
    { href: "/dashboard", label: map.links.dashboard },
  ] as const;

  return (
    <div {...{ [SHELL_ATTR]: "" }} className="flex min-h-0 flex-1 flex-col" aria-live="polite">
      <div className="shrink-0 space-y-3 border-b border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-neutral-950 md:px-6">
        <h1 className="text-xl font-semibold text-neutral-800 dark:text-neutral-100">{map.h1}</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          {map.lead}
        </p>

        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {map.sections.layers.title}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
          {map.sections.layers.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {map.sections.scope.title}
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          {map.sections.scope.body}
        </p>

        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {map.sections.related.title}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {relatedLinks.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="underline-offset-2 hover:underline">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        <noscript>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {map.noscript}{" "}
            <Link href="/statistics">{t("common.statistics")}</Link>
            {" · "}
            <Link href="/dashboard">{t("common.dashboard")}</Link>
          </p>
        </noscript>
      </div>

      <div className="min-h-0 flex-1 p-4 md:p-6">
        <MapGridPlaceholder label={map.placeholder} ariaLabel={map.placeholderAria} />
      </div>
    </div>
  );
}

export { MapGridPlaceholder };
