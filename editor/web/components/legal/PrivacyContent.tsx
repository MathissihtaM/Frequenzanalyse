"use client";

import { useOperations } from "@/lib/i18n/use-operations";
import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { websiteSessionCopy } from "@/lib/legal/website-session-copy";
import { setWebsiteSessionOptOut, subscribeWebsiteSessionPreference, websiteSessionPreference } from "@/lib/website-sessions";
import Link from "next/link";

import LegalDocumentShell, { LegalSection, LegalSubsection } from "@/components/legal/LegalDocumentShell";
import { IMPRESSUM_CONTACT, IMPRESSUM_PROVIDER } from "@/lib/legal/impressum";
import { PRIVACY_LAST_UPDATED } from "@/lib/legal/privacy";
import { SITE_NAME, SITE_URL } from "@/lib/seo/site";

export default function PrivacyContent() {
  const ops = useOperations();
  const t = useTranslations();
  const sessionCopy = websiteSessionCopy[useLocale().locale];
  const preference = useSyncExternalStore(subscribeWebsiteSessionPreference, websiteSessionPreference, () => "loading");
  const { name, street, postalCode, city } = IMPRESSUM_PROVIDER;
  const { email } = IMPRESSUM_CONTACT;

  return (
    <LegalDocumentShell title={ops("copy_a1235efbc18d")} updated={PRIVACY_LAST_UPDATED}>
      <p>{ops("copy_42096c4d3933")}{name}{ops("copy_23bc69d762e7")}{SITE_NAME}{ops("copy_1ac4af7b99a0")}{" "}
        <a
          href={SITE_URL}
          className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
        >
          {SITE_URL.replace(/^https:\/\//, "")}
        </a>
        .
      </p>
      <p>{ops("copy_897f760fc6c5")}{" "}
        <a
          href={`mailto:${email}`}
          className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
        >
          {email}
        </a>{ops("copy_039295ce1162")}{" "}
        <Link href="/impressum" className="text-[var(--fg-strong)] underline-offset-2 hover:underline">{ops("copy_b8a6051923e6")}</Link>
        .
      </p>

      <LegalSection title={ops("copy_472fa494510c")}>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-[var(--fg-strong)]">{ops("copy_3994830672f6")}</strong>{ops("copy_1f3906e4660e")}</li>
          <li>
            <strong className="text-[var(--fg-strong)]">{ops("copy_8082403c7252")}</strong>{ops("copy_f5ddf3853e9c")}</li>
          <li>
            <strong className="text-[var(--fg-strong)]">{ops("copy_1c3b9b5933b0")}</strong>{ops("copy_0c34c2185586")}</li>
          <li>
            <strong className="text-[var(--fg-strong)]">{ops("copy_c372de30f32f")}</strong>{ops("copy_c41ba5848597")}</li>
          <li>
            <strong className="text-[var(--fg-strong)]">{ops("copy_009d51be23f8")}</strong>{ops("copy_164156437ea5")}</li>
        </ul>
      </LegalSection>

      <LegalSection title={ops("copy_ebb2bcce0d2b")}>
        <p>{ops("copy_6688cb1aff5b")}<br />
          {name}
          <br />
          {street}
          <br />
          {postalCode} {city}
          <br />{ops("copy_ef34d93f31a7")}{" "}
          <a
            href={`mailto:${email}`}
            className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
          >
            {email}
          </a>
        </p>
      </LegalSection>

      <LegalSection title={ops("copy_9f822fc948fe")}>
        <LegalSubsection title={ops("copy_c961d51a9168")}>
          <p>{ops("copy_7090b77f24a6")}</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>{ops("copy_69b3714f491b")}</li>
            <li>{ops("copy_b89cb4998b1b")}</li>
            <li>{ops("copy_0ba799e113cc")}</li>
          </ul>
        </LegalSubsection>
        <LegalSubsection title={ops("copy_9701a9bbe93f")}>
          <p>{ops("copy_ce30a6976cd1")}</p>
        </LegalSubsection>
        <LegalSubsection title={ops("copy_66e41905938f")}>
          <p>{ops("copy_ecb3c811930d")}</p>
          <p>{ops("privacyReachStorage")}</p>
          <p>{sessionCopy.hosting}</p>
          <p>{ops("privacyReachObjection")} <a href={`mailto:${email}`} className="text-[var(--fg-strong)] underline-offset-2 hover:underline">{email}</a>.</p>
          <p>{ops("privacyWeeklyViewsConsent")}</p>
        </LegalSubsection>
        <LegalSubsection title={ops("copy_dce41fc385aa")}>
          <p id="analytics">{ops("copy_2876b05207fd")}</p>
          <p>{ops("copy_f45c65721555")}</p>
        </LegalSubsection>
        <LegalSubsection title={ops("copy_c06394e8eef2")}>
          <p>{ops("copy_0b6c4981b039")}</p>
        </LegalSubsection>
        <div id="website-sessions">
          <LegalSubsection title={sessionCopy.title}>
            <p>{sessionCopy.request}</p>
            <p>{sessionCopy.estimate}</p>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1"
                checked={preference !== "enabled" && preference !== "loading"}
                disabled={preference !== "enabled" && preference !== "opted-out"}
                onChange={(event) => setWebsiteSessionOptOut(event.target.checked)}
              />
              {sessionCopy.optOut}
            </label>
            {preference === "browser-blocked" && <p role="status">{sessionCopy.signal}</p>}
            {preference === "storage-blocked" && <p role="status">{sessionCopy.blockedStorage}</p>}
          </LegalSubsection>
        </div>
        <LegalSubsection title="2.7 Umami">
          <p>{sessionCopy.umamiMeasurement}</p>
          <p>{sessionCopy.umamiRetention}</p>
          <p>{sessionCopy.umamiApp}</p>
        </LegalSubsection>
      </LegalSection>

      <LegalSection title={ops("copy_cbd868cd49ac")}>
        <ul className="list-disc space-y-2 pl-5">
          <li>{ops("copy_5006b7bf46b4")}{SITE_NAME}{ops("copy_d2a0301e4ff7")}</li>
          <li>{ops("copy_fd320da1c942")}</li>
          <li>{ops("copy_0ffb7d4ebc86")}</li>
          <li>{ops("copy_6dcb0008be6a")}</li>
        </ul>
      </LegalSection>

      <LegalSection title={ops("copy_699d4b4a7303")}>
        <p>{ops("copy_7c902f6331b6")}{" "}
          <a
            href="https://firebase.google.com/support/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
          >{ops("copy_5b0ce7880219")}</a>
          .
        </p>
        <p>{ops("copy_5179f1603fd7")}</p>
      </LegalSection>

      <LegalSection title={t("feedback.privacyTitle")}>
        <p>{t("feedback.privacyDetails")}</p>
      </LegalSection>

      <LegalSection title={ops("copy_86674799e4ce")}>
        <p>{ops("copy_d5b014929e11")}</p>
        <p>{ops("copy_d929fac277a8")}</p>
      </LegalSection>

      <LegalSection title={ops("copy_c21c2b707b38")}>
        <p>{ops("copy_5e350f624940")}</p>
      </LegalSection>

      <LegalSection title={ops("copy_c244c05a45f8")}>
        <p>{ops("copy_c2751fe133b0")}</p>
      </LegalSection>

      <LegalSection title={ops("copy_e2de8d012487")}>
        <p>{ops("copy_3bcd56d98ff5")}{" "}
          <a
            href={`mailto:${email}`}
            className="text-[var(--fg-strong)] underline-offset-2 hover:underline"
          >
            {email}
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title={ops("copy_929984a37b0d")}>
        <p>{ops("copy_3b02e4b74826")}</p>
      </LegalSection>
    </LegalDocumentShell>
  );
}
