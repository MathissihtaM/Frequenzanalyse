"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  BFM_SETTINGS_CHANGED_EVENT,
  readBorderFlowsSettings,
  writeBorderFlowsSettings,
  type BorderFlowsSettings,
  type BorderFlowsSettingsPreview,
} from "@/figures/border-flows-config";

function loadDraft(): BorderFlowsSettings {
  return readBorderFlowsSettings();
}

export function useBorderFlowsSettingsDraft(open: boolean) {
  const [draft, setDraft] = useState<BorderFlowsSettings>(loadDraft);

  useEffect(() => {
    if (open) setDraft(loadDraft());
  }, [open]);

  const save = useCallback(() => {
    writeBorderFlowsSettings(draft);
    window.dispatchEvent(new CustomEvent(BFM_SETTINGS_CHANGED_EVENT));
  }, [draft]);

  const settingsPreview = useMemo<BorderFlowsSettingsPreview>(() => draft, [draft]);

  return {
    draft,
    setDraft,
    save,
    settingsPreview,
  };
}

export type BorderFlowsSettingsDraft = ReturnType<typeof useBorderFlowsSettingsDraft>;
