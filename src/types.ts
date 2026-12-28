export type KeyPhase = 'down' | 'up';
export type Language = 'en' | 'tr';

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
}
