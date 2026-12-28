import { Language } from '../types';

export const TRANSLATIONS = {
  en: {
    subtitle: 'Real mechanical keyboard sound',
    enabled: 'Active',
    disabled: 'Muted',
    switches: 'Real Switch Recordings',
    volume: 'Volume',
    humanize: 'Pitch Variation',
    keyUp: 'Key-up sound',
    keyUpDesc: 'Play subtle release tail when lifting a key',
    testArena: 'Live Sound Test',
    testPlaceholder: 'Type here to hear real per-key recordings…',
    lastKey: 'Last key',
    keysPressed: 'Keys',
    privacyTitle: 'Privacy-first',
    privacyDesc: 'Never logs or stores what you type. Sound packs: MIT-licensed real recordings.',
    desktopHint: 'Web preview mode — launch the desktop app for system-wide sound everywhere.',
    nativeHint: 'Listening globally everywhere. Closing the window hides TakTak to the system tray.',
    preview: 'Test',
    typeClicky: 'Clicky',
    typeTactile: 'Tactile',
    typeLinear: 'Linear',
    typeThocky: 'Thocky',
  },
  tr: {
    subtitle: 'Gerçek mekanik klavye sesi',
    enabled: 'Aktif',
    disabled: 'Sessiz',
    switches: 'Gerçek Switch Kayıtları',
    volume: 'Ses Seviyesi',
    humanize: 'Ton Varyasyonu',
    keyUp: 'Tuş bırakma sesi',
    keyUpDesc: 'Tuşu bırakırken hafif geri dönüş sesi çal',
    testArena: 'Canlı Ses Testi',
    testPlaceholder: 'Gerçek tuş bazlı kayıtları duymak için buraya yaz…',
    lastKey: 'Son tuş',
    keysPressed: 'Tuş',
    privacyTitle: 'Gizlilik öncelikli',
    privacyDesc: 'Yazdığınız hiçbir metin kaydedilmez. Ses paketleri: MIT lisanslı gerçek kayıtlar.',
    desktopHint: 'Web önizleme modu — her uygulamada duymak için masaüstü uygulamasını açın.',
    nativeHint: 'Tüm sistemde arka planda aktif. Pencereyi kapatmak TakTak’ı sistem tepsisine gizler.',
    preview: 'Dene',
    typeClicky: 'Clicky',
    typeTactile: 'Tactile',
    typeLinear: 'Lineer',
    typeThocky: 'Thocky',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.en;

export function t(lang: Language, key: TranslationKey): string {
  return TRANSLATIONS[lang][key];
}
