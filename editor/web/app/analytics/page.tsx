import "@/lib/i18n/ns/explorer";
import { Suspense } from "react";

import ExplorerPageClient from "@/app/analytics/ExplorerPageClient";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { translate } from "@/lib/i18n/translate";

export default function ExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-neutral-500">{translate("explorer.loading", DEFAULT_UI_LOCALE)}</div>
      }
    >
      <ExplorerPageClient />
    </Suspense>
  );
}
