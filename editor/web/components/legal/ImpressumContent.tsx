"use client";

import { useTranslations } from "@/lib/i18n/locale-context";
import { useOperations } from "@/lib/i18n/use-operations";
import LegalDocumentShell, { LegalSection } from "@/components/legal/LegalDocumentShell";
import {
  IMPRESSUM_CONTACT,
  IMPRESSUM_ODR_URL,
  IMPRESSUM_PROVIDER,
} from "@/lib/legal/impressum";

const IMPRESSUM_UPDATED = "31. Mai 2026";

export default function ImpressumContent() {
  const ops = useOperations();
  const t = useTranslations();
  const { name, street, postalCode, city } = IMPRESSUM_PROVIDER;
  const { phone, phoneHref, email } = IMPRESSUM_CONTACT;

  return (
    <LegalDocumentShell title={ops("copy_b8a6051923e6")} updated={IMPRESSUM_UPDATED}>
      <LegalSection title={ops("copy_2069b6e403b3")}>
        <p>
          {name}
          <br />
          {t("legal.providerActivity")}
          <br />
          {street}
          <br />
          {postalCode} {city}
        </p>
      </LegalSection>

      <LegalSection title={ops("copy_325eecf9d301")}>
        <p>{ops("copy_f81858601dd7")}{" "}
          <a href={phoneHref} className="text-[var(--fg-strong)] underline-offset-2 hover:underline">
            {phone}
          </a>
          <br />{ops("copy_ef34d93f31a7")}{" "}
          <a
            href={`mailto:${email}`}
            className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
          >
            {email}
          </a>
        </p>
      </LegalSection>

      <LegalSection title={ops("copy_df2c49dd8f25")}>
        <p>{ops("copy_82a50f92d7dd")}{" "}
          <a
            href={IMPRESSUM_ODR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
          >
            {IMPRESSUM_ODR_URL}
          </a>
          .
          <br />{ops("copy_48ac079c2951")}</p>
      </LegalSection>

      <LegalSection title={ops("copy_7463aeea86da")}>
        <p>{ops("copy_b784862d4aea")}</p>
      </LegalSection>
    </LegalDocumentShell>
  );
}
