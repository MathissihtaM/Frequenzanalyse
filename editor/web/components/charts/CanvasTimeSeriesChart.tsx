"use client";

import { useEffect, useMemo, useRef } from "react";
import type uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { canvasTimeSeriesData, clampTimeDomain, normalizedTimeDomain, reconcileTimeViewport, zoomTimeDomain, type CanvasTimeSeriesRow, type TimeDomain, type TimeViewport } from "@/lib/canvas-time-series";
import { chartWheelZoomFactor } from "@/lib/chart-zoom";
import ChartZoomControls from "./ChartZoomControls";
import { chartInteractionLabels } from "@/lib/chart-interaction-labels";
import { useLocale, useFormatLocale, useTranslations } from "@/lib/i18n/locale-context";
import { formatLocalDateTimeShort, formatNumber } from "@/lib/i18n/format";
import styles from "./CanvasTimeSeriesChart.module.css";
import { svgTimeSeriesModel } from "@/lib/svg-time-series-model";
import { createVectorChartSvg } from "@/lib/vector-chart-svg";
import { registerChartVectorExporter } from "@/lib/chart-vector-export";

export type CanvasTimeSeriesConfig = { key: string; label: string; color: string; axisId?: string; hidden?: boolean };
export type CanvasTimeSeriesAxis = { id: string; label: string; side?: "left" | "right"; color?: string };
export type CanvasTimeSeriesProps = {
  rows: readonly CanvasTimeSeriesRow[];
  series: readonly CanvasTimeSeriesConfig[];
  axes: readonly CanvasTimeSeriesAxis[];
  domain: TimeDomain;
  /** Changes for explicit preset/custom/source choices, never for background refreshes. */
  resetKey: string;
  height?: number | "fill";
  formatTime?: (ms: number) => string;
  formatValue?: (value: number, key: string) => string;
  /** Used when the adaptive renderer changes without an explicit range change. */
  initialViewport?: TimeDomain;
  onViewportChange?: (range: TimeDomain) => void;
};

/** Canvas drawing keeps full-resolution observations available at every zoom level. */
export default function CanvasTimeSeriesChart({ rows, series, axes, domain, resetKey, height = 360, formatTime, formatValue, initialViewport, onViewportChange }: CanvasTimeSeriesProps) {
  const { locale } = useLocale();
  const t = useTranslations();
  const formatLocale = useFormatLocale();
  const labels = chartInteractionLabels(locale);
  const hostRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const announcementRef = useRef<HTMLOutputElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const actionsRef = useRef<(action: string) => void>(() => {});
  // Callers can construct series/axes inline without rebuilding the canvas on hover or unrelated renders.
  const configKey = JSON.stringify({ series, axes });
  const config = useMemo(() => JSON.parse(configKey) as { series: CanvasTimeSeriesConfig[]; axes: CanvasTimeSeriesAxis[] }, [configKey]);
  const data = useMemo(() => canvasTimeSeriesData(rows, config.series.map((s) => s.key)), [rows, config]);
  const dataRef = useRef(data);
  const pointCounts = useMemo(() => data.map((column) => column.reduce<number>((count, value) => count + (value == null ? 0 : 1), 0)), [data]);
  const pointCountsRef = useRef(pointCounts);
  const domainRef = useRef(domain);
  const resetKeyRef = useRef(resetKey);
  const viewportRef = useRef<TimeViewport | null>(initialViewport ? { bounds: normalizedTimeDomain(domain), range: clampTimeDomain(domain, initialViewport), resetKey } : null);
  const onViewportChangeRef = useRef(onViewportChange);
  const domainStart = domain[0], domainEnd = domain[1];
  const formatRef = useRef({ formatTime, formatValue, formatLocale });

  useEffect(() => {
    dataRef.current = data;
    pointCountsRef.current = pointCounts;
    const next = reconcileTimeViewport(viewportRef.current, [domainStart, domainEnd], resetKey);
    viewportRef.current = next;
    domainRef.current = next.bounds;
    resetKeyRef.current = resetKey;
    const plot = plotRef.current;
    if (plot) {
      plot.batch(() => {
        plot.setData(data);
        plot.setScale("x", { min: next.range[0], max: next.range[1] });
      });
    }
  }, [data, pointCounts, domainStart, domainEnd, resetKey]);

  useEffect(() => { formatRef.current = { formatTime, formatValue, formatLocale }; }, [formatTime, formatValue, formatLocale]);
  useEffect(() => { onViewportChangeRef.current = onViewportChange; }, [onViewportChange]);

  useEffect(() => {
    const host = hostRef.current, tooltip = tooltipRef.current;
    if (!host || !tooltip) return;
    let disposed = false, plot: uPlot | null = null, resize: ResizeObserver | null = null;
    let revision = 0;
    let keyboardIndex: number | null = null;
    let detachEvents = () => {};
    const formatT = (value: number) => formatRef.current.formatTime?.(value) ?? formatLocalDateTimeShort(value, formatRef.current.formatLocale);
    const formatV = (value: number, key: string) => formatRef.current.formatValue?.(value, key) ?? formatNumber(value, { maximumFractionDigits: 2 }, formatRef.current.formatLocale);
    const resolveColor = (color: string | undefined, fallback: string) => {
      if (!color) return fallback;
      const probe = document.createElement("span");
      probe.style.color = color;
      host.appendChild(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved || fallback;
    };
    const unregisterVector = registerChartVectorExporter(host, () => {
      const current = plotRef.current;
      if (!current || current.scales.x.min == null || current.scales.x.max == null) return null;
      const computed = getComputedStyle(host);
      const ink = computed.getPropertyValue("--fg-subtle").trim() || "#737373";
      const ratio = current.ctx.canvas.width / current.width;
      const model = svgTimeSeriesModel({
        data: dataRef.current, series: config.series.map((s) => ({ ...s, color: resolveColor(s.color, ink) })),
        axes: config.axes.map((a) => ({ ...a, color: resolveColor(a.color, ink) })),
        domain: [current.scales.x.min, current.scales.x.max], width: current.width, height: current.height,
        foreground: ink, background: resolveColor("var(--bg-surface)", "#ffffff"), gridColor: computed.getPropertyValue("--border-default").trim() || "#d4d4d4",
        formatTime: formatT, formatValue: (value) => formatNumber(value, { maximumSignificantDigits: 5 }, formatRef.current.formatLocale),
      });
      model.plot = { left: current.bbox.left / ratio, top: current.bbox.top / ratio, width: current.bbox.width / ratio, height: current.bbox.height / ratio };
      model.axes = model.axes.map((axis) => ({ ...axis, domain: normalizedTimeDomain([current.scales[axis.id]?.min ?? 0, current.scales[axis.id]?.max ?? 1]) }));
      return createVectorChartSvg(model);
    });
    const currentDomain = (): TimeDomain => plot ? [plot.scales.x.min!, plot.scales.x.max!] : normalizedTimeDomain(domainRef.current);
    const setDomain = (range: TimeDomain) => {
      if (!plot) return;
      const [min, max] = clampTimeDomain(domainRef.current, range);
      plot.setScale("x", { min, max });
      tooltip.hidden = true;
    };
    actionsRef.current = (action) => {
      if (action === "reset") setDomain(normalizedTimeDomain(domainRef.current));
      else setDomain(zoomTimeDomain(domainRef.current, currentDomain(), action === "in" ? 0.5 : 2));
    };

    void import("uplot").then(({ default: UPlot }) => {
      if (disposed) return;
      const render = (preserveRange?: TimeDomain) => {
        if (disposed) return;
        detachEvents();
        plot?.destroy();
        host.dataset.performanceReady = "false";
        const computed = getComputedStyle(host);
        const ink = computed.getPropertyValue("--fg-subtle").trim() || "#737373";
        const grid = computed.getPropertyValue("--border-default").trim() || "#d4d4d4";
        const width = Math.max(120, host.clientWidth);
        const plotHeight = Math.max(180, host.clientHeight || (typeof height === "number" ? height - 32 : 320));
        const xDomain = normalizedTimeDomain(domainRef.current);
        // Capture this before the constructor's initial draw updates the viewport ref.
        const desiredRange = preserveRange ?? viewportRef.current?.range ?? xDomain;
        const scales: Record<string, uPlot.Scale> = {
          x: { time: false, range: (_u, min, max) => min != null && max != null ? [min, max] : normalizedTimeDomain(domainRef.current) },
        };
        for (const axis of config.axes) scales[axis.id] = { auto: true };
        const tooltipHeader = document.createElement("strong");
        const tooltipRows = config.series.map((s) => {
          const row = document.createElement("div"); row.className = styles.tooltipRow;
          const dot = document.createElement("span"); dot.className = styles.tooltipDot; dot.style.backgroundColor = s.color;
          const name = document.createElement("span"); name.className = styles.tooltipName; name.textContent = s.label;
          const value = document.createElement("span"); value.className = styles.tooltipValue;
          row.append(dot, name, value);
          return { row, value, config: s };
        });
        tooltip.replaceChildren(tooltipHeader, ...tooltipRows.map((row) => row.row));
        plot = new UPlot({
          width, height: plotHeight,
          padding: [8, 12, 0, 6],
          legend: { show: false },
          cursor: { drag: { x: true, y: false, dist: 8 }, points: { show: false } },
          scales,
          series: [
            {},
            ...config.series.map((s): uPlot.Series => ({
              label: s.label, scale: s.axisId ?? config.axes[0]?.id ?? "y", show: !s.hidden,
              stroke: resolveColor(s.color, ink), width: 1.5, spanGaps: false,
              points: { show: (_u, idx) => pointCountsRef.current[idx] === 1, size: 6 },
            })),
          ],
          axes: [
            { scale: "x", stroke: ink, font: "11px system-ui", size: 42, space: 135,
              splits: (u, _axis, min, max) => {
                const count = Math.max(2, Math.floor(u.bbox.width / UPlot.pxRatio / 145));
                return Array.from({ length: count }, (_, i) => min + (max - min) * (i + 0.25) / count);
              },
              values: (_u, values) => values.map(formatT), grid: { stroke: grid, width: 1 }, ticks: { show: false } },
            ...config.axes.map((axis, index): uPlot.Axis => ({
              scale: axis.id, side: axis.side === "right" ? 1 : 3, label: axis.label,
              stroke: resolveColor(axis.color, ink), font: "11px system-ui", labelFont: "11px system-ui", size: 46, labelSize: axis.label ? 15 : 0, gap: 5,
              values: (_u, values) => values.map((value) => formatNumber(value, { maximumSignificantDigits: 5 }, formatRef.current.formatLocale)),
              grid: { show: index === 0, stroke: grid, width: 1 }, ticks: { show: false },
            })),
          ],
          hooks: {
            init: [(u) => { u.ctx.canvas.dataset.chartCanvas = "true"; }],
            draw: [(u) => {
              if (Number.isFinite(u.scales.x.min) && Number.isFinite(u.scales.x.max)) {
                viewportRef.current = { bounds: domainRef.current, range: [u.scales.x.min!, u.scales.x.max!], resetKey: resetKeyRef.current };
                onViewportChangeRef.current?.(viewportRef.current.range);
              }
              host.dataset.performanceReady = "true";
              host.dataset.performanceRevision = String(++revision);
              host.dataset.performancePoints = String(dataRef.current[0].length);
              host.dataset.chartMin = String(u.scales.x.min);
              host.dataset.chartMax = String(u.scales.x.max);
            }],
            setCursor: [(u) => {
              const idx = u.cursor.idx;
              if (idx == null || u.cursor.left == null || u.cursor.left < 0 || u.cursor.top == null || u.cursor.top < 0) { tooltip.hidden = true; return; }
              const time = u.data[0][idx];
              if (time == null) { tooltip.hidden = true; return; }
              tooltipHeader.textContent = formatT(time);
              tooltipRows.forEach(({ row, value, config: s }, i) => {
                row.hidden = Boolean(s.hidden);
                const raw = u.data[i + 1]?.[idx];
                value.textContent = typeof raw === "number" && Number.isFinite(raw) ? formatV(raw, s.key) : "–";
              });
              tooltip.hidden = false;
              const pointer = u.cursor.left + u.bbox.left / UPlot.pxRatio;
              const tipWidth = tooltip.offsetWidth;
              tooltip.style.left = `${Math.max(0, Math.min(width - tipWidth, pointer > width / 2 ? pointer - tipWidth - 12 : pointer + 12))}px`;
              tooltip.style.top = `${Math.max(0, Math.min(plotHeight - tooltip.offsetHeight, u.cursor.top + u.bbox.top / UPlot.pxRatio - 20))}px`;
            }],
          },
        }, dataRef.current, host);
        plotRef.current = plot;
        setDomain(desiredRange);
        const over = plot.over;
        const onWheel = (e: WheelEvent) => {
          if (!e.ctrlKey || !over) return;
          e.preventDefault();
          const rect = over.getBoundingClientRect();
          const anchor = (e.clientX - rect.left) / rect.width;
          setDomain(zoomTimeDomain(domainRef.current, currentDomain(), chartWheelZoomFactor(e.deltaY), anchor));
        };
        const onDoubleClick = () => actionsRef.current("reset");
        const onLeave = () => { tooltip.hidden = true; };
        over?.addEventListener("wheel", onWheel, { passive: false });
        over?.addEventListener("dblclick", onDoubleClick);
        over?.addEventListener("mouseleave", onLeave);
        detachEvents = () => {
          over?.removeEventListener("wheel", onWheel);
          over?.removeEventListener("dblclick", onDoubleClick);
          over?.removeEventListener("mouseleave", onLeave);
        };
      };
      render();
      resize = new ResizeObserver(() => {
        if (plot && host.clientWidth > 0 && host.clientHeight > 0 && (plot.width !== host.clientWidth || plot.height !== host.clientHeight)) {
          plot.setSize({ width: host.clientWidth, height: host.clientHeight });
        }
      });
      resize.observe(host);
      const onKey = (event: KeyboardEvent) => {
        if (event.target instanceof HTMLButtonElement) return;
        if (["+", "=", "-", "_", "Escape", "Home", "ArrowLeft", "ArrowRight"].includes(event.key)) event.preventDefault();
        if (event.key === "+" || event.key === "=") actionsRef.current("in");
        if (event.key === "-" || event.key === "_") actionsRef.current("out");
        if (event.key === "Escape" || event.key === "Home") actionsRef.current("reset");
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          if (event.shiftKey) {
            const current = currentDomain(), delta = (current[1] - current[0]) * (event.key === "ArrowLeft" ? -0.2 : 0.2);
            setDomain([current[0] + delta, current[1] + delta]);
          } else if (plot && dataRef.current[0].length > 0) {
            const view = currentDomain();
            const low = plot.valToIdx(view[0]), high = plot.valToIdx(view[1]);
            const next = (keyboardIndex ?? Math.floor((low + high) / 2)) + (event.key === "ArrowLeft" ? -1 : 1);
            keyboardIndex = Math.max(low, Math.min(high, next));
            const time = dataRef.current[0][keyboardIndex]!;
            plot.setCursor({ left: plot.valToPos(time, "x"), top: 40 });
            if (announcementRef.current) {
              announcementRef.current.textContent = [formatT(time), ...config.series.flatMap((s, i) => {
                if (s.hidden) return [];
                const raw = dataRef.current[i + 1]?.[keyboardIndex!];
                return [`${s.label}: ${typeof raw === "number" ? formatV(raw, s.key) : "–"}`];
              })].join(" · ");
            }
          }
        }
      };
      host.addEventListener("keydown", onKey);
      const observer = new MutationObserver(() => render(currentDomain()));
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
      const media = matchMedia("(prefers-color-scheme: dark)");
      const onTheme = () => render(currentDomain());
      media.addEventListener("change", onTheme);
      // Keep lifetime cleanup separate from the handlers replaced during a theme redraw.
      const lifetimeCleanup = () => { observer.disconnect(); media.removeEventListener("change", onTheme); host.removeEventListener("keydown", onKey); };
      cleanupLifetime = lifetimeCleanup;
    }).catch(() => {
      if (disposed) return;
      host.dataset.performanceError = "chart-load-failed";
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = t("charts.cannotDisplay");
      host.appendChild(message);
    });
    let cleanupLifetime = () => {};
    return () => {
      disposed = true;
      unregisterVector();
      resize?.disconnect();
      cleanupLifetime();
      detachEvents();
      // Legend/locale changes rebuild the renderer but retain the inspected interval.
      if (plot && Number.isFinite(plot.scales.x.min) && Number.isFinite(plot.scales.x.max)) {
        viewportRef.current = { bounds: domainRef.current, range: [plot.scales.x.min!, plot.scales.x.max!], resetKey: resetKeyRef.current };
      }
      plot?.destroy();
      plotRef.current = null;
      actionsRef.current = () => {};
    };
  }, [config, height, locale, t]);

  return <div className="flex min-h-0 min-w-0 flex-col" style={height === "fill" ? { flex: 1, height: "100%", minHeight: 280 } : { height }}>
    <ChartZoomControls onAction={(action) => actionsRef.current(action)} />
    <div ref={hostRef} className={styles.host} tabIndex={0} role="group" aria-label={`${labels.chart}: ${series.map((s) => s.label).join(", ")}`} aria-keyshortcuts="+ - ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home Escape" data-performance-chart="canvas-timeseries">
      <div ref={tooltipRef} className={styles.tooltip} hidden />
    </div>
    <output ref={announcementRef} className="sr-only" aria-live="polite" />
  </div>;
}
