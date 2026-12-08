import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";

// Performance readout: frame rate, frame time, draw calls, triangles and GPU
// resources. The probe inside the canvas samples the renderer every frame;
// the panel outside it shows the numbers a few times a second. Toggled with
// the M key or the HUD.

export interface PerformanceSample {
  // Frames drawn in the last second (0 while the view is still: the scene
  // is only redrawn when something changes).
  fps: number;
  // Average time between drawn frames, in ms, over the last second.
  frameMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  pixelRatio: number;
  // JS heap in MB, where the browser reports it (Chromium).
  heapMb: number | null;
}

interface RendererInfo {
  render: { calls: number; triangles: number };
  memory: { geometries: number; textures: number };
  programs: unknown[] | null;
}

// Shared between the probe and the panel; also readable from the console as
// window.__virtualCompanyPerformance.
export class PerformanceStats {
  sample: PerformanceSample = {
    fps: 0,
    frameMs: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
    pixelRatio: 1,
    heapMb: null,
  };
  frameTimes: number[] = [];
  // Milliseconds from page load to the first drawn frame.
  firstFrameMs: number | null = null;

  // The renderer's counters. They add up until the start of the next frame,
  // so read between frames they cover the whole of the last one.
  info: RendererInfo | null = null;

  // Called at the start of each drawn frame.
  record(info: RendererInfo, pixelRatio: number) {
    const now = performance.now();
    this.firstFrameMs ??= now;
    const times = this.frameTimes;
    times.push(now);
    while (times.length && now - times[0] > 1000) times.shift();
    this.info = info;
    this.sample.pixelRatio = pixelRatio;
  }

  // The latest numbers, for display.
  refresh(): PerformanceSample {
    const sample = this.sample;
    const info = this.info;
    if (info) {
      sample.drawCalls = info.render.calls;
      sample.triangles = info.render.triangles;
      sample.geometries = info.memory.geometries;
      sample.textures = info.memory.textures;
      sample.programs = info.programs?.length ?? 0;
    }
    const now = performance.now();
    const times = this.frameTimes.filter((t) => now - t <= 1000);
    sample.fps = times.length;
    sample.frameMs = times.length > 1 ? (times[times.length - 1] - times[0]) / (times.length - 1) : 0;
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    sample.heapMb = memory ? memory.usedJSHeapSize / 1048576 : null;
    return sample;
  }
}

export function usePerformanceStats(): PerformanceStats {
  const [stats] = useState(() => new PerformanceStats());
  useEffect(() => {
    (window as unknown as { __virtualCompanyPerformance?: PerformanceStats }).__virtualCompanyPerformance = stats;
  }, [stats]);
  return stats;
}

function setCountersAutoReset(info: { autoReset: boolean }, on: boolean) {
  info.autoReset = on;
}

// Inside the canvas. The renderer's counters cover the last frame drawn,
// shadow passes included.
export function PerformanceProbe({ stats }: { stats: PerformanceStats }) {
  const gl = useThree((state) => state.gl);
  // Counters are reset here, first thing in each frame, rather than by each
  // render call, so they add up everything drawn in a frame: the scene, the
  // shadow pass and any offscreen renders.
  useEffect(() => {
    setCountersAutoReset(gl.info, false);
    return () => setCountersAutoReset(gl.info, true);
  }, [gl]);
  useFrame(() => {
    gl.info.reset();
    stats.record(gl.info, gl.getPixelRatio());
  }, -1000);
  return null;
}

const format = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)} k` : String(n));

export function PerformancePanel({ stats }: { stats: PerformanceStats }) {
  const text = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const update = () => {
      const sample = stats.refresh();
      if (!text.current) return;
      const fps = sample.fps === 0 ? "idle" : `${sample.fps}`;
      text.current.textContent = [
        `FPS        ${fps}${sample.fps ? `  (${sample.frameMs.toFixed(1)} ms)` : ""}`,
        `Draw calls ${format(sample.drawCalls)}`,
        `Triangles  ${format(sample.triangles)}`,
        `Geometries ${sample.geometries}`,
        `Textures   ${sample.textures}`,
        `Shaders    ${sample.programs}`,
        `Pixel ratio ${sample.pixelRatio.toFixed(2)}`,
        sample.heapMb !== null ? `JS heap    ${sample.heapMb.toFixed(0)} MB` : "",
      ]
        .filter(Boolean)
        .join("\n");
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [stats]);

  return (
    <div className="pointer-events-none absolute left-3 top-14 z-10 rounded-lg bg-slate-900/80 px-2.5 py-2 shadow-lg backdrop-blur sm:left-4 sm:top-16">
      <pre ref={text} className="font-mono text-[11px] leading-snug text-emerald-300" />
    </div>
  );
}
