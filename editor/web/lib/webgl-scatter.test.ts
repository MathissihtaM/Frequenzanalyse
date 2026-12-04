import assert from "node:assert/strict";
import test from "node:test";
import { createWebGlScatter, scatterGpuNeedsRebase, scatterGpuPositions } from "./webgl-scatter";

test("GPU coordinates preserve small variations around large data values and omit invalid points", () => {
  const result = scatterGpuPositions([{ x: 1e12, y: -1e10 }, { x: 1e12 + 1, y: -1e10 + 1 }, { x: NaN, y: 0 }], { x: [1e12, 1e12 + 2], y: [-1e10, -1e10 + 2] });
  assert.deepEqual([...result], [0, 0, 0.5, 0.5]);
});
test("unavailable or lost GPU context selects the caller's Canvas fallback", () => {
  assert.equal(createWebGlScatter({ getContext: () => null } as unknown as HTMLCanvasElement, [], { x: [0, 1], y: [0, 1] }), null);
  assert.equal(createWebGlScatter({ getContext: () => { throw Error("disabled"); } } as unknown as HTMLCanvasElement, [], { x: [0, 1], y: [0, 1] }), null);
  assert.equal(createWebGlScatter({ getContext: () => ({ isContextLost: () => true }) } as unknown as HTMLCanvasElement, [], { x: [0, 1], y: [0, 1] }), null);
});

test("deep zoom preserves distinctions that collapse in full-domain Float32 coordinates", () => {
  const full = { x: [0, 1e12] as const, y: [0, 1e12] as const };
  const view = { x: [1e12 - 1, 1e12] as const, y: [1e12 - 1, 1e12] as const };
  const points = [{ x: 1e12 - 0.75, y: 1e12 - 0.75 }, { x: 1e12 - 0.5, y: 1e12 - 0.5 }, { x: 100, y: 100 }];
  assert.equal(scatterGpuNeedsRebase(full, full), false);
  assert.equal(scatterGpuNeedsRebase(full, view), true);
  const fullPositions = scatterGpuPositions(points, full);
  assert.equal(fullPositions[0], fullPositions[2]);
  assert.deepEqual([...scatterGpuPositions(points, view, true)], [0.25, 0.25, 0.5, 0.5]);
});

test("shader compilation failure releases all allocated GPU objects before Canvas fallback", () => {
  const released: unknown[] = [];
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2,
    isContextLost: () => false,
    createShader: (type: number) => ({ type }), createProgram: () => ({ program: true }), createBuffer: () => ({ buffer: true }),
    shaderSource() {}, compileShader() {}, getShaderParameter: () => false,
    deleteShader: (value: unknown) => released.push(value), deleteProgram: (value: unknown) => released.push(value), deleteBuffer: (value: unknown) => released.push(value),
  };
  assert.equal(createWebGlScatter({ getContext: () => gl } as unknown as HTMLCanvasElement, [{ x: 0, y: 0 }], { x: [0, 1], y: [0, 1] }), null);
  assert.equal(released.length, 4);
});
