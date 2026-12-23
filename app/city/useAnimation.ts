import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { createCity, tickCity, disposeCity, type CityHandles } from "./scene";

/**
 * Two quality profiles and no ladder in between: either the scene renders with
 * shadows and a capped retina pixel ratio, or it drops both at once. A gradual
 * tier system promised effects it could not actually switch off at runtime
 * (antialiasing is fixed at renderer construction), so the tiers were fiction.
 */
export type CityQuality = "full" | "reduced";

function qualitySettings(quality: CityQuality) {
  return quality === "full"
    ? { pixelRatio: Math.min(devicePixelRatio, 1.5), antialias: true, shadows: true }
    : { pixelRatio: 1, antialias: false, shadows: false };
}

export interface CityAnimationOptions {
  /** Ref to the canvas element. The hook resolves it after mount. */
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** Per-frame camera controller. Receives (camera, t, dt) and sets position/lookAt. */
  updateCamera: (camera: THREE.PerspectiveCamera, t: number, dt: number) => void;
  /** Called once per frame after the camera is set; use for string updates, etc. */
  onTick?: (t: number, dt: number, time: number, handles?: CityHandles) => void;
  /**
   * If provided, overrides the auto-cycling time. Value is 0..1 where 0 = midnight,
   * 0.5 = noon, 1 = midnight again. Lets the settings panel control time of day.
   */
  controlledTime?: number;
  /** Multiplier for car speed. 0 = frozen, 1 = normal, 2 = sped up. Default 1. */
  trafficSpeed?: number;
  /** City scene options. */
  city?: {
    fog?: number;
    initialCameraPos?: [number, number, number];
    initialCameraLook?: [number, number, number];
  };
  /** Re-tune quality on resize. Optional. */
  onResize?: (handles: CityHandles, w: number, h: number) => void;
}

// FPS guard. One-way: two consecutive slow windows after warm-up drop the
// scene to the reduced profile for good. Nothing promotes it back up.
const FPS_SAMPLE_MS = 2000;
const FPS_FLOOR = 30;
const WARMUP_MS = 6000;
const LOW_WINDOWS_BEFORE_REDUCING = 2;

/**
 * Owns the city scene lifecycle: create, animation loop, dispose.
 * Caller provides the per-frame camera controller and any extra per-frame work.
 *
 * Starts reduced on very wide windows (they pay for shadows and MSAA in fill
 * rate), otherwise full, and drops to reduced if the frame rate cannot hold up.
 * Returns the active profile so callers can show a UI hint.
 */
export function useCityAnimation(opts: CityAnimationOptions): { quality: CityQuality } {
  const optsRef = useOptsRef(opts);
  const [quality, setQualityState] = useState<CityQuality>("full");

  useEffect(() => {
    const canvas = opts.canvasRef.current;
    if (!canvas) return;

    let quality: CityQuality = window.innerWidth > 1600 ? "reduced" : "full";
    setQualityState(quality);
    const settings = qualitySettings(quality);

    // Resolve city options once; the props object is recreated on every render
    // and would otherwise tear down + recreate the scene every frame.
    const city = opts.city;
    const handles = createCity({
      canvas,
      fog: city?.fog,
      initialCameraPos: city?.initialCameraPos,
      initialCameraLook: city?.initialCameraLook,
      pixelRatio: settings.pixelRatio,
      antialias: settings.antialias,
      shadowsEnabled: settings.shadows,
    });

    const clock = new THREE.Clock();
    let trafficPhase = 0;
    let animId = 0;

    const frameStamps: number[] = [];
    let lowWindows = 0;
    let lastSample = performance.now();
    const startTime = performance.now();

    const tick = () => {
      animId = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.getElapsedTime();
      // trafficSpeed scales the CITY's simulated time (cars, pedestrians, signal cycling) — kept
      // separate from `dt` itself, which still drives the camera and FPS sampling at real time, so
      // scrubbing this slider doesn't also change scroll-camera speed or fool the FPS guard.
      const trafficMult = optsRef.current.trafficSpeed ?? 1;
      const simDt = dt * trafficMult;
      trafficPhase += simDt;

      if (quality === "full") {
        const now = performance.now();
        frameStamps.push(now);
        while (now - frameStamps[0] > FPS_SAMPLE_MS) frameStamps.shift();
        if (now - lastSample >= FPS_SAMPLE_MS) {
          const fps = (frameStamps.length - 1) / ((now - frameStamps[0]) / 1000);
          lastSample = now;
          const settled = now - startTime > WARMUP_MS; // skip Vite/React cold start
          lowWindows = settled && fps < FPS_FLOOR ? lowWindows + 1 : 0;
          if (lowWindows >= LOW_WINDOWS_BEFORE_REDUCING) {
            quality = "reduced";
            applyQuality(handles, quality);
            setQualityState(quality);
          }
        }
      }

      // Time of day: use controlledTime if provided, otherwise auto-cycle slowly
      const time = optsRef.current.controlledTime ?? (t * 0.008) % 1;
      tickCity(handles, t, simDt, trafficPhase, time);
      (window as any).__dbgHandles = handles;

      optsRef.current.updateCamera(handles.camera, t, dt);
      optsRef.current.onTick?.(t, dt, time, handles);

      handles.renderer.render(handles.scene, handles.camera);
    };
    tick();

    const onResize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      handles.camera.aspect = w / h;
      handles.camera.updateProjectionMatrix();
      handles.renderer.setSize(w, h);
      optsRef.current.onResize?.(handles, w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      disposeCity(handles);
      delete (window as any).__dbgHandles; // otherwise the disposed scene graph stays reachable from window and never gets GC'd
    };
    // ponytail: deps are canvas ref + canvas size flags; city options & callbacks
    // are read from optsRef so the scene is only created once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.canvasRef]);

  return { quality };
}

function useOptsRef<T>(opts: T): { current: T } {
  const ref = useRef(opts);
  ref.current = opts;
  return ref;
}

function applyQuality(handles: CityHandles, quality: CityQuality) {
  const settings = qualitySettings(quality);
  handles.renderer.setPixelRatio(settings.pixelRatio);
  // Toggling shadows recompiles the affected programs on the next frame.
  // Antialiasing cannot change after `new WebGLRenderer`, so a scene that starts
  // full keeps its MSAA when it drops to reduced.
  handles.renderer.shadowMap.enabled = settings.shadows;
}
