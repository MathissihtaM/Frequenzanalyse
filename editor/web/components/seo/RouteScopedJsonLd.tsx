import RouteScopedJsonLdClient from "@/components/seo/RouteScopedJsonLdClient";
import { DEFAULT_UI_LOCALE } from "@/lib/design-tokens";
import { pageJsonLd } from "@/lib/seo/page-json-ld";
import { DEFAULT_ZONE } from "@/lib/zone-labels";

type RouteScopedJsonLdProps = {
  path: string;
  title: string;
  description: string;
  section?: string;
  index?: boolean;
  canonicalPath?: string;
};

/**
 * Rendert das Seiten-JSON-LD nur, wenn die aktuell aufgerufene Route exakt diesem
 * Layout-Segment entspricht. Next.js-Layouts verschachteln sich pro
 * Routensegment (z. B. `/statistics` → `/statistics/market` →
 * `/statistics/market/electricity-price`); ohne diese Prüfung würde jede
 * Ebene ihr eigenes WebPage/Breadcrumb-JSON-LD ausliefern und so bis
 * zu drei sich überlappende Schema.org-Blöcke pro Seite erzeugen.
 * The English/default-zone copy is computed at build time; the browser only
 * loads the SEO catalogue when another language or zone is shown.
 */
export default function RouteScopedJsonLd({
  path,
  title,
  description,
  section,
  index = true,
  canonicalPath,
}: RouteScopedJsonLdProps) {
  if (!index || (canonicalPath && canonicalPath !== path)) return null;
  const page = { path, title, description, section };
  return <RouteScopedJsonLdClient page={page} initialJson={pageJsonLd(page, DEFAULT_UI_LOCALE, DEFAULT_ZONE)} />;
}
