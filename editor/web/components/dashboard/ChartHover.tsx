"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import styles from "./DashboardOverviewPanels.module.css";

/**
 * Crosshair + value box over an SVG chart drawn in viewBox units.
 * `count` equal slots span [x0, x1]; `render(i)` returns the box content or null (no data).
 */
export function ChartHover({
  vbWidth,
  x0,
  x1,
  count,
  render,
  children,
  className,
}: {
  vbWidth: number;
  x0: number;
  x1: number;
  count: number;
  render: (index: number) => ReactNode | null;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const onMove = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || count <= 0) return;
    const fraction = (((clientX - box.left) / box.width) * vbWidth - x0) / (x1 - x0);
    setIndex(fraction < 0 || fraction >= 1 ? null : Math.min(count - 1, Math.floor(fraction * count)));
  };
  const content = index != null ? render(index) : null;
  const leftPct = index != null ? ((x0 + ((x1 - x0) * (index + 0.5)) / count) / vbWidth) * 100 : 0;
  return (
    <div
      ref={ref}
      className={`${styles.hoverWrap} ${className ?? ""}`}
      onPointerMove={(e) => onMove(e.clientX)}
      onPointerDown={(e) => onMove(e.clientX)}
      onPointerLeave={() => setIndex(null)}
    >
      {children}
      {content ? (
        <>
          <div className={styles.hoverLine} style={{ left: `${leftPct}%` }} aria-hidden />
          <div className={`${styles.hoverTip} ${leftPct > 60 ? styles.hoverTipLeft : ""}`} style={{ left: `${leftPct}%` }} role="status">
            {content}
          </div>
        </>
      ) : null}
    </div>
  );
}

/**
 * viewBox height that fills the measured box at a fixed viewBox width (for cards stretched by their row).
 * Returns a callback ref for the box and the height in viewBox units.
 */
export function useFillHeight(vbWidth: number, minHeight: number, maxHeight: number): [(node: HTMLDivElement | null) => void, number] {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(minHeight);
  useEffect(() => {
    if (!node) return;
    const update = () => {
      const { width, height: h } = node.getBoundingClientRect();
      if (width > 0 && h > 0) setHeight(Math.max(minHeight, Math.min(maxHeight, Math.round((vbWidth * h) / width))));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, vbWidth, minHeight, maxHeight]);
  return [setNode, height];
}
