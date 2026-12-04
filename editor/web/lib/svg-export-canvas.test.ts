import assert from "node:assert/strict";
import test from "node:test";
import { chartExportBackground, exportSvgsAsPng } from "./svg-export";

test("transparent chart wrappers inherit the painted background in PNG exports", (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "getComputedStyle");
  t.after(() => { if (previous) Object.defineProperty(globalThis, "getComputedStyle", previous); else Reflect.deleteProperty(globalThis, "getComputedStyle"); });
  const background = { color: "rgb(23, 23, 23)", parentElement: null };
  const wrapper = { color: "rgba(0, 0, 0, 0)", parentElement: background };
  Object.defineProperty(globalThis, "getComputedStyle", { configurable: true, value: (element: { color: string }) => ({ backgroundColor: element.color }) });
  assert.equal(chartExportBackground(wrapper as unknown as HTMLElement), "rgb(23, 23, 23)");
  assert.equal(chartExportBackground({ color: "transparent", parentElement: null } as unknown as HTMLElement), "#ffffff");
});

test("an unreadable Canvas snapshot fails without downloading an empty PNG", async (t) => {
  const globals = ["document", "Image", "XMLSerializer"] as const;
  const original = globals.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  t.after(() => {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  let downloads = 0;
  Object.defineProperty(globalThis, "document", { configurable: true, value: {
    createElement(tag: string) {
      if (tag === "a") { downloads++; throw Error("No download should be attempted"); }
      assert.equal(tag, "canvas");
      return { getContext: () => ({}) };
    },
  } });
  Object.defineProperty(globalThis, "Image", { configurable: true, value: class {
    onerror: (() => void) | null = null;
    set src(_value: string) { queueMicrotask(() => this.onerror?.()); }
  } });
  Object.defineProperty(globalThis, "XMLSerializer", { configurable: true, value: class {
    serializeToString() { return '<svg xmlns="http://www.w3.org/2000/svg"/>'; }
  } });
  const snapshot = {
    hasAttribute: (key: string) => key === "data-chart-canvas-snapshot",
    getAttribute: (key: string) => key === "width" ? "600" : "320",
    cloneNode: () => ({ setAttribute() {} }),
  } as unknown as SVGSVGElement;
  const result = await exportSvgsAsPng([snapshot], "should-not-download.png", {
    typography: { legendFontSize: 12, legendDotSize: 8, legendDotGap: 8, legendGapX: 24, legendGapY: 8, brandingFontSize: 12, brandingLogoHeight: 12, brandingInnerGap: 8 },
  });
  assert.equal(result, false);
  assert.equal(downloads, 0);
});
