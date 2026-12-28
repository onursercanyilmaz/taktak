import { SwitchPack } from '../types';

export const SWITCH_PACKS: SwitchPack[] = [
  {
    id: 'eg-oreo',
    name: 'EG Oreo',
    type: 'Thocky',
    color: '#f59e0b',
    feel: {
      en: 'Deep, creamy tactile thock (104 real keys)',
      tr: 'Derin, tok ve dolgun hissiyat (104 gerçek tuş)',
    },
    keycap: 'PBT',
  },
  {
    id: 'cherrymx-blue-pbt',
    name: 'Cherry MX Blue',
    type: 'Clicky',
    color: '#38bdf8',
    feel: {
      en: 'Classic crisp click-jacket snap',
      tr: 'Klasik keskin klik ve parlak geri dönüş',
    },
    keycap: 'PBT',
  },
  {
    id: 'cherrymx-brown-pbt',
    name: 'Cherry MX Brown',
    type: 'Tactile',
    color: '#d97706',
    feel: {
      en: 'Balanced everyday tactile bump',
      tr: 'Dengeli, sıcak günlük tactile ton',
    },
    keycap: 'PBT',
  },
  {
    id: 'cherrymx-red-pbt',
    name: 'Cherry MX Red',
    type: 'Linear',
    color: '#ef4444',
    feel: {
      en: 'Smooth, clean linear clack',
      tr: 'Pürüzsüz, temiz lineer klak',
    },
    keycap: 'PBT',
  },
  {
    id: 'cherrymx-black-pbt',
    name: 'Cherry MX Black',
    type: 'Linear',
    color: '#94a3b8',
    feel: {
      en: 'Heavy, deep muted bottom-out',
      tr: 'Ağır, tok ve derin lineer vuruş',
    },
    keycap: 'PBT',
  },
  {
    id: 'eg-crystal-purple',
    name: 'Crystal Purple',
    type: 'Tactile',
    color: '#a78bfa',
    feel: {
      en: 'Punchy, crisp tactile acoustics',
      tr: 'Net, canlı ve tok tactile akustik',
    },
    keycap: 'PBT',
  },
];

/**
 * Maps browser KeyboardEvent.code to the real recorded sprite key name
 * used in `public/sounds/real/<pack>/config.json`.
 */
export function domCodeToSpriteKey(code: string): string {
  if (code === 'Enter' || code === 'NumpadEnter') return 'Return';
  if (code === 'Backspace') return 'Backspace';
  if (code === 'Space') return 'Space';
  if (code.startsWith('Digit')) return `Num${code.slice(5)}`;
  if (code === 'BracketLeft') return 'LeftBracket';
  if (code === 'BracketRight') return 'RightBracket';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return code;
  return code;
}

export function getPackById(id: string): SwitchPack {
  return SWITCH_PACKS.find((p) => p.id === id) ?? SWITCH_PACKS[0];
}

export function computePlaybackRate(variation: number, randomUnit = Math.random()): number {
  const clamped = Math.max(0, Math.min(0.15, variation));
  const delta = (randomUnit * 2 - 1) * clamped;
  return Number((1 + delta).toFixed(4));
}

export function clampVolume(volume: number): number {
  return Math.max(0, Math.min(1.8, volume));
}
