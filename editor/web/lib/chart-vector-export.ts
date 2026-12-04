import { escapeSvgText } from "@/lib/vector-chart-svg";
import { chartExportBackground } from "@/lib/chart-background";

type Provider = { svg: () => string | null; raster?: () => HTMLCanvasElement | null };
const providers = new WeakMap<HTMLElement, Provider>();

export function registerChartVectorExporter(element: HTMLElement, svg: () => string | null, raster?: () => HTMLCanvasElement | null): () => void {
  const provider = { svg, raster };
  providers.set(element, provider); element.dataset.vectorChart = "true";
  return () => { if (providers.get(element) === provider) { providers.delete(element); delete element.dataset.vectorChart; } };
}

function registered(container: HTMLElement): { element: HTMLElement; provider: Provider }[] {
  return [container, ...Array.from(container.querySelectorAll<HTMLElement>("[data-vector-chart]"))].flatMap((element) => {
    const provider = providers.get(element); return provider ? [{ element, provider }] : [];
  });
}

export function chartRasterSnapshots(container: HTMLElement): { canvas: HTMLCanvasElement; width: number; height: number }[] {
  return registered(container).flatMap(({ element, provider }) => {
    const canvas = provider.raster?.(); if (!canvas) return [];
    const rect = element.getBoundingClientRect(); return [{ canvas, width: rect.width, height: rect.height }];
  });
}

type VectorExportOptions = { legendItems?: readonly { label: string; color: string; key?: string }[]; hiddenLegendKeys?: ReadonlySet<string>; brandingText?: string };

/** Export actual geometry. Canvas/WebGL providers rebuild SVG from the current data viewport. */
export async function exportChartAsSvg(container: HTMLElement, filename: string, options: VectorExportOptions = {}): Promise<boolean> {
  let source = registered(container).map(({ provider }) => provider.svg()).find(Boolean);
  if (!source) {
    const plot = container.querySelector<HTMLElement>("[data-chart-export-plot]") ?? container;
    const candidates = Array.from(plot.querySelectorAll<SVGSVGElement>("svg")).filter((svg) => {
      const box = svg.getBoundingClientRect(); return box.width > 100 && box.height > 80 && !svg.querySelector("image");
    }).sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height);
    const svg = candidates[0];
    if (!svg) return false;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const originals = [svg, ...Array.from(svg.querySelectorAll("*"))], copies = [clone, ...Array.from(clone.querySelectorAll("*"))];
    originals.forEach((element, index) => {
      const style = getComputedStyle(element), target = copies[index]!;
      for (const key of ["fill", "stroke", "stroke-width", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity", "font-family", "font-size", "font-weight", "text-anchor"]) target.setAttribute(key, style.getPropertyValue(key));
    });
    const rect = svg.getBoundingClientRect(); clone.setAttribute("width", String(rect.width)); clone.setAttribute("height", String(rect.height));
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg"); source = new XMLSerializer().serializeToString(clone);
  }
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  if (parsed.querySelector("parsererror, image")) return false;
  const svg = parsed.documentElement;
  const width = Number.parseFloat(svg.getAttribute("width") || ""), height = Number.parseFloat(svg.getAttribute("height") || "");
  if (!(width > 0 && height > 0)) return false;
  const background = parsed.createElementNS("http://www.w3.org/2000/svg", "rect");
  background.setAttribute("width", "100%"); background.setAttribute("height", "100%");
  background.setAttribute("fill", chartExportBackground(container)); svg.insertBefore(background, svg.firstChild);
  const visibleLegend = (options.legendItems ?? []).filter((item) => !options.hiddenLegendKeys?.has(item.key ?? item.label));
  const footer: string[] = []; let x = 18, y = height + 26;
  for (const item of visibleLegend) {
    const itemWidth = Math.min(width - 36, 22 + Array.from(item.label).length * 7);
    if (x > 18 && x + itemWidth > width - 18) { x = 18; y += 22; }
    footer.push(`<circle cx="${x + 4}" cy="${y - 4}" r="4" fill="${escapeSvgText(item.color)}"/><text x="${x + 15}" y="${y}" font-size="12" fill="#525252">${escapeSvgText(item.label)}</text>`); x += itemWidth + 14;
  }
  if (options.brandingText) { y += visibleLegend.length ? 24 : 0; footer.push(`<text x="${width - 18}" y="${y}" text-anchor="end" font-size="12" fill="#737373">${escapeSvgText(options.brandingText)}</text>`); }
  if (footer.length) {
    const total = y + 14; svg.setAttribute("height", String(total)); svg.setAttribute("viewBox", `0 0 ${width} ${total}`);
    const group = parsed.createElementNS("http://www.w3.org/2000/svg", "g"); group.setAttribute("font-family", "system-ui, sans-serif");
    // Every inserted value is escaped above; the source contains no raster image.
    const fragment = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${footer.join("")}</svg>`, "image/svg+xml");
    for (const child of Array.from(fragment.documentElement.children)) group.appendChild(parsed.importNode(child, true)); svg.appendChild(group);
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
