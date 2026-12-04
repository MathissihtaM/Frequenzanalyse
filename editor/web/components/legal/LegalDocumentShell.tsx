"use client";

import { localizeGermanDate } from "@/lib/i18n/german-date";
import { useOperations } from "@/lib/i18n/use-operations";
import type { ReactNode } from "react";

import LegalBackToAppLink from "@/components/legal/LegalBackToAppLink";
import LegalFooterLinks from "@/components/legal/LegalFooterLinks";

type LegalDocumentShellProps = {
  title: string;
  updated: string;
  children: ReactNode;
};

export default function LegalDocumentShell({ title, updated, children }: LegalDocumentShellProps) {
  const ops = useOperations();
  return (
    <article className="mx-auto max-w-2xl px-6 py-8 text-[var(--fg-default)]">
      <h1 className="mb-2 text-2xl font-semibold tracking-tight text-[var(--fg-strong)]">{title}</h1>
      <p className="mb-8 text-sm text-[var(--fg-subtle)]">{ops("copy_05ea005b52fd")}{localizeGermanDate(updated)}</p>
      <div className="space-y-6 text-sm leading-relaxed text-[var(--fg-muted)]">{children}</div>
      <footer className="mt-10 space-y-4 border-t border-[var(--border-default)] pt-6">
        <LegalFooterLinks />
        <p>
          <LegalBackToAppLink />
        </p>
      </footer>
    </article>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-[var(--fg-strong)]">{title}</h2>
      {children}
    </section>
  );
}

export function LegalSubsection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-[var(--fg-strong)]">{title}</h3>
      {children}
    </div>
  );
}
