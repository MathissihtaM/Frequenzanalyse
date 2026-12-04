import assert from "node:assert/strict";
import test from "node:test";

import {
  computeExportLayout,
  exportLayoutMargins,
  EXPORT_PADDING_DEFAULT,
  FOOTER_GAP,
  marginsAreEqual,
} from "./svg-export-layout.ts";

test("computeExportLayout — gleicher Außenrand ohne Footer", () => {
  const layout = computeExportLayout({
    chartWidth: 800,
    chartHeight: 400,
    padding: EXPORT_PADDING_DEFAULT,
    footerContentHeight: 0,
  });
  const m = exportLayoutMargins(layout);
  assert.equal(m.top, EXPORT_PADDING_DEFAULT);
  assert.equal(m.left, EXPORT_PADDING_DEFAULT);
  assert.equal(m.right, EXPORT_PADDING_DEFAULT);
  assert.equal(m.bottom, EXPORT_PADDING_DEFAULT);
  assert.ok(marginsAreEqual(m));
});

test("computeExportLayout — gleicher Außenrand mit Footer", () => {
  const layout = computeExportLayout({
    chartWidth: 800,
    chartHeight: 400,
    padding: EXPORT_PADDING_DEFAULT,
    footerContentHeight: 24,
  });
  const m = exportLayoutMargins(layout);
  assert.equal(m.top, EXPORT_PADDING_DEFAULT);
  assert.equal(m.left, EXPORT_PADDING_DEFAULT);
  assert.equal(m.right, EXPORT_PADDING_DEFAULT);
  assert.equal(m.bottom, EXPORT_PADDING_DEFAULT);
  assert.ok(marginsAreEqual(m));
  assert.equal(layout.footerStartY, EXPORT_PADDING_DEFAULT + 400 + FOOTER_GAP);
  assert.equal(layout.totalHeight, EXPORT_PADDING_DEFAULT + 400 + FOOTER_GAP + 24 + EXPORT_PADDING_DEFAULT);
});

test("computeExportLayout — symmetrische Gesamtbreite", () => {
  const layout = computeExportLayout({
    chartWidth: 640,
    chartHeight: 320,
    padding: 28,
    footerContentHeight: 24,
  });
  assert.equal(layout.totalWidth, 640 + 56);
});
