import assert from "node:assert/strict";
import test from "node:test";

import { SUPPORTED_LOCALES } from "./locales";
import { loadMessagesForLocale } from "./messages.generated";
import { operationText, type OperationKey } from "./operations";

test("all site languages provide the hosting and opt-in page count disclosures", async () => {
  const keys: OperationKey[] = [
    "copy_ecb3c811930d",
    "privacyReachStorage",
    "privacyReachObjection",
    "privacyWeeklyViewsConsent",
  ];
  for (const locale of SUPPORTED_LOCALES) {
    const { operations } = await loadMessagesForLocale(locale);
    for (const key of keys) {
      assert.ok(operations[key]?.trim(), `${locale} is missing ${key}`);
      assert.equal(operationText(key, undefined, locale), operations[key]);
    }
    assert.match(operations.copy_ecb3c811930d, /utm_source=google/);
    assert.match(operations.copy_ecb3c811930d, /utm_medium=cpc/);
  }
});
