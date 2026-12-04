"use client";
import "@/lib/i18n/ns/figures";

import { useSearchParams } from "next/navigation";

import ProductionOutagesPanel from "@/components/generation/ProductionOutagesPanel";
import { OUTAGE_GENERATION_BLOB_PATH } from "@/lib/entsoe-outages";
import { useTranslations } from "@/lib/i18n/locale-context";

/**
 * Liest optional `q` aus der Suchleiste aus (Deep-Link von der Kraftwerks-/Karten-Kopplung).
 */
export default function OutagesGenerationUnitsShell() {
  const t = useTranslations();
  const qRaw = useSearchParams().get("q");
  const initialSearch =
    typeof qRaw === "string" && qRaw.trim().length >= 2 ? qRaw.trim() : undefined;

  return (
    <ProductionOutagesPanel
      blobPath={OUTAGE_GENERATION_BLOB_PATH}
      loadingMessage={t("figures.outagesGenUnitsLoading")}
      initialSearch={initialSearch}
    />
  );
}
