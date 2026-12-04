"use client";

import { useLocale } from "@/lib/i18n/locale-context";
import { operationText, type OperationKey } from "@/lib/i18n/operations";
import type { TranslationParams } from "@/lib/i18n/messages.generated";

export function useOperations() {
  const { locale } = useLocale();
  return (key: OperationKey, params?: TranslationParams) => operationText(key, params, locale);
}
