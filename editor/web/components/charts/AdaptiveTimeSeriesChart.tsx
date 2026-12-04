"use client";

import dynamic from "next/dynamic";
import type { CanvasTimeSeriesProps } from "./CanvasTimeSeriesChart";

const CanvasTimeSeriesChart = dynamic(() => import("./CanvasTimeSeriesChart"));

/** Time series always use Canvas; vector output is generated separately at export. */
export default function AdaptiveTimeSeriesChart(props: CanvasTimeSeriesProps) {
  return <CanvasTimeSeriesChart {...props} />;
}
