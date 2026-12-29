export type KeyPhase = 'down' | 'up';
export type Language = 'en' | 'tr';
export type EffectStyle = 'fire' | 'electric' | 'neon' | 'plasma';

export interface SwitchPack {
  id: string;
  name: string;
  type: 'Clicky' | 'Tactile' | 'Linear' | 'Thocky';
  color: string;
  feel: {
    en: string;
    tr: string;
  };
  keycap: string;
}

export interface SpriteConfig {
  defines: Record<string, [number, number]>;
}

export interface EngineConfig {
  enabled: boolean;
  packId: string;
  volume: number;
  pitchVariation: number;
  keyUpEnabled: boolean;
  effectsEnabled: boolean;
  effectStyle: EffectStyle;
  effectIntensity: number;
}

export interface SparkPayload {
  target?: string;
  style: EffectStyle;
  intensity: number;
  nx: number;
  ny: number;
  isSpecial?: boolean;
}
