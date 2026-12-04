import { useCallback, useState } from "react";

import type { StatChartExportHandle } from "@/lib/stat-chart-export";

/** Verbindet MultiSeriesLineChart-Export mit StatPageHeader / StatPageExportActions. */
export function useStatChartExportBridge() {
  const [exportHandle, setExportHandle] = useState<StatChartExportHandle | null>(null);
  const onExportHandleChange = useCallback((handle: StatChartExportHandle | null) => {
    setExportHandle(handle);
  }, []);
  return { exportHandle, onExportHandleChange };
}
