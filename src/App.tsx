import { useEffect, useRef, useState } from 'react';
import { Flame, Power, ShieldCheck, Sparkles, Volume2, VolumeX, Waves, Zap } from 'lucide-react';
import { EffectStyle, EngineConfig, Language } from './types';
import { getPackById, SWITCH_PACKS } from './audio/packs';
import { webSoundEngine } from './audio/soundEngine';
import {
  DEFAULT_CONFIG,
  isTauri,
  loadConfig,
  playKeySound,
  triggerTestSpark,
  updateConfig,
} from './lib/tauriBridge';
import { t } from './i18n/translations';
import { SwitchCard } from './components/SwitchCard';
import { TypingArena } from './components/TypingArena';
import { UpdateBanner } from './components/UpdateBanner';
import { SparksEngine } from './effects/sparksEngine';

const EFFECT_STYLES: Array<{
  id: EffectStyle;
  labelKey: 'effectFire' | 'effectElectric' | 'effectNeon' | 'effectPlasma';
  icon: typeof Flame;
  activeClass: string;
}> = [
  {
    id: 'fire',
    labelKey: 'effectFire',
    icon: Flame,
    activeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-300',
  },
  {
    id: 'electric',
    labelKey: 'effectElectric',
    icon: Zap,
    activeClass: 'border-sky-500/60 bg-sky-500/15 text-sky-300',
  },
  {
    id: 'neon',
    labelKey: 'effectNeon',
    icon: Sparkles,
    activeClass: 'border-pink-500/60 bg-pink-500/15 text-pink-300',
  },
  {
    id: 'plasma',
    labelKey: 'effectPlasma',
    icon: Waves,
    activeClass: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300',
  },
];

export function App() {
  const [config, setConfig] = useState<EngineConfig>(DEFAULT_CONFIG);
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('taktak_lang');
      if (saved === 'en' || saved === 'tr') return saved;
      return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
    } catch {
      return 'en';
    }
  });
  const native = isTauri();
  const activePack = getPackById(config.packId);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewSparksRef = useRef<SparksEngine | null>(null);

  useEffect(() => {
    void loadConfig().then((cfg) => {
      setConfig(cfg);
      void webSoundEngine.preloadPack(cfg.packId);
    });
  }, []);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const engine = new SparksEngine(canvas);
    previewSparksRef.current = engine;
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      engine.destroy();
      previewSparksRef.current = null;
    };
  }, []);

  const toggleLang = () => {
    const next: Language = lang === 'en' ? 'tr' : 'en';
    setLang(next);
    try {
      localStorage.setItem('taktak_lang', next);
    } catch {
      // ignore
    }
  };

  const applyPatch = async (patch: Partial<EngineConfig>) => {
    const next = await updateConfig(config, patch);
    setConfig(next);
  };

  const firePreviewBurst = (special = false) => {
    if (!config.effectsEnabled) return;
    const nx = 0.5 + (Math.random() - 0.5) * 0.16;
    const ny = 0.78 + (Math.random() - 0.5) * 0.06;
    previewSparksRef.current?.burst(nx, ny, config.effectStyle, config.effectIntensity, special);
  };

  const handleSelectPack = async (packId: string) => {
    await applyPatch({ packId });
    await webSoundEngine.preloadPack(packId);
    void webSoundEngine.play(packId, 'KeyF', 'down', config.volume, config.pitchVariation);
  };

  const handlePreviewPack = async (packId: string) => {
    await webSoundEngine.preloadPack(packId);
    const sequence = ['KeyT', 'KeyA', 'KeyK', 'Space', 'Return'];
    sequence.forEach((k, i) => {
      window.setTimeout(() => {
        void webSoundEngine.play(packId, k, 'down', config.volume, config.pitchVariation);
      }, i * 115);
    });
  };

  const handleTestEffect = async (style?: EffectStyle) => {
    const targetStyle = style ?? config.effectStyle;
    if (style && style !== config.effectStyle) {
      await applyPatch({ effectStyle: style });
    }
    previewSparksRef.current?.burst(0.5, 0.55, targetStyle, config.effectIntensity, true);
    if (native) {
      await triggerTestSpark();
    }
  };

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-[460px] flex-col gap-3 px-4 py-3.5">
      {/* In-app / web preview click-through sparks layer */}
      <canvas
        ref={previewCanvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 h-screen w-screen"
      />

      {/* Header */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/logo.svg"
            alt="TakTak"
            className="h-9 w-9 rounded-xl border border-white/10 shadow-lg"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-[16px] font-bold tracking-tight text-white">TakTak</h1>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                v1.1.4
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{t(lang, 'subtitle')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-lg border border-white/10 bg-[#16181f] px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-300 transition hover:border-white/20 hover:text-white"
          >
            {lang}
          </button>

          <button
            type="button"
            onClick={() => void applyPatch({ enabled: !config.enabled })}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
              config.enabled
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 shadow-[0_0_20px_-6px_rgba(245,158,11,0.6)]'
                : 'border-white/10 bg-[#16181f] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>{t(lang, config.enabled ? 'enabled' : 'disabled')}</span>
          </button>
        </div>
      </header>

      {/* Auto-update banner (shows automatically when a newer release exists) */}
      <UpdateBanner lang={lang} />

      {/* Audio Controls */}
      <section className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#14161d] p-3.5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-zinc-200">
              {config.enabled && config.volume > 0 ? (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              {t(lang, 'volume')}
            </span>
            <span className="font-mono text-[11px] text-zinc-400">
              {Math.round(config.volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1.8}
            step={0.02}
            value={config.volume}
            onChange={(e) => void applyPatch({ volume: Number(e.target.value) })}
            className="taktak-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-zinc-200">
              <Waves className="h-3.5 w-3.5 text-amber-400" />
              {t(lang, 'humanize')}
            </span>
            <span className="font-mono text-[11px] text-zinc-400">
              ±{Math.round(config.pitchVariation * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.12}
            step={0.01}
            value={config.pitchVariation}
            onChange={(e) => void applyPatch({ pitchVariation: Number(e.target.value) })}
            className="taktak-slider w-full"
          />
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5">
          <div>
            <div className="text-xs font-medium text-zinc-200">{t(lang, 'keyUp')}</div>
            <div className="text-[11px] text-zinc-500">{t(lang, 'keyUpDesc')}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.keyUpEnabled}
            onClick={() => void applyPatch({ keyUpEnabled: !config.keyUpEnabled })}
            className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
              config.keyUpEnabled
                ? 'border-amber-500/60 bg-amber-500'
                : 'border-white/10 bg-[#232630]'
            }`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                config.keyUpEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Typing Effects (Power Mode) */}
      <section className="flex flex-col gap-2.5 rounded-2xl border border-amber-500/20 bg-[#14161d] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span>{t(lang, 'effectsTitle')}</span>
            </div>
            <div className="text-[11px] text-zinc-500">{t(lang, 'effectsDesc')}</div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.effectsEnabled}
            onClick={() => void applyPatch({ effectsEnabled: !config.effectsEnabled })}
            className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
              config.effectsEnabled
                ? 'border-amber-500/60 bg-amber-500'
                : 'border-white/10 bg-[#232630]'
            }`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                config.effectsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {EFFECT_STYLES.map((st) => {
            const Icon = st.icon;
            const active = config.effectStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                disabled={!config.effectsEnabled}
                onClick={() => void handleTestEffect(st.id)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[10px] font-semibold transition active:scale-95 disabled:opacity-40 ${
                  active
                    ? st.activeClass
                    : 'border-white/[0.07] bg-[#101218] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t(lang, st.labelKey)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 pt-0.5">
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">{t(lang, 'effectIntensity')}</span>
              <span className="font-mono text-zinc-400">
                {Math.round(config.effectIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              disabled={!config.effectsEnabled}
              value={config.effectIntensity}
              onChange={(e) => void applyPatch({ effectIntensity: Number(e.target.value) })}
              className="taktak-slider w-full disabled:opacity-40"
            />
          </div>
          <button
            type="button"
            disabled={!config.effectsEnabled}
            onClick={() => void handleTestEffect()}
            className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/20 active:scale-95 disabled:opacity-40"
          >
            {t(lang, 'effectTest')}
          </button>
        </div>
      </section>

      {/* Switch Grid */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {t(lang, 'switches')}
          </h2>
          <span className="text-[11px] text-zinc-500">{SWITCH_PACKS.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {SWITCH_PACKS.map((pack) => (
            <SwitchCard
              key={pack.id}
              pack={pack}
              selected={config.packId === pack.id}
              lang={lang}
              onSelect={(id) => void handleSelectPack(id)}
              onPreview={(id) => void handlePreviewPack(id)}
            />
          ))}
        </div>
      </section>

      {/* Live Typing Arena */}
      <TypingArena
        lang={lang}
        accentColor={activePack.color}
        onKeyEvent={(spriteKey, phase) => {
          if (phase === 'down') {
            firePreviewBurst(spriteKey === 'Return' || spriteKey === 'Space');
          }
          if (!native) {
            playKeySound(config, spriteKey, phase);
          }
        }}
      />

      {/* Footer privacy + mode hint */}
      <footer className="flex flex-col gap-1 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 text-[11px] text-zinc-400">
        <div className="flex items-center gap-2 font-medium text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>{t(lang, 'privacyTitle')}</span>
        </div>
        <p className="leading-snug text-zinc-400">{t(lang, 'privacyDesc')}</p>
        <p className="border-t border-white/[0.06] pt-1 text-[10px] text-zinc-500">
          {t(lang, native ? 'nativeHint' : 'desktopHint')}
        </p>
      </footer>
    </div>
  );
}

export default App;
