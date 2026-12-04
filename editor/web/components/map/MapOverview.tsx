"use client";

import Link from "next/link";

import { getContentShell } from "@/lib/content-shell/get-content-shell";
import { useLocale } from "@/lib/i18n/locale-context";

/** Crawlable map introduction that remains available after the WebGL map loads. */
export default function MapOverview() {
  const { locale } = useLocale();
  const map = getContentShell(locale).map;
  const relatedLinks = [
    { href: "/statistics/generation/per-plant", label: map.links.perPlant },
    { href: "/statistics/grid", label: map.links.statisticsGrid },
    { href: "/maps/templates/wind-power", label: map.links.windMap },
    { href: "/maps/templates/pv-power", label: map.links.pvMap },
    { href: "/maps/redispatch", label: map.links.redispatch },
  ];

  return (
    <header
      data-grid-map-overview
      className="relative z-20 shrink-0 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 md:px-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-[var(--fg-strong)] md:text-lg">{map.h1}</h1>
          <p className="mt-1 max-w-4xl text-xs leading-relaxed text-[var(--fg-muted)] md:text-sm">
            {map.lead}
          </p>
        </div>
        <details className="group shrink-0 text-sm">
          <summary className="w-fit cursor-pointer rounded-md border border-[var(--border-default)] px-3 py-2 text-xs font-medium text-[var(--fg-strong)] hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-offset-2">
            {map.helpLabel}
          </summary>
          <div className="absolute inset-x-0 top-full max-h-[60dvh] overflow-y-auto overscroll-contain border-b border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-sm leading-relaxed text-[var(--fg-muted)] md:p-6">
            <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
              <section aria-labelledby="grid-map-layers" className="space-y-3">
                <h2 id="grid-map-layers" className="font-semibold text-[var(--fg-strong)]">
                  {map.sections.layers.title}
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  {map.sections.layers.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
                <h2 className="pt-2 font-semibold text-[var(--fg-strong)]">{map.sections.scope.title}</h2>
                <p>{map.sections.scope.body}</p>
                <h2 className="pt-2 font-semibold text-[var(--fg-strong)]">{map.sections.related.title}</h2>
                <ul className="flex flex-wrap gap-x-4 gap-y-2">
                  {relatedLinks.map(({ href, label }) => (
                    <li key={href}><Link href={href} className="underline underline-offset-4">{label}</Link></li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby="grid-map-questions" className="space-y-4">
                <h2 id="grid-map-questions" className="font-semibold text-[var(--fg-strong)]">{map.faqTitle}</h2>
                {map.faq.map(({ question, answer }) => (
                  <div key={question}>
                    <h3 className="font-medium text-[var(--fg-strong)]">{question}</h3>
                    <p className="mt-1">{answer}</p>
                  </div>
                ))}
              </section>
              <section aria-labelledby="grid-map-comparison" className="space-y-2 border-t border-[var(--border-default)] pt-4 lg:col-span-2">
                <h2 id="grid-map-comparison" className="font-semibold text-[var(--fg-strong)]">{map.comparison.title}</h2>
                <p>{map.comparison.openInfraMap}</p>
                <p>{map.comparison.powerMonitor}</p>
                <p>{map.comparison.scope}</p>
                <p className="text-xs">
                  <a href="https://openinframap.org/about" className="underline underline-offset-4">{map.comparison.sourceLabel}</a>
                  {" · "}
                  <a href="https://www.openstreetmap.org/copyright" className="underline underline-offset-4">OpenStreetMap</a>
                  {" · "}
                  <a href="https://www.marktstammdatenregister.de/" className="underline underline-offset-4">MaStR</a>
                  {" · "}
                  <a href="https://transparency.entsoe.eu/" className="underline underline-offset-4">ENTSO-E</a>
                </p>
              </section>
            </div>
          </div>
        </details>
      </div>
      <noscript><p className="mt-2 text-xs text-[var(--fg-muted)]">{map.noscript}</p></noscript>
    </header>
  );
}
