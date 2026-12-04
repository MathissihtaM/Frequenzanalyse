"use client";
import "@/lib/i18n/ns/explorer";
import "@/lib/i18n/ns/statistics";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

import CustomChart from "@/components/explorer/CustomChart";
import ExplorerEvaluationsSidebar from "@/components/explorer/ExplorerEvaluationsSidebar";

import { useTranslations } from "@/lib/i18n/locale-context";
import "@/styles/explorer-app.css";

function CustomChartWithKey({ onOpenEvaluations }: { onOpenEvaluations: () => void }) {
  const searchParams = useSearchParams();
  const exp = searchParams?.get("exp") ?? null;
  const preset = searchParams?.get("preset") ?? null;
  const stat = searchParams?.get("stat") ?? null;
  const shared = searchParams?.get("c") ?? null;
  return <CustomChart key={JSON.stringify([exp, preset, stat, shared])} onOpenEvaluations={onOpenEvaluations} />;
}

export default function ExplorerPageClient() {
  const t = useTranslations();
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);
  return (
    <div className="pm-explorer flex min-h-0 min-w-0 flex-1 flex-col md:flex-row-reverse">
      {/* Saved evaluations and templates: drawer on phones; on desktop the right column is the data picker. */}
      <div className="pm-exp-library">
        <ExplorerEvaluationsSidebar mobileOpen={mobileLibraryOpen} onMobileOpenChange={setMobileLibraryOpen} />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--fg-default)]">
        <Suspense
          fallback={
            <div className="p-4 text-sm text-[var(--fg-subtle)]">{t("explorer.loading")}</div>
          }
        >
          <CustomChartWithKey onOpenEvaluations={() => setMobileLibraryOpen(true)} />
        </Suspense>
      </div>
    </div>
  );
}
