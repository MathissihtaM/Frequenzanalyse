"use client";

import { createElement, useCallback, useEffect, useMemo, useState } from "react";
import type { LegendPayload } from "recharts";

export function useSeriesLegendToggle(
  seriesKeys: readonly string[],
  options?: { labelsByDataKey?: Record<string, string> },
) {
  const labelByDataKey = options?.labelsByDataKey;
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const keysSig = seriesKeys.join("\0");

  useEffect(() => {
    setHiddenKeys(new Set());
  }, [keysSig]);

  const toggleKey = useCallback((dataKey: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(dataKey)) next.delete(dataKey);
      else next.add(dataKey);
      return next;
    });
  }, []);

  const isSeriesHidden = useCallback((dataKey: string) => hiddenKeys.has(dataKey), [hiddenKeys]);

  const onLegendClick = useCallback(
    (entry: LegendPayload) => {
      const key = entry.dataKey;
      if (typeof key === "string" && key) toggleKey(key);
    },
    [toggleKey],
  );

  const legendProps = useMemo(
    () => ({
      wrapperStyle: { fontSize: 12, cursor: "pointer" },
      onClick: onLegendClick,
      formatter: (value: string, entry: LegendPayload) => {
        const key = typeof entry.dataKey === "string" ? entry.dataKey : "";
        const display =
          key && labelByDataKey?.[key] ? labelByDataKey[key] : value;
        const hidden = key ? hiddenKeys.has(key) : false;
        return createElement(
          "span",
          {
            style: {
              color: hidden ? "#a3a3a3" : entry.color,
              opacity: hidden ? 0.45 : 1,
            },
          },
          display,
        );
      },
    }),
    [hiddenKeys, onLegendClick, labelByDataKey],
  );

  return { hiddenKeys, isSeriesHidden, toggleKey, onLegendClick, legendProps };
}
