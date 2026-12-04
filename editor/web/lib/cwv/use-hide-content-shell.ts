"use client";

import { useLayoutEffect } from "react";

import { dashboardContentShellSelector } from "@/components/dashboard/DashboardContentShell";

/**
 * Hide build-time content shell once client dashboard mounts (PR-CWV-2 hydration coordination).
 * Layout effect: the shell must be gone before the dashboard's first paint, otherwise the
 * dashboard is laid out below it for one frame and then jumps up (counted as layout shift).
 */
export function useHideDashboardContentShell(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return;
    const shell = document.querySelector<HTMLElement>(dashboardContentShellSelector());
    if (shell) {
      shell.hidden = true;
      shell.setAttribute("aria-hidden", "true");
    }
  }, [active]);
}
