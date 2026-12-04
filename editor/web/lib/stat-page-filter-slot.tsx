"use client";

import { createContext, useContext, type ReactNode } from "react";

type StatPageFilterSlotContextValue = {
  setFilterSlot: (node: ReactNode) => void;
};

export const StatPageFilterSlotContext =
  createContext<StatPageFilterSlotContextValue | null>(null);

export function useStatPageFilterSlot() {
  return useContext(StatPageFilterSlotContext);
}
