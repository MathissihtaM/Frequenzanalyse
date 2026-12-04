"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import LegalDocumentShell, { LegalSection } from "@/components/legal/LegalDocumentShell";
import { getFirebaseApp, getFirebaseAuth } from "@/lib/firebase";
import { useLocale } from "@/lib/i18n/locale-context";
import { ACCOUNT_DELETION_CSS, mountAccountDeletion } from "@/lib/legal/account-deletion";
import { ACCOUNT_DELETION_LAST_UPDATED, accountDeletionCopy } from "@/lib/legal/account-deletion-copy";

const linkClass = "text-[var(--fg-strong)] underline-offset-2 hover:underline";

export default function AccountDeletionContent() {
  const copy = accountDeletionCopy[useLocale().locale];
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const app = getFirebaseApp();
    if (!panel.current || !auth || !app) return;
    const { projectId = "", storageBucket = "" } = app.options;
    return mountAccountDeletion(panel.current, auth, copy, { projectId, storageBucket });
  }, [copy]);

  return (
    <LegalDocumentShell title={copy.title} updated={ACCOUNT_DELETION_LAST_UPDATED}>
      <style>{ACCOUNT_DELETION_CSS}</style>
      <p>{copy.intro}</p>

      <LegalSection title={copy.webTitle}>
        <p>{copy.webNote}</p>
        <div ref={panel} />
      </LegalSection>

      <LegalSection title={copy.appTitle}>
        <ol className="list-decimal space-y-2 pl-5">
          {copy.appSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p>{copy.appNote}</p>
      </LegalSection>

      <LegalSection title={copy.dataTitle}>
        <ul className="list-disc space-y-2 pl-5">
          {copy.dataItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </LegalSection>

      <LegalSection title={copy.keptTitle}>
        <p>
          {copy.keptText}{" "}
          <Link href="/privacy" className={linkClass}>
            {copy.privacyLink}
          </Link>
          .
        </p>
      </LegalSection>
    </LegalDocumentShell>
  );
}
