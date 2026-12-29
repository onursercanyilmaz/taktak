import { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { SparkPayload } from '../types';
import { SparksEngine } from '../effects/sparksEngine';
import { isTauri } from '../lib/tauriBridge';

export function SparksOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Force transparent page background for click-through desktop overlay
    document.documentElement.classList.add('sparks-overlay');
    document.body.classList.add('sparks-overlay');
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';

    const engine = new SparksEngine(canvas);
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);

    let unlisten: (() => void) | undefined;
    if (isTauri()) {
      const win = getCurrentWindow();
      const myLabel = win.label;
      void listen<SparkPayload>('taktak://spark', (event) => {
        const p = event.payload;
        // Strict per-monitor guard so sparks ONLY appear on the cursor's monitor
        if (p.target && p.target !== myLabel) return;
        engine.burst(p.nx, p.ny, p.style, p.intensity, p.isSpecial);
      })
        .then(async (fn) => {
          unlisten = fn;
          // Show overlay only AFTER transparency & listener are ready (prevents white flash)
          await win.setIgnoreCursorEvents(true).catch(() => {});
          await win.show().catch(() => {});
        })
        .catch((err) => {
          console.error('[taktak] sparks listener failed:', err);
        });
    }

    return () => {
      window.removeEventListener('resize', onResize);
      unlisten?.();
      engine.destroy();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-screen w-screen"
    />
  );
}
