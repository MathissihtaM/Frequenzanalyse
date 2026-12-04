import type { ScatterDomain } from "./scatter-viewport";

type Point = { x: number; y: number };

/** Normalize before Float32 conversion so large coordinates retain local precision. */
export function scatterGpuPositions(points: readonly Point[], full: ScatterDomain, clipToDomain = false): Float32Array {
  const values: number[] = [];
  const dx = full.x[1] - full.x[0] || 1, dy = full.y[1] - full.y[0] || 1;
  for (const p of points) if (Number.isFinite(p.x) && Number.isFinite(p.y) && (!clipToDomain || (p.x >= full.x[0] && p.x <= full.x[1] && p.y >= full.y[0] && p.y <= full.y[1]))) values.push((p.x - full.x[0]) / dx, (p.y - full.y[0]) / dy);
  return new Float32Array(values);
}

/** Deep zoom rebases in double precision before sending local coordinates to the GPU. */
export function scatterGpuNeedsRebase(full: ScatterDomain, view: ScatterDomain): boolean {
  return (view.x[1] - view.x[0]) / (full.x[1] - full.x[0] || 1) < 1e-3
    || (view.y[1] - view.y[0]) / (full.y[1] - full.y[0] || 1) < 1e-3;
}

export type WebGlScatter = { draw: (view: ScatterDomain, rect: { left: number; bottom: number; width: number; height: number; ratio: number }, color: readonly number[]) => void; destroy: () => void };

/** Tiny WebGL point renderer; a missing/failed/context-lost GPU uses the Canvas path. */
export function createWebGlScatter(canvas: HTMLCanvasElement, points: readonly Point[], full: ScatterDomain): WebGlScatter | null {
  let gl: WebGLRenderingContext | null;
  try { gl = canvas.getContext("webgl", { alpha: true, antialias: false, preserveDrawingBuffer: true }); } catch { return null; }
  if (!gl || gl.isContextLost()) return null;
  const vertex = gl.createShader(gl.VERTEX_SHADER), fragment = gl.createShader(gl.FRAGMENT_SHADER), program = gl.createProgram(), buffer = gl.createBuffer();
  const release = () => { if (vertex) gl.deleteShader(vertex); if (fragment) gl.deleteShader(fragment); if (program) gl.deleteProgram(program); if (buffer) gl.deleteBuffer(buffer); };
  if (!vertex || !fragment || !program || !buffer) { release(); return null; }
  gl.shaderSource(vertex, "attribute vec2 position; uniform vec4 view; uniform float pointSize; void main(){ gl_Position=vec4((position-view.xy)/view.zw*2.0-1.0,0.0,1.0); gl_PointSize=pointSize; }");
  gl.shaderSource(fragment, "precision mediump float; uniform vec4 color; void main(){ gl_FragColor=color; }");
  gl.compileShader(vertex); gl.compileShader(fragment);
  if (!gl.getShaderParameter(vertex, gl.COMPILE_STATUS) || !gl.getShaderParameter(fragment, gl.COMPILE_STATUS)) { release(); return null; }
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { release(); return null; }
  const data = scatterGpuPositions(points, full), location = gl.getAttribLocation(program, "position");
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const dx = full.x[1] - full.x[0] || 1, dy = full.y[1] - full.y[0] || 1;
  const viewUniform = gl.getUniformLocation(program, "view"), colorUniform = gl.getUniformLocation(program, "color"), pointSize = gl.getUniformLocation(program, "pointSize");
  let bufferKey = "full", activeDomain = full, activeCount = data.length / 2;
  return {
    draw(view, rect, color) {
      if (gl.isContextLost()) return;
      gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const x = Math.round(rect.left * rect.ratio), y = Math.round(rect.bottom * rect.ratio), w = Math.round(rect.width * rect.ratio), h = Math.round(rect.height * rect.ratio);
      gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h);
      gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(location); gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
      const deep = scatterGpuNeedsRebase(full, view), nextBufferKey = deep ? `${view.x[0]}:${view.x[1]}:${view.y[0]}:${view.y[1]}` : "full";
      if (nextBufferKey !== bufferKey) {
        const positions = deep ? scatterGpuPositions(points, view, true) : data;
        gl.bufferData(gl.ARRAY_BUFFER, positions, deep ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        activeDomain = deep ? view : full; activeCount = positions.length / 2; bufferKey = nextBufferKey;
      }
      const activeDx = activeDomain === full ? dx : activeDomain.x[1] - activeDomain.x[0] || 1;
      const activeDy = activeDomain === full ? dy : activeDomain.y[1] - activeDomain.y[0] || 1;
      gl.uniform4f(viewUniform, (view.x[0] - activeDomain.x[0]) / activeDx, (view.y[0] - activeDomain.y[0]) / activeDy, (view.x[1] - view.x[0]) / activeDx, (view.y[1] - view.y[0]) / activeDy);
      gl.uniform4f(colorUniform, color[0] ?? 0, color[1] ?? 0, color[2] ?? 0, 0.4); gl.uniform1f(pointSize, 3 * rect.ratio);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, activeCount);
    },
    destroy: release,
  };
}
