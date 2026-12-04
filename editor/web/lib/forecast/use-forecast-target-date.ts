"use client";

import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};
const exportDate = () => "";

export function useForecastTargetDate(defaultDate: () => string) {
  const localDefault = useSyncExternalStore(subscribe, defaultDate, exportDate);
  const [chosen, setChosen] = useState<string>();
  return [chosen ?? localDefault, setChosen] as const;
}
