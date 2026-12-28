import { useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { Language } from '../types';
import { domCodeToSpriteKey } from '../audio/packs';
import { t } from '../i18n/translations';

interface TypingArenaProps {
  lang: Language;
  accentColor: string;
  onKeyEvent: (spriteKey: string, phase: 'down' | 'up') => void;
}

export function TypingArena({ lang, accentColor, onKeyEvent }: TypingArenaProps) {
  const [text, setText] = useState('');
  const [lastKey, setLastKey] = useState<string>('—');
  const [count, setCount] = useState(0);
  const [pulse, setPulse] = useState(false);
  const heldRef = useRef(new Set<string>());

  const triggerPulse = () => {
    setPulse(true);
    window.setTimeout(() => setPulse(false), 95);
  };

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-[#14161d] p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
          <Keyboard className="h-3.5 w-3.5 text-amber-400" />
          <span>{t(lang, 'testArena')}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-zinc-400">
          <span>
            {t(lang, 'lastKey')}:{' '}
            <kbd
              className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 transition-transform"
              style={{
                borderColor: pulse ? accentColor : undefined,
                transform: pulse ? 'scale(1.06)' : undefined,
              }}
            >
              {lastKey}
            </kbd>
          </span>
          <span>
            {t(lang, 'keysPressed')}: <strong className="font-mono text-zinc-200">{count}</strong>
          </span>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.repeat || heldRef.current.has(e.code)) return;
          heldRef.current.add(e.code);
          const spriteKey = domCodeToSpriteKey(e.code);
          setLastKey(e.key === ' ' ? 'Space' : e.key);
          setCount((c) => c + 1);
          triggerPulse();
          onKeyEvent(spriteKey, 'down');
        }}
        onKeyUp={(e) => {
          if (!heldRef.current.delete(e.code)) return;
          onKeyEvent(domCodeToSpriteKey(e.code), 'up');
        }}
        onBlur={() => heldRef.current.clear()}
        rows={3}
        placeholder={t(lang, 'testPlaceholder')}
        className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#0e0f14] px-3 py-2 text-[13px] text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-amber-500/50 focus:ring-2 focus:ring-amber-500/15"
      />
    </section>
  );
}
