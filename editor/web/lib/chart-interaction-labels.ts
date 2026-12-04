import type { SupportedLocale } from "@/lib/i18n/locales";

type Labels = { zoomIn: string; zoomOut: string; resetZoom: string; hint: string; chart: string };

const LABELS: Record<SupportedLocale, Labels> = {
  de: { zoomIn: "Vergrößern", zoomOut: "Verkleinern", resetZoom: "Zoom zurücksetzen", hint: "Ziehen zum Zoomen · Strg + Mausrad · Doppelklick zum Zurücksetzen", chart: "Interaktives Diagramm" },
  en: { zoomIn: "Zoom in", zoomOut: "Zoom out", resetZoom: "Reset zoom", hint: "Drag to zoom · Ctrl + wheel · Double-click to reset", chart: "Interactive chart" },
  fr: { zoomIn: "Agrandir", zoomOut: "Réduire", resetZoom: "Réinitialiser le zoom", hint: "Glisser pour zoomer · Ctrl + molette · Double-clic pour réinitialiser", chart: "Graphique interactif" },
  es: { zoomIn: "Acercar", zoomOut: "Alejar", resetZoom: "Restablecer zoom", hint: "Arrastrar para ampliar · Ctrl + rueda · Doble clic para restablecer", chart: "Gráfico interactivo" },
  it: { zoomIn: "Ingrandisci", zoomOut: "Riduci", resetZoom: "Reimposta zoom", hint: "Trascina per ingrandire · Ctrl + rotella · Doppio clic per reimpostare", chart: "Grafico interattivo" },
  pl: { zoomIn: "Przybliż", zoomOut: "Oddal", resetZoom: "Resetuj powiększenie", hint: "Przeciągnij, aby powiększyć · Ctrl + kółko · Kliknij dwukrotnie, aby zresetować", chart: "Interaktywny wykres" },
  ro: { zoomIn: "Mărește", zoomOut: "Micșorează", resetZoom: "Resetează zoomul", hint: "Trage pentru zoom · Ctrl + rotiță · Dublu clic pentru resetare", chart: "Grafic interactiv" },
  nl: { zoomIn: "Inzoomen", zoomOut: "Uitzoomen", resetZoom: "Zoom herstellen", hint: "Slepen om te zoomen · Ctrl + muiswiel · Dubbelklik om te herstellen", chart: "Interactieve grafiek" },
  pt: { zoomIn: "Ampliar", zoomOut: "Reduzir", resetZoom: "Repor zoom", hint: "Arrastar para ampliar · Ctrl + roda · Duplo clique para repor", chart: "Gráfico interativo" },
  el: { zoomIn: "Μεγέθυνση", zoomOut: "Σμίκρυνση", resetZoom: "Επαναφορά ζουμ", hint: "Σύρετε για ζουμ · Ctrl + τροχός · Διπλό κλικ για επαναφορά", chart: "Διαδραστικό γράφημα" },
};

export function chartInteractionLabels(locale: SupportedLocale): Labels {
  return LABELS[locale];
}
