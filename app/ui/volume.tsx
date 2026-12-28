import {
  useEffect, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { FUNDING_TOLERANCE } from "../retirement-core";
import { commandMarketPath } from "../engine/simulation";
import type { Rail, Theme } from "../retirement-dashboard";
import { Badge } from "./controls";
import { clamp, compactMoney, money, pct, themeInk } from "./format";
import { poolPath } from "./solver";

/* ---- minimal 4x4 helpers: the volume needs a camera, not a matrix library ---- */
function mat4Multiply(a: Float32Array, b: Float32Array) {
  const out = new Float32Array(16);
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      out[column * 4 + row] = a[row] * b[column * 4]
        + a[4 + row] * b[column * 4 + 1]
        + a[8 + row] * b[column * 4 + 2]
        + a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

function mat4Perspective(fovY: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect; out[5] = f; out[10] = (far + near) / (near - far);
  out[11] = -1; out[14] = (2 * far * near) / (near - far);
  return out;
}

function mat4LookAt(eye: number[], centre: number[], up: number[]) {
  const z = [eye[0] - centre[0], eye[1] - centre[1], eye[2] - centre[2]];
  let length = Math.hypot(z[0], z[1], z[2]) || 1;
  z[0] /= length; z[1] /= length; z[2] /= length;
  const x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]];
  length = Math.hypot(x[0], x[1], x[2]) || 1;
  x[0] /= length; x[1] /= length; x[2] /= length;
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const out = new Float32Array(16);
  out[0] = x[0]; out[1] = y[0]; out[2] = z[0];
  out[4] = x[1]; out[5] = y[1]; out[6] = z[1];
  out[8] = x[2]; out[9] = y[2]; out[10] = z[2];
  out[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  out[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  out[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  out[15] = 1;
  return out;
}

function projectPoint(matrix: Float32Array, px: number, py: number, pz: number, width: number, height: number) {
  const w = matrix[3] * px + matrix[7] * py + matrix[11] * pz + matrix[15];
  const x = matrix[0] * px + matrix[4] * py + matrix[8] * pz + matrix[12];
  const y = matrix[1] * px + matrix[5] * py + matrix[9] * pz + matrix[13];
  const safe = Math.abs(w) < 1e-5 ? 1e-5 : w;
  return { x: (x / safe * 0.5 + 0.5) * width, y: (1 - (y / safe * 0.5 + 0.5)) * height, w: safe };
}

type VolumeMetric = "poolA" | "total" | "poolC";
type VolumeTool = "orbit" | "pan" | "slice";
type VolumeFilter = "all" | "survivors" | "failures";

const VOLUME_POINTS = 36;
const VOLUME_VERTEX_SHADER = `attribute vec3 p;attribute vec2 a;uniform mat4 m;uniform float cut;uniform float slab;uniform float vmode;varying float s;varying float d;
void main(){float vis=step(a.y,cut)*step(abs(p.z),slab);if(vmode>0.5){vis*=(vmode<1.5)?a.x:(1.0-a.x);}vec4 q=m*vec4(p,1.0);gl_Position=(vis>0.5)?q:vec4(3.0,3.0,3.0,1.0);d=clamp(q.w/6.0,0.0,1.0);s=a.x;}`;
const VOLUME_FRAGMENT_SHADER = `precision mediump float;varying float s;varying float d;uniform vec3 tint;uniform float useTint;uniform float alpha;
void main(){vec3 c=(useTint>0.5)?tint:mix(vec3(1.0,0.45,0.55),vec3(0.28,0.84,0.63),s);gl_FragColor=vec4(c*mix(1.0,0.4,d),alpha);}`;

function compileVolumeProgram(gl: WebGLRenderingContext) {
  const build = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = build(gl.VERTEX_SHADER, VOLUME_VERTEX_SHADER);
  const fragment = build(gl.FRAGMENT_SHADER, VOLUME_FRAGMENT_SHADER);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

export function ProbabilityVolume({ rail, spend, realReturn, simulationSeed, theme }: {
  rail: Rail;
  spend: number;
  realReturn: number;
  simulationSeed: number;
  theme: Theme;
}) {
  const [metric, setMetric] = useState<VolumeMetric>("poolA");
  const [tool, setTool] = useState<VolumeTool>("orbit");
  const [filter, setFilter] = useState<VolumeFilter>("all");
  const [volatility, setVolatility] = useState(0.12);
  // A phone draws the same geometry on a far smaller GPU budget.
  const [pathCount, setPathCount] = useState(() => (typeof window !== "undefined" && window.innerWidth < 760 ? 1_500 : 6_000));
  const [revealAge, setRevealAge] = useState(95);
  const [slab, setSlab] = useState(1);
  const [slicePosition, setSlicePosition] = useState(0.5);
  const [spinning, setSpinning] = useState(false);
  const [showSpine, setShowSpine] = useState(true);
  const [supported, setSupported] = useState(true);
  const [sliceReadout, setSliceReadout] = useState<{ age: number; p5: number; p50: number; p95: number; failed: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef({ angle: 0.58, elevation: 0.18, radius: 2.42, panX: 0, panY: 0 });
  const glRef = useRef<{ gl: WebGLRenderingContext; program: WebGLProgram; cloud: WebGLBuffer; cloudAttr: WebGLBuffer; spine: WebGLBuffer; spineAttr: WebGLBuffer; spineCount: number; count: number } | null>(null);
  const frameRef = useRef(0);

  /* Every path is a full canonical ledger, so volatility 0 collapses the cloud
     onto the deterministic plan exactly. */
  const simulation = useMemo(() => {
    const paths = pathCount;
    const poolA = new Float32Array(paths * VOLUME_POINTS);
    const poolC = new Float32Array(paths * VOLUME_POINTS);
    const realised = new Float32Array(paths);
    const survived = new Uint8Array(paths);
    for (let run = 0; run < paths; run += 1) {
      const annualReturns = commandMarketPath(rail, realReturn, volatility, simulationSeed, run);
      realised[run] = annualReturns.reduce((sum, value) => sum + value, 0) / annualReturns.length;
      const path = poolPath(rail, spend, realReturn, annualReturns);
      const base = run * VOLUME_POINTS;
      for (let step = 0; step < VOLUME_POINTS; step += 1) {
        poolA[base + step] = path[step]?.poolA ?? 0;
        poolC[base + step] = path[step]?.poolC ?? 0;
      }
      survived[run] = (path[VOLUME_POINTS - 1]?.poolA ?? 0) >= FUNDING_TOLERANCE ? 1 : 0;
    }
    let low = Infinity;
    let high = -Infinity;
    for (let run = 0; run < paths; run += 1) {
      if (realised[run] < low) low = realised[run];
      if (realised[run] > high) high = realised[run];
    }
    let survivors = 0;
    for (let run = 0; run < paths; run += 1) survivors += survived[run];
    // Use identical float coordinates for the line count and the WebGL slab.
    // A zero-volatility sample belongs in the middle at any slab width.
    const depths = realised.map(value => high === low ? 0 : ((value - low) / (high - low)) * 2 - 1);
    return { paths, poolA, poolC, depths, survived, survivors };
  }, [rail, spend, realReturn, volatility, pathCount, simulationSeed]);

  const plotted = useMemo(() => {
    const { paths, poolA, poolC } = simulation;
    if (metric === "poolA") return poolA;
    if (metric === "poolC") return poolC;
    const total = new Float32Array(paths * VOLUME_POINTS);
    for (let i = 0; i < total.length; i += 1) total[i] = poolA[i] + poolC[i];
    return total;
  }, [simulation, metric]);

  const deterministic = useMemo(() => {
    const path = poolPath(rail, spend, realReturn);
    return path.map((row) => metric === "poolA" ? row.poolA : metric === "poolC" ? row.poolC : row.total);
  }, [rail, spend, realReturn, metric]);

  const ceilingValue = useMemo(() => {
    const sample: number[] = [];
    const stride = Math.max(1, Math.floor(simulation.paths / 1_400));
    for (let run = 0; run < simulation.paths; run += stride) {
      for (let step = 0; step < VOLUME_POINTS; step += 2) sample.push(plotted[run * VOLUME_POINTS + step]);
    }
    sample.sort((a, b) => a - b);
    const quantileShare = metric === "poolA" ? 0.985 : 0.95;
    const deterministicPeak = Math.max(...deterministic);
    return Math.max(200_000, deterministicPeak * 1.25, sample[Math.floor(sample.length * quantileShare)] ?? 1_000_000);
  }, [plotted, simulation.paths, metric, deterministic]);

  const percentiles = useMemo(() => {
    const low: number[] = [];
    const mid: number[] = [];
    const high: number[] = [];
    const column: number[] = new Array(simulation.paths);
    for (let step = 0; step < VOLUME_POINTS; step += 1) {
      for (let run = 0; run < simulation.paths; run += 1) column[run] = plotted[run * VOLUME_POINTS + step];
      const ordered = [...column].sort((a, b) => a - b);
      low.push(ordered[Math.floor(ordered.length * 0.05)] ?? 0);
      mid.push(ordered[Math.floor(ordered.length * 0.5)] ?? 0);
      high.push(ordered[Math.floor(ordered.length * 0.95)] ?? 0);
    }
    return { low, mid, high };
  }, [plotted, simulation.paths]);

  const sliceAge = 60 + Math.round(slicePosition * 35);

  useEffect(() => {
    const column: number[] = [];
    const step = clamp(sliceAge - 60, 0, 35);
    let failed = 0;
    for (let run = 0; run < simulation.paths; run += 1) {
      const value = plotted[run * VOLUME_POINTS + step];
      column.push(value);
      if ((simulation.poolA[run * VOLUME_POINTS + step] ?? 0) < FUNDING_TOLERANCE) failed += 1;
    }
    column.sort((a, b) => a - b);
    setSliceReadout({
      age: sliceAge,
      p5: column[Math.floor(column.length * 0.05)] ?? 0,
      p50: column[Math.floor(column.length * 0.5)] ?? 0,
      p95: column[Math.floor(column.length * 0.95)] ?? 0,
      failed: failed / Math.max(1, simulation.paths),
    });
  }, [sliceAge, plotted, simulation]);

  /* ---- geometry ---- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = (canvas.getContext("webgl", { antialias: true, alpha: true }) || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) { setSupported(false); return; }
    const program = compileVolumeProgram(gl);
    if (!program) { setSupported(false); return; }
    const segments = VOLUME_POINTS - 1;
    const positions = new Float32Array(simulation.paths * segments * 6);
    const attributes = new Float32Array(simulation.paths * segments * 4);
    let cursor = 0;
    let attributeCursor = 0;
    for (let run = 0; run < simulation.paths; run += 1) {
      const depth = simulation.depths[run];
      const alive = simulation.survived[run];
      for (let step = 0; step < segments; step += 1) {
        for (let end = 0; end < 2; end += 1) {
          const index = step + end;
          positions[cursor] = (index / segments) * 2 - 1;
          positions[cursor + 1] = clamp(plotted[run * VOLUME_POINTS + index] / ceilingValue, 0, 1.06) * 2 - 1;
          positions[cursor + 2] = depth;
          cursor += 3;
          attributes[attributeCursor] = alive;
          attributes[attributeCursor + 1] = 60 + index;
          attributeCursor += 2;
        }
      }
    }
    const spinePoints = [percentiles.low, percentiles.mid, percentiles.high, deterministic];
    const spinePositions = new Float32Array(spinePoints.length * segments * 6);
    const spineAttributes = new Float32Array(spinePoints.length * segments * 4);
    let spineCursor = 0;
    let spineAttributeCursor = 0;
    spinePoints.forEach((line) => {
      for (let step = 0; step < segments; step += 1) {
        for (let end = 0; end < 2; end += 1) {
          const index = step + end;
          spinePositions[spineCursor] = (index / segments) * 2 - 1;
          spinePositions[spineCursor + 1] = clamp((line[index] ?? 0) / ceilingValue, 0, 1.06) * 2 - 1;
          spinePositions[spineCursor + 2] = 0;
          spineCursor += 3;
          spineAttributes[spineAttributeCursor] = 1;
          spineAttributes[spineAttributeCursor + 1] = 60 + index;
          spineAttributeCursor += 2;
        }
      }
    });
    const cloud = gl.createBuffer();
    const cloudAttr = gl.createBuffer();
    const spine = gl.createBuffer();
    const spineAttr = gl.createBuffer();
    if (!cloud || !cloudAttr || !spine || !spineAttr) { setSupported(false); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, cloud);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudAttr);
    gl.bufferData(gl.ARRAY_BUFFER, attributes, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, spine);
    gl.bufferData(gl.ARRAY_BUFFER, spinePositions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, spineAttr);
    gl.bufferData(gl.ARRAY_BUFFER, spineAttributes, gl.STATIC_DRAW);
    glRef.current = {
      gl, program, cloud, cloudAttr, spine, spineAttr,
      count: simulation.paths * segments * 2,
      spineCount: spinePoints.length * segments * 2,
    };
    setSupported(true);
    return () => {
      gl.deleteBuffer(cloud); gl.deleteBuffer(cloudAttr); gl.deleteBuffer(spine); gl.deleteBuffer(spineAttr);
      gl.deleteProgram(program);
      glRef.current = null;
    };
  }, [simulation, plotted, ceilingValue, percentiles, deterministic]);

  /* ---- draw loop ---- */
  useEffect(() => {
    let active = true;
    const render = () => {
      if (!active) return;
      frameRef.current = requestAnimationFrame(render);
      const state = glRef.current;
      const canvas = canvasRef.current;
      const overlay = overlayRef.current;
      const wrap = wrapRef.current;
      if (!state || !canvas || !overlay || !wrap) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const cssWidth = Math.max(240, wrap.clientWidth);
      const cssHeight = Math.round(clamp(cssWidth * 0.64, 300, 540));
      [canvas, overlay].forEach((target) => {
        if (target.style.width !== `${cssWidth}px`) { target.style.width = `${cssWidth}px`; target.style.height = `${cssHeight}px`; }
        const wantWidth = Math.round(cssWidth * ratio);
        const wantHeight = Math.round(cssHeight * ratio);
        if (target.width !== wantWidth || target.height !== wantHeight) { target.width = wantWidth; target.height = wantHeight; }
      });
      const camera = cameraRef.current;
      if (spinning) camera.angle += 0.0035;
      const { gl, program } = state;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.useProgram(program);
      const eye = [
        Math.sin(camera.angle) * Math.cos(camera.elevation) * camera.radius,
        Math.sin(camera.elevation) * camera.radius + camera.panY,
        Math.cos(camera.angle) * Math.cos(camera.elevation) * camera.radius,
      ];
      const matrix = mat4Multiply(
        mat4Perspective(0.95, canvas.width / Math.max(1, canvas.height), 0.1, 40),
        // The plotted band runs from -1 to about +1.12, so the camera aims a little high.
        mat4LookAt(eye, [camera.panX, camera.panY + 0.07, 0], [0, 1, 0]),
      );
      const uniform = (name: string) => gl.getUniformLocation(program, name);
      gl.uniformMatrix4fv(uniform("m"), false, matrix);
      gl.uniform1f(uniform("cut"), revealAge);
      gl.uniform1f(uniform("slab"), slab);
      gl.uniform1f(uniform("vmode"), filter === "all" ? 0 : filter === "survivors" ? 1 : 2);
      const position = gl.getAttribLocation(program, "p");
      const attribute = gl.getAttribLocation(program, "a");
      gl.enableVertexAttribArray(position);
      gl.enableVertexAttribArray(attribute);

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.uniform1f(uniform("useTint"), 0);
      // Additive blending means brightness is lines per pixel: hold that constant
      // so a phone-sized canvas does not blow out at the same path count.
      const density = (cssWidth * cssHeight) / (900 * 560);
      gl.uniform1f(uniform("alpha"), clamp(0.5 * density / (simulation.paths / 1_500), 0.02, 0.3));
      gl.bindBuffer(gl.ARRAY_BUFFER, state.cloud);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, state.cloudAttr);
      gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, state.count);

      if (showSpine) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(uniform("useTint"), 1);
        gl.uniform1f(uniform("alpha"), 0.95);
        gl.uniform1f(uniform("vmode"), 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, state.spine);
        gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, state.spineAttr);
        gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
        const quarter = state.spineCount / 4;
        const tints = [[0.55, 0.63, 1], [0.44, 0.55, 1], [0.55, 0.63, 1], [0.93, 0.95, 1]];
        tints.forEach((tint, index) => {
          gl.uniform3f(uniform("tint"), tint[0], tint[1], tint[2]);
          gl.uniform1f(uniform("alpha"), index === 3 ? 1 : 0.55);
          gl.drawArrays(gl.LINES, index * quarter, quarter);
        });
      }

      /* ---- 2D overlay: axes, the slice plane and its distribution ---- */
      const context = overlay.getContext("2d");
      if (!context) return;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, cssWidth, cssHeight);
      const ink = themeInk(wrap, "--muted", "#87a0c5");
      const textInk = themeInk(wrap, "--text", "#e3ecff");
      const to2d = (x: number, y: number, z: number) => projectPoint(matrix, x, y, z, cssWidth, cssHeight);
      context.font = "10.5px Arial, Helvetica, sans-serif";
      context.fillStyle = ink;
      context.textAlign = "center";
      // Ticks belong on the edge nearest the camera, or they hide inside the cloud.
      const nearZ = (eye[2] >= 0 ? 1 : -1) * Math.min(1, slab);
      [60, 70, 80, 90, 95].forEach((ageTick) => {
        if (ageTick > revealAge) return;
        const at = to2d(((ageTick - 60) / 35) * 2 - 1, -1, nearZ);
        if (at.w <= 0 || at.x < 4 || at.x > cssWidth - 4) return;
        context.fillText(String(ageTick), at.x, clamp(at.y + 15, 12, cssHeight - 4));
      });
      context.textAlign = "left";
      [0, 0.5, 1].forEach((share) => {
        const at = to2d(-1, share * 2 - 1, 0);
        if (at.w <= 0 || at.y < 8 || at.y > cssHeight - 8) return;
        context.fillText(compactMoney(ceilingValue * share), clamp(at.x - 44, 2, cssWidth - 50), at.y);
      });

      // Fixed captions, so the axes stay readable from any camera angle.
      context.textAlign = "left";
      context.fillStyle = textInk;
      context.fillText(`height = ${metricLabel}`, 10, 16);
      context.fillStyle = ink;
      context.fillText("depth = realised average return", 10, 30);
      context.fillText("age 60 → 95", 10, cssHeight - 10);

      const sliceX = ((sliceAge - 60) / 35) * 2 - 1;
      const corners = [to2d(sliceX, -1, -slab), to2d(sliceX, 1, -slab), to2d(sliceX, 1, slab), to2d(sliceX, -1, slab)];
      if (corners.every((corner) => corner.w > 0)) {
        context.beginPath();
        context.moveTo(corners[0].x, corners[0].y);
        corners.slice(1).forEach((corner) => context.lineTo(corner.x, corner.y));
        context.closePath();
        context.fillStyle = "rgba(111,140,255,.12)";
        context.strokeStyle = "rgba(111,140,255,.65)";
        context.fill();
        context.stroke();
      }
      // The inset distribution needs room; on a phone the readouts below carry it.
      if (sliceReadout && cssWidth >= 560) {
        const boxWidth = 168;
        const boxHeight = 92;
        const left = cssWidth - boxWidth - 12;
        const top = 12;
        context.fillStyle = "rgba(7,19,33,.82)";
        context.strokeStyle = "rgba(111,140,255,.45)";
        context.fillRect(left, top, boxWidth, boxHeight);
        context.strokeRect(left, top, boxWidth, boxHeight);
        const column: number[] = [];
        const step = clamp(sliceAge - 60, 0, 35);
        for (let run = 0; run < simulation.paths; run += 1) column.push(plotted[run * VOLUME_POINTS + step]);
        const bins = new Array(26).fill(0);
        column.forEach((value) => { bins[clamp(Math.floor((value / ceilingValue) * 26), 0, 25)] += 1; });
        const tallest = Math.max(...bins, 1);
        bins.forEach((count, index) => {
          const barHeight = (count / tallest) * 44;
          context.fillStyle = index === 0 ? "rgba(255,114,140,.9)" : "rgba(71,214,160,.75)";
          context.fillRect(left + 8 + index * 6, top + 52 - barHeight, 5, barHeight);
        });
        context.fillStyle = textInk;
        context.textAlign = "left";
        context.fillText(`Age ${sliceReadout.age} distribution`, left + 8, top + 14);
        context.fillStyle = ink;
        context.fillText(`P5 ${compactMoney(sliceReadout.p5)} · P50 ${compactMoney(sliceReadout.p50)}`, left + 8, top + 68);
        context.fillText(`P95 ${compactMoney(sliceReadout.p95)}`, left + 8, top + 82);
      }
    };
    frameRef.current = requestAnimationFrame(render);
    return () => { active = false; cancelAnimationFrame(frameRef.current); };
  }, [spinning, revealAge, slab, filter, showSpine, sliceAge, sliceReadout, ceilingValue, plotted, simulation, theme]);

  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { x: event.clientX, y: event.clientY };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer already released */ }
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const from = dragRef.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    const camera = cameraRef.current;
    if (tool === "orbit" && !event.shiftKey) {
      camera.angle -= dx * 0.006;
      camera.elevation = clamp(camera.elevation + dy * 0.005, -1.35, 1.35);
    } else if (tool === "slice") {
      setSlicePosition((value) => clamp(value + dx / 420, 0, 1));
    } else {
      camera.panX = clamp(camera.panX - dx * 0.004, -1.6, 1.6);
      camera.panY = clamp(camera.panY + dy * 0.004, -1.6, 1.6);
    }
  };
  const endPointer = () => { dragRef.current = null; };
  const onWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    const camera = cameraRef.current;
    camera.radius = clamp(camera.radius * (event.deltaY > 0 ? 1.08 : 0.93), 0.9, 6);
  };
  const applyView = (view: "iso" | "front" | "depth" | "top") => {
    const camera = cameraRef.current;
    if (view === "iso") { camera.angle = 0.58; camera.elevation = 0.18; camera.radius = 2.42; }
    if (view === "front") { camera.angle = 0; camera.elevation = 0.04; camera.radius = 2.12; }
    if (view === "depth") { camera.angle = Math.PI / 2; camera.elevation = 0.08; camera.radius = 2.05; }
    if (view === "top") { camera.angle = 0.001; camera.elevation = 0.9; camera.radius = 2.5; }
    camera.panX = 0; camera.panY = 0;
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    const camera = cameraRef.current;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => { camera.angle -= 0.08; },
      ArrowRight: () => { camera.angle += 0.08; },
      ArrowUp: () => { camera.elevation = clamp(camera.elevation + 0.06, -1.35, 1.35); },
      ArrowDown: () => { camera.elevation = clamp(camera.elevation - 0.06, -1.35, 1.35); },
      "+": () => { camera.radius = clamp(camera.radius * 0.92, 0.9, 6); },
      "=": () => { camera.radius = clamp(camera.radius * 0.92, 0.9, 6); },
      "-": () => { camera.radius = clamp(camera.radius * 1.08, 0.9, 6); },
      "1": () => applyView("iso"),
      "2": () => applyView("front"),
      "3": () => applyView("depth"),
      "4": () => applyView("top"),
      r: () => { applyView("iso"); setRevealAge(95); setSlab(1); setFilter("all"); },
    };
    const action = keys[event.key];
    if (action) { action(); event.preventDefault(); }
  };

  const emptyAtOpening = rail.poolA < FUNDING_TOLERANCE;
  const filterMatches = filter === "all" ? simulation.paths : filter === "survivors" ? simulation.survivors : simulation.paths - simulation.survivors;
  const slabMatches = useMemo(() => simulation.depths.reduce((count, depth, run) => {
    if (Math.abs(depth) > Math.fround(slab)) return count;
    return count + Number(filter === "all" || Boolean(simulation.survived[run]) === (filter === "survivors"));
  }, 0), [simulation, slab, filter]);
  const survivalShare = simulation.survivors / Math.max(1, simulation.paths);
  const metricLabel = metric === "poolA" ? "Pool A" : metric === "poolC" ? "Pool C" : "total capital";

  return <section className="panel probability-volume">
    <div className="panel-head">
      <div>
        <h3>Probability volume</h3>
        <p>Each line is one sampled path. Height is {metricLabel}; depth is that path’s realised average return. A zero balance in one pool does not by itself mean essential spending failed. This view has its own path count and volatility controls; the fan above stays at 600 paths and 12% volatility.</p>
      </div>
      <Badge tone="modelled">{simulation.paths.toLocaleString()} paths · seed {simulationSeed}</Badge>
    </div>
    {!supported && <div className="note warn"><b>WebGL is unavailable in this browser.</b> The simulation still ran and the percentile readouts below are live. The fan above provides a separate 2D comparison at 600 paths and 12% volatility.</div>}
    <div className="instrument-bar" role="group" aria-label="Volume controls">
      <span className="instrument-label">Height</span>
      <button type="button" className={metric === "poolA" ? "active" : ""} aria-pressed={metric === "poolA"} onClick={() => setMetric("poolA")}>Pool A</button>
      <button type="button" className={metric === "total" ? "active" : ""} aria-pressed={metric === "total"} onClick={() => setMetric("total")}>Total capital</button>
      <button type="button" className={metric === "poolC" ? "active" : ""} aria-pressed={metric === "poolC"} onClick={() => setMetric("poolC")}>Pool C</button>
      <span className="instrument-sep" />
      <span className="instrument-label">Drag</span>
      <button type="button" className={tool === "orbit" ? "active" : ""} aria-pressed={tool === "orbit"} onClick={() => setTool("orbit")}>Orbit</button>
      <button type="button" className={tool === "pan" ? "active" : ""} aria-pressed={tool === "pan"} onClick={() => setTool("pan")}>Pan</button>
      <button type="button" className={tool === "slice" ? "active" : ""} aria-pressed={tool === "slice"} onClick={() => setTool("slice")}>Slice</button>
      <span className="instrument-sep" />
      <span className="instrument-label">Show</span>
      <button type="button" className={filter === "all" ? "active" : ""} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
      <button type="button" className={filter === "survivors" ? "active" : ""} aria-pressed={filter === "survivors"} onClick={() => setFilter("survivors")}>Pool A remaining</button>
      <button type="button" className={filter === "failures" ? "active" : ""} aria-pressed={filter === "failures"} onClick={() => setFilter("failures")}>{emptyAtOpening ? "Pool A empty at opening" : "Pool A ran out"}</button>
    </div>
    <div className="instrument-bar" role="group" aria-label="Volume view">
      <span className="instrument-label">View</span>
      <button type="button" onClick={() => applyView("iso")}>Iso</button>
      <button type="button" onClick={() => applyView("front")}>Front</button>
      <button type="button" onClick={() => applyView("depth")}>Return axis</button>
      <button type="button" onClick={() => applyView("top")}>Top</button>
      <button type="button" className={spinning ? "active" : ""} aria-pressed={spinning} onClick={() => setSpinning(!spinning)}>Auto-orbit</button>
      <button type="button" className={showSpine ? "active" : ""} aria-pressed={showSpine} onClick={() => setShowSpine(!showSpine)}>Percentile spine</button>
      <button type="button" onClick={() => { applyView("iso"); setRevealAge(95); setSlab(1); setFilter("all"); }}>Reset view</button>
      <span className="instrument-sep" />
      <span className="instrument-label">Paths</span>
      {[1_500, 6_000, 12_000].map((count) => <button key={count} type="button" className={pathCount === count ? "active" : ""} aria-pressed={pathCount === count} onClick={() => setPathCount(count)}>{count.toLocaleString()}</button>)}
    </div>
    <div className="volume-sliders">
      <label>Reveal to age <b>{revealAge}</b><input type="range" min={61} max={95} step={1} value={revealAge} onChange={(event) => setRevealAge(Number(event.target.value))} /></label>
      <label>Luck band (depth slab) <b>{slab >= 1 ? "all paths" : `±${(slab * 100).toFixed(0)}%`}</b><input type="range" min={0.06} max={1} step={0.02} value={slab} onChange={(event) => setSlab(Number(event.target.value))} /></label>
      <label>Volatility σ <b>{pct(volatility, 0)}</b><input type="range" min={0} max={0.2} step={0.01} value={volatility} onChange={(event) => setVolatility(Number(event.target.value))} /></label>
      <label>Slice age <b>{sliceAge}</b><input type="range" min={0} max={1} step={1 / 35} value={slicePosition} onChange={(event) => setSlicePosition(Number(event.target.value))} /></label>
    </div>
    <p className="note">Pool A at age 95 selects {filterMatches.toLocaleString()} of {simulation.paths.toLocaleString()} lines before the depth filter. The percentile spine, slice and percentages always cover all {simulation.paths.toLocaleString()} paths, even when you hide lines. Your pension may cover your spending with Pool A at zero. Check the budget results above for unpaid spending.</p>
    <div className="volume-wrap" ref={wrapRef}>
      <canvas ref={canvasRef} className="volume-canvas" tabIndex={0}
        aria-label={`Three-dimensional probability volume of ${metricLabel} from age 60 to 95. Drag to ${tool}, scroll to zoom, arrow keys rotate, 1 to 4 select views.`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endPointer} onPointerCancel={endPointer}
        onWheel={onWheel} onDoubleClick={() => applyView("iso")} onKeyDown={onKeyDown} />
      <canvas ref={overlayRef} className="volume-overlay" aria-hidden="true" />
    </div>
    <div className="volume-readout">
      <div><span>Lines matching both filters</span><b>{slabMatches.toLocaleString()} of {simulation.paths.toLocaleString()}</b><small>After the Pool A and depth filters. Other figures use the full sample.</small></div>
      <div><span>Paths with Pool A left at 95</span><b>{pct(survivalShare, 0)}</b><small>{simulation.survivors.toLocaleString()} of {simulation.paths.toLocaleString()} · not a forecast probability</small></div>
      <div><span>At age {sliceReadout?.age ?? sliceAge}</span><b>{sliceReadout ? `${compactMoney(sliceReadout.p5)} – ${compactMoney(sliceReadout.p95)}` : "—"}</b><small>P5 to P95 of {metricLabel}; median {sliceReadout ? money(sliceReadout.p50) : "—"}</small></div>
      <div><span>{emptyAtOpening ? "Pool A empty at opening" : `Pool A ran out by age ${sliceReadout?.age ?? sliceAge}`}</span><b>{sliceReadout ? pct(sliceReadout.failed, 0) : "—"}</b><small>{emptyAtOpening ? "The plan starts with no account-based pension." : "Share of all paths with Pool A below half a cent."}</small></div>
    </div>
    <div className="note"><b>Set σ to 0</b> to give every path the same annual return. The first 600 paths use the same returns as the fan when you keep volatility at 12% and the same opening plan and seed. Extra paths change the sample. A different pension election can also change the opening investments and the random sample.</div>
  </section>;
}
