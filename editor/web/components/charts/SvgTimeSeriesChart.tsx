"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import type { CanvasTimeSeriesProps } from "./CanvasTimeSeriesChart";
import { canvasTimeSeriesData, clampTimeDomain, normalizedTimeDomain, reconcileTimeViewport, zoomTimeDomain, type TimeDomain, type TimeViewport } from "@/lib/canvas-time-series";
import ChartZoomControls from "./ChartZoomControls";
import { chartInteractionLabels } from "@/lib/chart-interaction-labels";
import { useLocale, useFormatLocale } from "@/lib/i18n/locale-context";
import { formatLocalDateTimeShort, formatNumber } from "@/lib/i18n/format";
import { nearestTimeSeriesIndex, svgTimeSeriesModel } from "@/lib/svg-time-series-model";
import { createVectorChartSvg, type VectorChartModel } from "@/lib/vector-chart-svg";
import { registerChartVectorExporter } from "@/lib/chart-vector-export";
import styles from "./CanvasTimeSeriesChart.module.css";

/** Small datasets are real SVG paths; every interaction redraws from original values. */
export default function SvgTimeSeriesChart({ rows, series, axes, domain, resetKey, height = 360, formatTime, formatValue, initialViewport, onViewportChange }: CanvasTimeSeriesProps) {
  const { locale } = useLocale();
  const formatLocale = useFormatLocale();
  const labels = chartInteractionLabels(locale);
  const clipId = `svg-time-${useId().replace(/[^a-z0-9_-]/gi, "")}`;
  const hostRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const announcementRef = useRef<HTMLOutputElement>(null);
  const actionsRef = useRef<(action: string) => void>(() => {});
  const drawRef = useRef<() => void>(() => {});
  const configKey = JSON.stringify({ series, axes });
  const config = useMemo(() => JSON.parse(configKey) as Pick<CanvasTimeSeriesProps, "series" | "axes">, [configKey]);
  const data = useMemo(() => canvasTimeSeriesData(rows, config.series.map((s) => s.key)), [rows, config]);
  const stateRef = useRef({ data, config, domain, resetKey, formatTime, formatValue, formatLocale, onViewportChange });
  const viewportRef = useRef<TimeViewport | null>(initialViewport ? { bounds: normalizedTimeDomain(domain), range: clampTimeDomain(domain, initialViewport), resetKey } : null);
  const domainStart = domain[0], domainEnd = domain[1];

  useEffect(() => {
    stateRef.current = { data, config, domain: [domainStart, domainEnd], resetKey, formatTime, formatValue, formatLocale, onViewportChange };
    viewportRef.current = reconcileTimeViewport(viewportRef.current, [domainStart, domainEnd], resetKey);
    drawRef.current();
  }, [data, config, domainStart, domainEnd, resetKey, formatTime, formatValue, formatLocale, onViewportChange]);

  useEffect(() => {
    const host = hostRef.current, drawing = drawingRef.current, tooltip = tooltipRef.current, selection = selectionRef.current;
    if (!host || !drawing || !tooltip || !selection) return;
    let model: VectorChartModel | null = null;
    let revision = 0, frame = 0, keyboardIndex: number | null = null;
    let drag: { x: number; id: number } | null = null;
    const formatT = (value: number) => stateRef.current.formatTime?.(value) ?? formatLocalDateTimeShort(value, stateRef.current.formatLocale);
    const formatV = (value: number, key: string) => stateRef.current.formatValue?.(value, key) ?? formatNumber(value, { maximumFractionDigits: 2 }, stateRef.current.formatLocale);
    const resolveColor = (color: string | undefined, fallback: string) => {
      if (!color) return fallback;
      const probe = document.createElement("span"); probe.style.color = color; host.append(probe);
      const resolved = getComputedStyle(probe).color; probe.remove();
      return resolved || fallback;
    };
    const view = () => viewportRef.current ?? reconcileTimeViewport(null, stateRef.current.domain, stateRef.current.resetKey);
    function draw() {
      const rect = host!.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const state = stateRef.current, current = view(), computed = getComputedStyle(host!);
      const ink = computed.getPropertyValue("--fg-subtle").trim() || "#737373";
      model = { ...svgTimeSeriesModel({
        data: state.data, domain: current.range, width: Math.max(120, rect.width), height: Math.max(180, rect.height),
        series: state.config.series.map((s) => ({ ...s, color: resolveColor(s.color, ink) })),
        axes: state.config.axes.map((a) => ({ ...a, color: resolveColor(a.color, ink) })),
        foreground: ink, background: resolveColor("var(--bg-surface)", "#ffffff"), gridColor: computed.getPropertyValue("--border-default").trim() || "#d4d4d4",
        formatTime: formatT, formatValue: (value) => formatNumber(value, { maximumSignificantDigits: 5 }, state.formatLocale),
      }), clipId };
      const parsed = new DOMParser().parseFromString(createVectorChartSvg(model), "image/svg+xml");
      const svg = parsed.documentElement;
      svg.setAttribute("data-chart-vector", "true");
      svg.style.width = "100%"; svg.style.height = "100%";
      drawing!.replaceChildren(document.importNode(svg, true));
      host!.dataset.performanceReady = "true";
      host!.dataset.performanceRevision = String(++revision);
      host!.dataset.performancePoints = String(state.data[0].length);
      host!.dataset.chartMin = String(current.range[0]); host!.dataset.chartMax = String(current.range[1]);
      state.onViewportChange?.(current.range);
      tooltip!.hidden = true;
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
    drawRef.current = draw;
    const setDomain = (range: TimeDomain) => {
      const current = view();
      viewportRef.current = { ...current, range: clampTimeDomain(current.bounds, range) };
      tooltip.hidden = true; draw();
    };
    actionsRef.current = (action) => { const current = view(); setDomain(action === "reset" ? current.bounds : zoomTimeDomain(current.bounds, current.range, action === "in" ? 0.5 : 2)); };
    const at = (e: PointerEvent | WheelEvent) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const dataAt = (x: number) => { const p = model!.plot, range = view().range; return range[0] + Math.max(0, Math.min(1, (x - p.left) / p.width)) * (range[1] - range[0]); };
    function showIndex(index: number, x?: number, y?: number) {
      const state = stateRef.current, time = state.data[0][index];
      if (time == null || !model || time < view().range[0] || time > view().range[1]) { tooltip!.hidden = true; return; }
      const heading = document.createElement("strong"); heading.textContent = formatT(time);
      const entries = state.config.series.flatMap((s, i) => {
        if (s.hidden) return [];
        const row = document.createElement("div"); row.className = styles.tooltipRow;
        const dot = document.createElement("span"); dot.className = styles.tooltipDot; dot.style.backgroundColor = s.color;
        const name = document.createElement("span"); name.className = styles.tooltipName; name.textContent = s.label;
        const value = document.createElement("span"); value.className = styles.tooltipValue;
        const raw = state.data[i + 1]?.[index]; value.textContent = raw == null ? "–" : formatV(raw, s.key);
        row.append(dot, name, value); return [row];
      });
      tooltip!.replaceChildren(heading, ...entries); tooltip!.hidden = false;
      const cursor = x ?? model.plot.left + (time - view().range[0]) / (view().range[1] - view().range[0]) * model.plot.width;
      tooltip!.style.left = `${Math.max(0, Math.min(model.width - tooltip!.offsetWidth, cursor > model.width / 2 ? cursor - tooltip!.offsetWidth - 12 : cursor + 12))}px`;
      tooltip!.style.top = `${Math.max(0, Math.min(model.height - tooltip!.offsetHeight, (y ?? 60) - 20))}px`;
      if (announcementRef.current) announcementRef.current.textContent = tooltip!.textContent;
    }
    const move = (e: PointerEvent) => {
      if (!model) return;
      const p = at(e), box = model.plot;
      if (drag) {
        selection.hidden = false; selection.style.left = `${Math.min(drag.x, p.x)}px`; selection.style.top = `${box.top}px`;
        selection.style.width = `${Math.abs(p.x - drag.x)}px`; selection.style.height = `${box.height}px`; return;
      }
      if (p.x < box.left || p.x > box.left + box.width || p.y < box.top || p.y > box.top + box.height) { tooltip.hidden = true; return; }
      showIndex(nearestTimeSeriesIndex(stateRef.current.data[0], dataAt(p.x)), p.x, p.y);
    };
    const down = (e: PointerEvent) => {
      if (!model || e.button !== 0) return;
      const p = at(e), box = model.plot;
      if (p.x < box.left || p.x > box.left + box.width || p.y < box.top || p.y > box.top + box.height) return;
      drag = { x: p.x, id: e.pointerId }; host.setPointerCapture(e.pointerId); tooltip.hidden = true;
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      const p = at(e);
      if (Math.abs(p.x - drag.x) >= 8) setDomain([dataAt(Math.min(p.x, drag.x)), dataAt(Math.max(p.x, drag.x))]);
      if (host.hasPointerCapture(drag.id)) host.releasePointerCapture(drag.id);
      drag = null; selection.hidden = true;
    };
    const cancel = () => { drag = null; selection.hidden = true; };
    const leave = () => { tooltip.hidden = true; };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !model) return;
      e.preventDefault(); const p = at(e), box = model.plot, current = view();
      setDomain(zoomTimeDomain(current.bounds, current.range, Math.exp(Math.max(-1, Math.min(1, e.deltaY * 0.005))), (p.x - box.left) / box.width));
    };
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLButtonElement) return;
      if (["+", "=", "-", "_", "Escape", "Home", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
      if (e.key === "+" || e.key === "=") actionsRef.current("in");
      if (e.key === "-" || e.key === "_") actionsRef.current("out");
      if (e.key === "Escape" || e.key === "Home") actionsRef.current("reset");
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const current = view();
        if (e.shiftKey) { const delta = (current.range[1] - current.range[0]) * (e.key === "ArrowLeft" ? -0.2 : 0.2); setDomain([current.range[0] + delta, current.range[1] + delta]); }
        else {
          const times = stateRef.current.data[0];
          const low = nearestTimeSeriesIndex(times, current.range[0]), high = nearestTimeSeriesIndex(times, current.range[1]);
          keyboardIndex = Math.max(low, Math.min(high, (keyboardIndex ?? Math.floor((low + high) / 2)) + (e.key === "ArrowLeft" ? -1 : 1)));
          showIndex(keyboardIndex);
        }
      }
    };
    const reset = () => actionsRef.current("reset");
    host.addEventListener("pointermove", move); host.addEventListener("pointerdown", down); host.addEventListener("pointerup", up); host.addEventListener("pointercancel", cancel); host.addEventListener("pointerleave", leave); host.addEventListener("wheel", wheel, { passive: false }); host.addEventListener("dblclick", reset); host.addEventListener("keydown", key);
    const resize = new ResizeObserver(schedule); resize.observe(host);
    const theme = new MutationObserver(schedule); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    const media = matchMedia("(prefers-color-scheme: dark)"); media.addEventListener("change", schedule);
    const unregister = registerChartVectorExporter(host, () => model ? createVectorChartSvg(model) : null);
    draw();
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); theme.disconnect(); media.removeEventListener("change", schedule); unregister();
      host.removeEventListener("pointermove", move); host.removeEventListener("pointerdown", down); host.removeEventListener("pointerup", up); host.removeEventListener("pointercancel", cancel); host.removeEventListener("pointerleave", leave); host.removeEventListener("wheel", wheel); host.removeEventListener("dblclick", reset); host.removeEventListener("keydown", key);
      drawing.replaceChildren(); actionsRef.current = () => {}; drawRef.current = () => {};
    };
  }, [height, locale, clipId]);

  return <div className="flex min-h-0 min-w-0 flex-col" style={height === "fill" ? { flex: 1, height: "100%", minHeight: 280 } : { height }}>
    <ChartZoomControls onAction={(action) => actionsRef.current(action)} />
    <div ref={hostRef} className={styles.host} style={{ touchAction: "pan-y" }} tabIndex={0} role="group" aria-label={`${labels.chart}: ${series.map((s) => s.label).join(", ")}`} aria-keyshortcuts="+ - ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home Escape" data-performance-chart="svg-timeseries">
      <div ref={drawingRef} className="absolute inset-0" />
      <div ref={selectionRef} hidden className="pointer-events-none absolute border border-indigo-500 bg-indigo-500/15" />
      <div ref={tooltipRef} className={styles.tooltip} hidden />
    </div>
    <output ref={announcementRef} className="sr-only" aria-live="polite" />
  </div>;
}
