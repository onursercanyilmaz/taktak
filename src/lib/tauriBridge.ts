import { invoke } from '@tauri-apps/api/core';
import { EngineConfig, KeyPhase } from '../types';
import { webSoundEngine } from '../audio/soundEngine';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const STORAGE_KEY = 'taktak_config_v2';

export const DEFAULT_CONFIG: EngineConfig = {
  enabled: true,
  packId: 'eg-oreo',
  volume: 0.9,
  pitchVariation: 0.03,
  keyUpEnabled: true,
};

function readLocal(): EngineConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function writeLocal(cfg: EngineConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export async function loadConfig(): Promise<EngineConfig> {
  if (isTauri()) {
    try {
      return await invoke<EngineConfig>('get_config');
    } catch {
      return readLocal();
    }
  }
  return readLocal();
}

export async function updateConfig(
  current: EngineConfig,
  patch: Partial<EngineConfig>
): Promise<EngineConfig> {
  const next = { ...current, ...patch };
  writeLocal(next);

  if (isTauri()) {
    try {
      if (patch.enabled !== undefined) {
        await invoke('set_enabled', { enabled: patch.enabled });
      }
      if (patch.volume !== undefined) {
        await invoke('set_volume', { volume: patch.volume });
      }
      if (patch.pitchVariation !== undefined) {
        await invoke('set_pitch_variation', { value: patch.pitchVariation });
      }
      if (patch.keyUpEnabled !== undefined) {
        await invoke('set_key_up_enabled', { enabled: patch.keyUpEnabled });
      }
      if (patch.packId !== undefined) {
        await invoke('set_pack', { packId: patch.packId });
      }
    } catch {
      // keep UI responsive
    }
  }
  return next;
}

export function playKeySound(
  cfg: EngineConfig,
  spriteKey: string,
  phase: KeyPhase,
  force = false
): void {
  if (!force && !cfg.enabled) return;
  if (!force && phase === 'up' && !cfg.keyUpEnabled) return;

  if (isTauri()) {
    void invoke('preview_key', { key: spriteKey, isUp: phase === 'up' }).catch(() => {
      void webSoundEngine.play(cfg.packId, spriteKey, phase, cfg.volume, cfg.pitchVariation);
    });
    return;
  }
  void webSoundEngine.play(cfg.packId, spriteKey, phase, cfg.volume, cfg.pitchVariation);
}
