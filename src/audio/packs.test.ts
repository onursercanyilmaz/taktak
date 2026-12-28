import { describe, expect, it } from 'vitest';
import {
  clampVolume,
  computePlaybackRate,
  domCodeToSpriteKey,
  getPackById,
  SWITCH_PACKS,
} from './packs';
import { TRANSLATIONS } from '../i18n/translations';

describe('TakTak real switch packs & utilities', () => {
  it('contains 6 real MIT-licensed switch profiles with unique ids', () => {
    expect(SWITCH_PACKS.length).toBe(6);
    const ids = new Set(SWITCH_PACKS.map((p) => p.id));
    expect(ids.size).toBe(SWITCH_PACKS.length);
  });

  it('maps DOM KeyboardEvent codes to recorded sprite keys', () => {
    expect(domCodeToSpriteKey('Space')).toBe('Space');
    expect(domCodeToSpriteKey('Enter')).toBe('Return');
    expect(domCodeToSpriteKey('NumpadEnter')).toBe('Return');
    expect(domCodeToSpriteKey('Backspace')).toBe('Backspace');
    expect(domCodeToSpriteKey('Digit1')).toBe('Num1');
    expect(domCodeToSpriteKey('BracketLeft')).toBe('LeftBracket');
    expect(domCodeToSpriteKey('KeyA')).toBe('KeyA');
  });

  it('falls back to default pack when id is unknown', () => {
    expect(getPackById('non-existent').id).toBe(SWITCH_PACKS[0].id);
  });

  it('clamps volume and computes symmetric playback rate jitter', () => {
    expect(clampVolume(-0.5)).toBe(0);
    expect(clampVolume(2.5)).toBe(1.8);
    expect(clampVolume(0.9)).toBe(0.9);

    expect(computePlaybackRate(0.03, 0)).toBe(0.97);
    expect(computePlaybackRate(0.03, 0.5)).toBe(1);
    expect(computePlaybackRate(0.03, 1)).toBe(1.03);
    expect(computePlaybackRate(0.9, 1)).toBe(1.15);
  });

  it('keeps EN and TR translation keys in strict parity', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const trKeys = Object.keys(TRANSLATIONS.tr).sort();
    expect(trKeys).toEqual(enKeys);
  });
});
