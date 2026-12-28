import { Play } from 'lucide-react';
import { Language, SwitchPack } from '../types';
import { t, TranslationKey } from '../i18n/translations';

interface SwitchCardProps {
  pack: SwitchPack;
  selected: boolean;
  lang: Language;
  onSelect: (packId: string) => void;
  onPreview: (packId: string) => void;
}

const TYPE_KEY: Record<SwitchPack['type'], TranslationKey> = {
  Clicky: 'typeClicky',
  Tactile: 'typeTactile',
  Linear: 'typeLinear',
  Thocky: 'typeThocky',
};

export function SwitchCard({ pack, selected, lang, onSelect, onPreview }: SwitchCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(pack.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(pack.id);
        }
      }}
      className={`group relative flex flex-col gap-1.5 rounded-2xl border p-3 text-left transition-all duration-150 cursor-pointer select-none ${
        selected
          ? 'border-amber-500/60 bg-amber-500/[0.08] shadow-[0_0_0_1px_rgba(245,158,11,0.2),0_8px_24px_-12px_rgba(245,158,11,0.45)]'
          : 'border-white/[0.07] bg-[#16181f] hover:border-white/[0.16] hover:bg-[#1a1d26]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="h-3.5 w-3.5 rounded-[5px] border border-white/20 shadow-inner transition-transform group-active:scale-90"
            style={{
              backgroundColor: pack.color,
              boxShadow: selected ? `0 0 12px ${pack.color}88` : undefined,
            }}
          />
          <div>
            <div className="text-[13px] font-semibold leading-tight text-zinc-100">{pack.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium text-zinc-400">
              <span>{t(lang, TYPE_KEY[pack.type])}</span>
              <span className="text-zinc-600">•</span>
              <span>{pack.keycap}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          title={t(lang, 'preview')}
          onClick={(e) => {
            e.stopPropagation();
            onPreview(pack.id);
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition hover:border-amber-500/40 hover:bg-amber-500/15 hover:text-amber-300 active:scale-95"
        >
          <Play className="h-3 w-3 fill-current" />
        </button>
      </div>

      <p className="text-[11px] leading-snug text-zinc-400">{pack.feel[lang]}</p>
    </div>
  );
}
