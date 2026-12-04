import type { SupportedLocale } from "@/lib/i18n/locales";

const LABELS: Record<SupportedLocale, { svg: string; failed: string }> = {
  de: { svg: "Als SVG exportieren", failed: "SVG-Export fehlgeschlagen." },
  en: { svg: "Export as SVG", failed: "SVG export failed." },
  fr: { svg: "Exporter en SVG", failed: "Échec de l’export SVG." },
  es: { svg: "Exportar como SVG", failed: "Error al exportar SVG." },
  it: { svg: "Esporta come SVG", failed: "Esportazione SVG non riuscita." },
  pl: { svg: "Eksportuj jako SVG", failed: "Eksport SVG nie powiódł się." },
  ro: { svg: "Exportă ca SVG", failed: "Exportul SVG a eșuat." },
  nl: { svg: "Exporteren als SVG", failed: "SVG-export mislukt." },
  pt: { svg: "Exportar como SVG", failed: "Falha ao exportar SVG." },
  el: { svg: "Εξαγωγή ως SVG", failed: "Η εξαγωγή SVG απέτυχε." },
};
export function chartExportLabels(locale: SupportedLocale) { return LABELS[locale]; }
