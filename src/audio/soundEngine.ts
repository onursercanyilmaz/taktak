import { KeyPhase, SpriteConfig } from '../types';
import { clampVolume, computePlaybackRate, getPackById } from './packs';

interface LoadedSprite {
  buffer: AudioBuffer;
  defines: Record<string, [number, number]>;
  fallbackKeys: string[];
}

/**
 * Real-sample sprite Web Audio engine (104 distinct studio-recorded keys per pack).
 */
class WebSoundEngine {
  private ctx: AudioContext | null = null;
  private cache = new Map<string, LoadedSprite>();
  private loading = new Map<string, Promise<LoadedSprite | null>>();

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  async preloadPack(packId: string): Promise<LoadedSprite | null> {
    const pack = getPackById(packId);
    if (this.cache.has(pack.id)) return this.cache.get(pack.id)!;
    if (this.loading.has(pack.id)) return this.loading.get(pack.id)!;

    const promise = (async () => {
      const ctx = this.getContext();
      if (!ctx) return null;
      try {
        const [cfgRes, audioRes] = await Promise.all([
          fetch(`/sounds/real/${pack.id}/config.json`),
          fetch(`/sounds/real/${pack.id}/sound.ogg`),
        ]);
        if (!cfgRes.ok || !audioRes.ok) return null;

        const cfg = (await cfgRes.json()) as SpriteConfig;
        const arr = await audioRes.arrayBuffer();
        const buffer = await ctx.decodeAudioData(arr);
        const fallbackKeys = Object.keys(cfg.defines).filter((k) => k.startsWith('Key'));
        const loaded: LoadedSprite = { buffer, defines: cfg.defines, fallbackKeys };
        this.cache.set(pack.id, loaded);
        return loaded;
      } catch {
        return null;
      } finally {
        this.loading.delete(pack.id);
      }
    })();

    this.loading.set(pack.id, promise);
    return promise;
  }

  async play(
    packId: string,
    spriteKey: string,
    phase: KeyPhase,
    volume: number,
    pitchVariation: number
  ): Promise<void> {
    const ctx = this.getContext();
    if (!ctx) return;

    const sprite = await this.preloadPack(packId);
    if (!sprite) return;

    let slice = sprite.defines[spriteKey];
    if (!slice && sprite.fallbackKeys.length > 0) {
      const randomKey = sprite.fallbackKeys[Math.floor(Math.random() * sprite.fallbackKeys.length)];
      slice = sprite.defines[randomKey];
    }
    if (!slice) return;

    const [offsetMs, durationMs] = slice;
    const isUp = phase === 'up';
    const startSec = isUp
      ? (offsetMs + durationMs * 0.58) / 1000
      : offsetMs / 1000;
    const durSec = isUp
      ? Math.max(0.028, (durationMs * 0.42) / 1000)
      : durationMs / 1000;

    const source = ctx.createBufferSource();
    source.buffer = sprite.buffer;
    source.playbackRate.value = (isUp ? 1.09 : 1) * computePlaybackRate(pitchVariation);

    const gain = ctx.createGain();
    gain.gain.value = clampVolume(volume) * (isUp ? 0.28 : 1);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, startSec, durSec);
  }
}

export const webSoundEngine = new WebSoundEngine();
