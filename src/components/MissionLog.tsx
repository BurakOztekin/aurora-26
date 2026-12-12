import { data } from '../data/scenario';
import { clockAt } from '../engine/time';
import { useStore, type LogKind } from '../state/store';
import { Panel } from './ui';

const KIND: Record<LogKind, { icon: string; label: string; cls: string }> = {
  ok: { icon: '✓', label: 'TAMAM', cls: 'text-ok' },
  reject: { icon: '✗', label: 'RET', cls: 'text-warn' },
  warn: { icon: '⚠', label: 'UYARI', cls: 'text-warn' },
  critical: { icon: '⛔', label: 'KRİTİK', cls: 'text-crit' },
  info: { icon: 'ℹ', label: 'BİLGİ', cls: 'text-ice' },
  family: { icon: '🎄', label: 'AİLE', cls: 'text-gold' },
  depart: { icon: '🚀', label: 'AYRILIŞ', cls: 'text-gold' },
};

/** Verilen, reddedilen ve sonuç doğuran her kararın zaman damgalı kaydı (en yenisi üstte). */
export function MissionLog() {
  const { state } = useStore();
  const log = state.log;
  const done = log.filter((e) => e.kind === 'ok').length;
  const rejected = log.filter((e) => e.kind === 'reject').length;

  return (
    <Panel
      title="Görev günlüğü"
      icon="📜"
      id="log"
      right={
        <span className="num text-[12px] text-muted">
          <span className="text-ok">✓ {done}</span> · <span className="text-warn">✗ {rejected}</span>
        </span>
      }
    >
      {log.length === 0 ? (
        <p className="text-[12.5px] text-muted">Henüz kayıt yok. Her komut, ret nedeni ve NOVA uyarısı burada simülasyon saatiyle listelenir.</p>
      ) : (
        <ol
          tabIndex={0}
          aria-label="Görev günlüğü kayıtları, en yenisi üstte"
          className="max-h-80 space-y-1.5 overflow-y-auto pr-1 text-[12px]"
        >
          {[...log].reverse().map((e) => {
            const k = KIND[e.kind];
            return (
              <li key={e.id} className="rounded-md border border-line/60 bg-space-950/40 px-2 py-1.5">
                <div className="flex items-baseline gap-2">
                  <span className="num shrink-0 text-muted">{clockAt(data, e.min)}</span>
                  <span className={`shrink-0 text-[11.5px] font-bold tracking-wider ${k.cls}`}>
                    <span aria-hidden="true">{k.icon}</span> {k.label}
                  </span>
                  <span className="min-w-0 font-semibold">{e.title}</span>
                </div>
                {e.text && <p className="mt-0.5 text-muted">{e.text}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
