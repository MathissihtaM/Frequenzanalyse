"use client";

import Link from "next/link";

import { useTranslations } from "@/lib/i18n/locale-context";

export default function LegalBackToAppLink() {
  const t = useTranslations();
  return (
    <Link
      href="/dashboard"
      className="text-sm font-medium text-[var(--fg-strong)] underline-offset-2 hover:underline"
    >
      {t("legal.backToApp")}
    </Link>
  );
}
