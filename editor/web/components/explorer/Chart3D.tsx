"use client";
import { plotNumberFormat } from "@/lib/explorer-number-format";
import "@/lib/i18n/ns/explorer";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import type { Camera, Data, Layout, PlotRelayoutEvent } from "plotly.js";

import ChartZoomControls from "@/components/charts/ChartZoomControls";
import { chartWheelZoomFactor, type ChartZoomAction } from "@/lib/chart-zoom";
import { explorerSurfaceColorscale } from "@/lib/explorer-theme";
import { useTranslations } from "@/lib/i18n/locale-context";
import type { SurfaceGrid, XYZPoint } from "@/lib/explorer-xyz";

const Plot = dynamic(() => import("react-plotly.js"), { ssr: false });

// Plotly emits this flattened scene key, but its relayout type omits it.
type CameraRelayoutEvent = Readonly<PlotRelayoutEvent> & {
  "scene.camera"?: Partial<Camera>;
};

type Props = {
  grid: SurfaceGrid;
  /** Originale (x,y,z)-Stützpunkte; werden als Scatter3D-Wolke über die Fläche gelegt. */
  points?: readonly XYZPoint[];
  xLabel: string;
  yLabel: string;
  zLabel: string;
  xAxisColor?: string;
  yAxisColor?: string;
  zAxisColor?: string;
  /** Feste Achsenbereiche — Ausgleichsfläche wird an den sichtbaren Plot-Rahmen geclippt. */
  axisRanges?: {
    x: [number, number];
    y: [number, number];
    z: [number, number];
  };
  /**
   * Container-Höhe. Zahl = feste Pixel; `"fill"` = nimmt die Höhe des Parent-Containers
   * (Parent muss flex-Layout mit definierter Höhe bereitstellen).
   */
  height?: number | "fill";
};

function subscribeDarkMode(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useIsDarkMode() {
  return useSyncExternalStore(subscribeDarkMode, () => window.matchMedia("(prefers-color-scheme: dark)").matches, () => false);
}

export default function Chart3D({
  grid,
  points,
  xLabel,
  yLabel,
  zLabel,
  xAxisColor,
  yAxisColor,
  zAxisColor,
  axisRanges,
  height = 480,
}: Props) {
  const t = useTranslations();
  const dark = useIsDarkMode();
  const interactionRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<Partial<Camera>>({ eye: { x: 1.25, y: 1.25, z: 1.25 } });
  const [camera, setCamera] = useState<Partial<Camera>>({ eye: { x: 1.25, y: 1.25, z: 1.25 } });
  const zoomCamera = (factor: number) => {
    const current = cameraRef.current;
    const eye = { x: current.eye?.x ?? 1.25, y: current.eye?.y ?? 1.25, z: current.eye?.z ?? 1.25 };
    const length = Math.hypot(eye.x, eye.y, eye.z) || 1;
    const scale = Math.max(0.05, Math.min(100, length * factor)) / length;
    const next = { ...current, eye: { x: eye.x * scale, y: eye.y * scale, z: eye.z * scale } };
    cameraRef.current = next; setCamera(next);
  };
  const zoomAction = (action: ChartZoomAction) => {
    if (action === "reset") { const next = { eye: { x: 1.25, y: 1.25, z: 1.25 }, center: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } }; cameraRef.current = next; setCamera(next); }
    else zoomCamera(action === "in" ? Math.SQRT1_2 : Math.SQRT2);
  };

  useEffect(() => {
    const host = interactionRef.current;
    if (!host) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault(); event.stopPropagation(); zoomCamera(Math.sqrt(chartWheelZoomFactor(event.deltaY)));
    };
    host.addEventListener("wheel", wheel, { passive: false, capture: true });
    return () => host.removeEventListener("wheel", wheel, { capture: true });
  });

  const paperBg = dark ? "#171717" : "#ffffff";
  const axisChrome = dark ? "#cbd5e1" : "#334155";
  const xColor = xAxisColor ?? axisChrome;
  const yColor = yAxisColor ?? axisChrome;
  const zColor = zAxisColor ?? axisChrome;
  const gridMuted = dark ? "#3a3a3a" : "#e2e8f0";

  const surfaceTrace = useMemo<Data>(
    () =>
      ({
        type: "surface",
        x: grid.xGrid,
        y: grid.yGrid,
        z: grid.zGrid,
        name: t("explorer.fitSurface"),
        showlegend: false,
        colorscale: explorerSurfaceColorscale(zColor, dark),
        showscale: true,
        colorbar: {
        tickformat: plotNumberFormat,
          title: { text: zLabel, font: { size: 11, color: zColor } },
          thickness: 14,
          len: 0.75,
          tickfont: { size: 10, color: zColor },
        },
        hovertemplate:
          `${xLabel}: %{x:${plotNumberFormat}}<br>${yLabel}: %{y:${plotNumberFormat}}<br>${zLabel}: %{z:${plotNumberFormat}}<extra></extra>`,
      }) as Data,
    [grid, zColor, dark, zLabel, xLabel, yLabel, t],
  );

  const pointsTrace = useMemo<Data | null>(() => {
    if (!points || points.length === 0) return null;
    return {
      type: "scatter3d",
      mode: "markers",
      x: points.map((p) => p.x),
      y: points.map((p) => p.y),
      z: points.map((p) => p.z),
      name: t("explorer.supportPoints", { count: points.length }),
      showlegend: false,
      marker: {
        size: 2.5,
        color: zColor,
        opacity: 0.8,
        line: { color: paperBg, width: 0.4 },
      },
      hovertemplate:
        `${xLabel}: %{x:${plotNumberFormat}}<br>${yLabel}: %{y:${plotNumberFormat}}<br>${zLabel}: %{z:${plotNumberFormat}}<extra></extra>`,
    } as Data;
  }, [points, zColor, paperBg, xLabel, yLabel, zLabel, t]);

  const data = useMemo<Data[]>(
    () => (pointsTrace ? [surfaceTrace, pointsTrace] : [surfaceTrace]),
    [surfaceTrace, pointsTrace],
  );

  const layout: Partial<Layout> = {
    paper_bgcolor: paperBg,
    plot_bgcolor: paperBg,
    margin: { l: 0, r: 0, t: 0, b: 0 },
    scene: {
      camera,
      xaxis: {
        tickformat: plotNumberFormat,
        title: { text: xLabel, font: { size: 11, color: xColor } },
        tickfont: { size: 10, color: xColor },
        linecolor: xColor,
        tickcolor: xColor,
        gridcolor: gridMuted,
        zerolinecolor: gridMuted,
        backgroundcolor: paperBg,
        ...(axisRanges ? { range: axisRanges.x } : {}),
      },
      yaxis: {
        tickformat: plotNumberFormat,
        title: { text: yLabel, font: { size: 11, color: yColor } },
        tickfont: { size: 10, color: yColor },
        linecolor: yColor,
        tickcolor: yColor,
        gridcolor: gridMuted,
        zerolinecolor: gridMuted,
        backgroundcolor: paperBg,
        ...(axisRanges ? { range: axisRanges.y } : {}),
      },
      zaxis: {
        tickformat: plotNumberFormat,
        title: { text: zLabel, font: { size: 11, color: zColor } },
        tickfont: { size: 10, color: zColor },
        linecolor: zColor,
        tickcolor: zColor,
        gridcolor: gridMuted,
        zerolinecolor: gridMuted,
        backgroundcolor: paperBg,
        ...(axisRanges ? { range: axisRanges.z } : {}),
      },
    },
    autosize: true,
    showlegend: false,
  };

  const containerClass =
    height === "fill" ? "flex h-full min-h-0 w-full flex-col" : "flex w-full flex-col";
  const containerStyle =
    height === "fill" ? undefined : { height };

  return (
    <div className={containerClass} style={containerStyle}>
      <ChartZoomControls onAction={zoomAction} hint={false} />
      <div ref={interactionRef} className="min-h-0 flex-1" tabIndex={0} data-performance-chart="webgl-3d"
        onKeyDown={(event) => {
          if (["+", "=", "-", "_", "Home", "Escape"].includes(event.key)) {
            event.preventDefault(); zoomAction(event.key === "+" || event.key === "=" ? "in" : event.key === "-" || event.key === "_" ? "out" : "reset");
          }
        }}
        onDoubleClickCapture={(event) => { event.stopPropagation(); zoomAction("reset"); }}
        >
      <Plot
        data={data}
        layout={layout}
        config={{
          responsive: true,
          displayModeBar: false,
          scrollZoom: false,
          doubleClick: false,
          displaylogo: false,
        }}
        style={{ width: "100%", height: "100%" }}
        onRelayout={(event: CameraRelayoutEvent) => {
          const next = event["scene.camera"];
          if (next) cameraRef.current = next;
        }}
        useResizeHandler
      />
      </div>
    </div>
  );
}
