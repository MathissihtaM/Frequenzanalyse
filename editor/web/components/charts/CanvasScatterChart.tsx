"use client";

import { useEffect, useId, useRef } from "react";
import { useLocale } from "@/lib/i18n/locale-context";
import { chartWheelZoomFactor } from "@/lib/chart-zoom";
import ChartZoomControls from "./ChartZoomControls";
import { chartInteractionLabels } from "@/lib/chart-interaction-labels";
import { selectScatterViewport, zoomScatterViewport, type ScatterDomain } from "@/lib/scatter-viewport";
import { scatterRenderer } from "@/lib/chart-renderer-policy";
import { createWebGlScatter, type WebGlScatter } from "@/lib/webgl-scatter";
import { registerChartVectorExporter } from "@/lib/chart-vector-export";
import { createVectorChartSvg, type VectorChartModel } from "@/lib/vector-chart-svg";

type Point = { x: number; y: number; t?: number };
type Props = {
  points: readonly Point[];
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  xLabel: string;
  yLabel: string;
  xColor?: string;
  yColor?: string;
  fitLines?: readonly (readonly { x: number; y: number }[])[];
  fitDashed?: boolean;
  formatValue?: (value: number) => string;
  formatTime?: (time: number) => string;
  height?: number | "fill";
  resetKey?: string;
};

const defaultFormat = (v: number) => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 }).format(v);

/** Canvas scatter keeps every observation; pointer lookup uses a screen-space index. */
export default function CanvasScatterChart({ points, xDomain, yDomain, xLabel, yLabel, xColor, yColor, fitLines, fitDashed, formatValue = defaultFormat, formatTime, height = "fill", resetKey }: Props) {
  const { locale } = useLocale();
  const labels = chartInteractionLabels(locale);
  const clipId = `scatter-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gpuRef = useRef<HTMLCanvasElement>(null);
  const interactionRef = useRef<HTMLDivElement>(null);
  const announcementRef = useRef<HTMLOutputElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<(action: string) => void>(() => {});
  const viewportRef = useRef<{ view: ScatterDomain; key: string } | null>(null);

  useEffect(() => {
    const host = hostRef.current, canvas = canvasRef.current, gpuCanvas = gpuRef.current, interaction = interactionRef.current, tooltip = tooltipRef.current, selection = selectionRef.current;
    if (!host || !canvas || !gpuCanvas || !interaction || !tooltip || !selection) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const full: ScatterDomain = { x: xDomain, y: yDomain };
    const selectionKey = resetKey ?? JSON.stringify([xLabel, yLabel, xDomain, yDomain]);
    let view = viewportRef.current?.key === selectionKey ? zoomScatterViewport(viewportRef.current.view, full, 1) : full;
    const preferred = scatterRenderer(points.length);
    let gpu: WebGlScatter | null = preferred === "webgl" ? createWebGlScatter(gpuCanvas, points, full) : null;
    let model: VectorChartModel | null = null;
    let activeRenderer: "canvas" | "webgl" = preferred === "webgl" && !gpu ? "canvas" : preferred;
    let keyboardIndex = -1;
    let swatch: CanvasRenderingContext2D | null = null, gpuColorKey = "";
    let gpuColor = [99 / 255, 102 / 255, 241 / 255];
    let width = 0, plotWidth = 1, plotHeight = 1, revision = 0, pendingFrame = 0;
    const left = 78, top = 14, bottom = 58, right = 20, cell = 24;
    const bins = new Map<string, { point: Point; x: number; y: number }[]>();
    const projected: { point: Point; x: number; y: number }[] = [];
    const pixelX = (x: number) => left + (x - view.x[0]) / (view.x[1] - view.x[0]) * plotWidth;
    const pixelY = (y: number) => top + (view.y[1] - y) / (view.y[1] - view.y[0]) * plotHeight;
    const dataAt = (x: number, y: number) => ({ x: view.x[0] + (x - left) / plotWidth * (view.x[1] - view.x[0]), y: view.y[1] - (y - top) / plotHeight * (view.y[1] - view.y[0]) });
    const pos = (e: PointerEvent | WheelEvent) => { const r = interaction.getBoundingClientRect(); return { x: Math.max(left, Math.min(left + plotWidth, e.clientX - r.left)), y: Math.max(top, Math.min(top + plotHeight, e.clientY - r.top)) }; };
    const resolveColor = (value: string | undefined, fallback: string) => {
      if (!value) return fallback;
      const match = /^var\((--[^,)]+)(?:,[^)]+)?\)$/.exec(value);
      return match ? getComputedStyle(host).getPropertyValue(match[1]).trim() || fallback : value;
    };
    function draw() {
      if (!host || !canvas || !gpuCanvas || !ctx || !tooltip) return;
      const rect = host.getBoundingClientRect();
      width = rect.width;
      const h = rect.height;
      if (width < 120 || h < 100) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      plotWidth = Math.max(1, width - left - right); plotHeight = Math.max(1, h - top - bottom);
      const style = getComputedStyle(host);
      const ink = style.getPropertyValue("--fg-subtle").trim() || "#737373";
      const grid = style.getPropertyValue("--border-default").trim() || "#d4d4d4";
      const xc = resolveColor(xColor, ink), yc = resolveColor(yColor, "#6366f1");
      activeRenderer = preferred === "webgl" && !gpu ? "canvas" : preferred;
      gpuCanvas.style.display = activeRenderer === "webgl" ? "block" : "none";
      canvas.dataset.chartCanvas = "true";
      model = {
        width, height: h, clipId, plot: { left, top, width: plotWidth, height: plotHeight },
        x: { domain: view.x, label: xLabel, color: xc, format: formatValue },
        axes: [{ id: "y", domain: view.y, label: yLabel, color: yc, format: formatValue }],
        series: [{ label: yLabel, color: yc, axisId: "y", points, kind: "points", opacity: 0.4 }, ...(fitLines ?? []).map((line) => ({ label: yLabel, color: yc, axisId: "y", points: line, kind: "line" as const, dash: fitDashed ? "6 4" : undefined }))],
        foreground: ink, gridColor: grid, background: "transparent",
      };
      ctx.clearRect(0, 0, width, h);
      ctx.font = "11px system-ui"; ctx.lineWidth = 1;
      const xDivisions = Math.max(1, Math.min(5, Math.floor(plotWidth / 90)));
      for (let i = 0; i <= xDivisions; i++) {
        const fraction = i / xDivisions, x = left + fraction * plotWidth;
        ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + plotHeight); ctx.stroke();
        ctx.fillStyle = xc; ctx.textAlign = i === 0 ? "left" : i === xDivisions ? "right" : "center";
        ctx.fillText(formatValue(view.x[0] + fraction * (view.x[1] - view.x[0])), x, top + plotHeight + 20);
      }
      for (let i = 0; i <= 5; i++) {
        const fraction = i / 5, y = top + fraction * plotHeight;
        ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + plotWidth, y); ctx.stroke();
        ctx.fillStyle = yc; ctx.textAlign = "right";
        ctx.fillText(formatValue(view.y[1] - fraction * (view.y[1] - view.y[0])), left - 9, y + 4, left - 15);
      }
      ctx.textAlign = "center"; ctx.fillStyle = xc; ctx.fillText(xLabel, left + plotWidth / 2, h - 12, plotWidth);
      ctx.save(); ctx.translate(15, top + plotHeight / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = yc; ctx.fillText(yLabel, 0, 0, plotHeight); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(left, top, plotWidth, plotHeight); ctx.clip();
      bins.clear(); projected.length = 0; ctx.fillStyle = yc; ctx.globalAlpha = 0.4;
      for (const point of points) {
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < view.x[0] || point.x > view.x[1] || point.y < view.y[0] || point.y > view.y[1]) continue;
        const x = pixelX(point.x), y = pixelY(point.y);
        if (activeRenderer === "canvas") ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
        const bucket = bins.get(key);
        const item = { point, x, y };
        projected.push(item);
        if (bucket) bucket.push(item); else bins.set(key, [item]);
      }
      if (activeRenderer === "webgl" && gpu) {
        gpuCanvas.width = canvas.width; gpuCanvas.height = canvas.height;
        // Computed CSS colours can use any browser colour syntax, not just hex.
        if (gpuColorKey !== yc) {
          if (!swatch) { const probe = document.createElement("canvas"); probe.width = probe.height = 1; swatch = probe.getContext("2d", { willReadFrequently: true }); }
          if (swatch) {
            swatch.clearRect(0, 0, 1, 1); swatch.fillStyle = yc; swatch.fillRect(0, 0, 1, 1);
            const rgba = swatch.getImageData(0, 0, 1, 1).data;
            gpuColor = [rgba[0]! / 255, rgba[1]! / 255, rgba[2]! / 255];
          }
          gpuColorKey = yc;
        }
        gpu.draw(view, { left, bottom, width: plotWidth, height: plotHeight, ratio }, gpuColor);
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = yc; ctx.lineWidth = 2; ctx.setLineDash(fitDashed ? [6, 4] : []);
      for (const line of fitLines ?? []) {
        ctx.beginPath(); let started = false;
        for (const p of line) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { started = false; continue; }
          if (started) ctx.lineTo(pixelX(p.x), pixelY(p.y)); else { ctx.moveTo(pixelX(p.x), pixelY(p.y)); started = true; }
        }
        ctx.stroke();
      }
      ctx.restore(); tooltip.hidden = true;
      viewportRef.current = { view, key: selectionKey };
      host.dataset.chartRenderer = activeRenderer;
      host.dataset.performanceChart = `${activeRenderer}-scatter`;
      if (preferred === "webgl" && !gpu) host.dataset.rendererFallback = "webgl-unavailable"; else delete host.dataset.rendererFallback;
      host.dataset.performanceReady = "true";
      host.dataset.performanceRevision = String(++revision);
      host.dataset.performancePoints = String(points.length);
      host.dataset.zoomXMin = String(view.x[0]); host.dataset.zoomXMax = String(view.x[1]);
      host.dataset.chartMin = String(view.x[0]); host.dataset.chartMax = String(view.x[1]);
    }
    const schedule = () => { if (!pendingFrame) pendingFrame = requestAnimationFrame(() => { pendingFrame = 0; draw(); }); };
    const zoom = (factor: number, anchor?: { x: number; y: number }) => { view = zoomScatterViewport(view, full, factor, anchor); schedule(); };
    actionsRef.current = (action) => { if (action === "reset") { view = full; schedule(); } else zoom(action === "in" ? 0.5 : 2); };
    let drag: { x: number; y: number; id: number } | null = null;
    function move(e: PointerEvent) {
      if (!tooltip || !selection) return;
      const p = pos(e);
      if (drag) {
        selection.hidden = false; selection.style.left = `${Math.min(drag.x, p.x)}px`; selection.style.top = `${Math.min(drag.y, p.y)}px`;
        selection.style.width = `${Math.abs(p.x - drag.x)}px`; selection.style.height = `${Math.abs(p.y - drag.y)}px`; return;
      }
      let best: { point: Point; x: number; y: number } | undefined, distance = 100;
      const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
      for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const item of bins.get(`${x}:${y}`) ?? []) {
        const d = (item.x - p.x) ** 2 + (item.y - p.y) ** 2;
        if (d < distance) { distance = d; best = item; }
      }
      if (!best) { tooltip.hidden = true; return; }
      tooltip.textContent = `${best.point.t !== undefined && formatTime ? formatTime(best.point.t) + "\n" : ""}${xLabel}: ${formatValue(best.point.x)}\n${yLabel}: ${formatValue(best.point.y)}`;
      tooltip.style.left = `${Math.max(0, Math.min(width - 240, p.x + 12))}px`; tooltip.style.top = `${Math.max(top, p.y - 78)}px`; tooltip.hidden = false;
    }
    function down(e: PointerEvent) {
      if (e.button !== 0 || !canvas || !tooltip || !interaction) return;
      const r = interaction.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < left || x > left + plotWidth || y < top || y > top + plotHeight) return;
      drag = { ...pos(e), id: e.pointerId }; interaction.setPointerCapture(e.pointerId); tooltip.hidden = true;
    }
    function up(e: PointerEvent) {
      if (!drag || !canvas || !selection || !interaction) return;
      const p = pos(e);
      if (Math.abs(p.x - drag.x) > 6 && Math.abs(p.y - drag.y) > 6) view = selectScatterViewport(view, dataAt(drag.x, drag.y), dataAt(p.x, p.y)) ?? view;
      if (interaction.hasPointerCapture(drag.id)) interaction.releasePointerCapture(drag.id);
      drag = null; selection.hidden = true; schedule();
    }
    function cancel() { drag = null; if (selection) selection.hidden = true; }
    function wheel(e: WheelEvent) { if (!e.ctrlKey) return; e.preventDefault(); const p = pos(e); zoom(chartWheelZoomFactor(e.deltaY), dataAt(p.x, p.y)); }
    function key(e: KeyboardEvent) {
      if (["+", "=", "-", "_", "Escape", "Home"].includes(e.key)) { e.preventDefault(); actionsRef.current(e.key === "+" || e.key === "=" ? "in" : (e.key === "-" || e.key === "_") ? "out" : "reset"); }
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && projected.length > 0 && tooltip) {
        e.preventDefault(); keyboardIndex = Math.max(0, Math.min(projected.length - 1, keyboardIndex + (e.key === "ArrowLeft" ? -1 : 1)));
        const item = projected[keyboardIndex]!;
        tooltip.textContent = `${item.point.t !== undefined && formatTime ? formatTime(item.point.t) + "\n" : ""}${xLabel}: ${formatValue(item.point.x)}\n${yLabel}: ${formatValue(item.point.y)}`;
        tooltip.style.left = `${Math.max(0, Math.min(width - 240, item.x + 12))}px`; tooltip.style.top = `${Math.max(top, item.y - 78)}px`; tooltip.hidden = false;
        if (announcementRef.current) announcementRef.current.textContent = tooltip.textContent;
      }
    }
    const reset = () => actionsRef.current("reset");
    const leave = () => { if (tooltip) tooltip.hidden = true; };
    interaction.addEventListener("pointermove", move); interaction.addEventListener("pointerdown", down); interaction.addEventListener("pointerup", up); interaction.addEventListener("pointercancel", cancel); interaction.addEventListener("pointerleave", leave); interaction.addEventListener("dblclick", reset); interaction.addEventListener("wheel", wheel, { passive: false }); host.addEventListener("keydown", key);
    const contextLost = (event: Event) => { event.preventDefault(); gpu?.destroy(); gpu = null; schedule(); };
    const contextRestored = () => { gpu = createWebGlScatter(gpuCanvas, points, full); schedule(); };
    gpuCanvas.addEventListener("webglcontextlost", contextLost); gpuCanvas.addEventListener("webglcontextrestored", contextRestored);
    const unregister = registerChartVectorExporter(host, () => model ? createVectorChartSvg(model) : null, () => {
      if (activeRenderer !== "webgl") return canvas;
      const merged = document.createElement("canvas"); merged.width = canvas.width; merged.height = canvas.height;
      const mergedCtx = merged.getContext("2d");
      if (!mergedCtx) return null;
      mergedCtx.drawImage(gpuCanvas, 0, 0); mergedCtx.drawImage(canvas, 0, 0);
      return merged;
    });
    const observer = new ResizeObserver(schedule); observer.observe(host);
    const theme = new MutationObserver(schedule); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    const scheme = window.matchMedia("(prefers-color-scheme: dark)"); scheme.addEventListener("change", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(pendingFrame); observer.disconnect(); theme.disconnect(); scheme.removeEventListener("change", schedule);
      unregister(); gpu?.destroy();
      gpuCanvas.removeEventListener("webglcontextlost", contextLost); gpuCanvas.removeEventListener("webglcontextrestored", contextRestored);
      interaction.removeEventListener("pointermove", move); interaction.removeEventListener("pointerdown", down); interaction.removeEventListener("pointerup", up); interaction.removeEventListener("pointercancel", cancel); interaction.removeEventListener("pointerleave", leave); interaction.removeEventListener("dblclick", reset); interaction.removeEventListener("wheel", wheel); host.removeEventListener("keydown", key); actionsRef.current = () => {};
    };
  }, [points, xDomain, yDomain, xLabel, yLabel, xColor, yColor, fitLines, fitDashed, formatValue, formatTime, resetKey, clipId]);

  return <div className="flex h-full min-h-[320px] min-w-0 flex-col" style={typeof height === "number" ? { height } : undefined}>
    <ChartZoomControls onAction={(action) => actionsRef.current(action)} />
    <div ref={hostRef} tabIndex={0} role="group" aria-label={`${labels.chart}: ${xLabel}, ${yLabel}`} aria-keyshortcuts="+ - ArrowLeft ArrowRight Home Escape" className="relative min-h-[280px] min-w-0 flex-1 outline-offset-2" data-performance-chart="scatter">
      <canvas ref={gpuRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div ref={interactionRef} className="absolute inset-0 touch-none" />
      <div ref={selectionRef} hidden className="pointer-events-none absolute border border-indigo-500 bg-indigo-500/15" />
      <div ref={tooltipRef} hidden className="pointer-events-none absolute z-10 max-w-60 whitespace-pre-line rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--fg-default)] shadow-sm" />
    </div>
    <output ref={announcementRef} className="sr-only" aria-live="polite" />
  </div>;
}
