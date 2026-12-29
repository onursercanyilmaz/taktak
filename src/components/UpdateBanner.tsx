import { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { Language } from '../types';
import { isTauri } from '../lib/tauriBridge';

interface UpdateBannerProps {
  lang: Language;
}

type UpdateState =
  | { status: 'idle' }
  | { status: 'available'; version: string; body?: string }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'installing'; version: string }
  | { status: 'error'; message: string };

const CHECK_INTERVAL_MS = 30 * 60 * 1000;

export function UpdateBanner({ lang }: UpdateBannerProps) {
  const [state, setState] = useState<UpdateState>({ status: 'idle' });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let active = true;

    const checkForUpdate = async () => {
      try {
        const { check } = await import('@tauri-apps/plugin-updater');
        const update = await check();
        if (!active || !update) return;
        setState({
          status: 'available',
          version: update.version,
          body: update.body ?? undefined,
        });
        setDismissed(false);
      } catch {
        // Silent in dev/offline or before first signed release exists
      }
    };

    const timerInit = window.setTimeout(() => void checkForUpdate(), 2500);
    const timerLoop = window.setInterval(() => void checkForUpdate(), CHECK_INTERVAL_MS);

    return () => {
      active = false;
      window.clearTimeout(timerInit);
      window.clearInterval(timerLoop);
    };
  }, []);

  if (dismissed || state.status === 'idle') return null;

  const handleInstall = async () => {
    if (state.status !== 'available') return;
    const version = state.version;
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const { relaunch } = await import('@tauri-apps/plugin-process');
      const update = await check();
      if (!update) return;

      setState({ status: 'downloading', version, percent: 0 });
      let total = 0;
      let downloaded = 0;

      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          total = event.data.contentLength ?? 0;
          setState({ status: 'downloading', version, percent: 0 });
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength;
          const pct = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
          setState({ status: 'downloading', version, percent: pct });
        } else if (event.event === 'Finished') {
          setState({ status: 'installing', version });
        }
      });

      await relaunch();
    } catch (err) {
      setState({
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-100">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-emerald-300">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>
            {state.status === 'available' &&
              (lang === 'tr'
                ? `Yeni sürüm hazır: v${state.version}`
                : `Update available: v${state.version}`)}
            {state.status === 'downloading' &&
              (lang === 'tr'
                ? `İndiriliyor… %${state.percent}`
                : `Downloading… ${state.percent}%`)}
            {state.status === 'installing' &&
              (lang === 'tr'
                ? `v${state.version} kuruluyor, yeniden başlatılıyor…`
                : `Installing v${state.version}, restarting…`)}
            {state.status === 'error' &&
              (lang === 'tr' ? 'Güncelleme başarısız' : 'Update failed')}
          </span>
        </div>

        {state.status !== 'downloading' && state.status !== 'installing' && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-emerald-300/70 transition hover:text-white"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {state.status === 'downloading' && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all"
            style={{ width: `${state.percent}%` }}
          />
        </div>
      )}

      {state.status === 'available' && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-black transition hover:bg-emerald-400 active:scale-95"
        >
          <Download className="h-3.5 w-3.5" />
          <span>
            {lang === 'tr' ? 'Güncelle ve Yeniden Başlat' : 'Update & Restart'}
          </span>
        </button>
      )}

      {state.status === 'installing' && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-200/80">
          <RefreshCw className="h-3 w-3 animate-spin" />
          <span>{lang === 'tr' ? 'Uygulama yeniden açılıyor…' : 'Relaunching app…'}</span>
        </div>
      )}

      {state.status === 'error' && (
        <div className="truncate text-[11px] text-red-300">{state.message}</div>
      )}
    </div>
  );
}
