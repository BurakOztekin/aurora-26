import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { data } from '../data/scenario';
import { checkLaunch } from '../engine/launch';
import { clockAt } from '../engine/time';
import { useStore } from '../state/store';
import { Panel } from './ui';

/** Ağaçtaki 10 ışığın konumları (koşul sırasıyla). */
const BULBS: [number, number][] = [
  [100, 64],
  [88, 86], [114, 90],
  [78, 120], [102, 126], [124, 118],
  [60, 156], [88, 162], [116, 161], [142, 154],
];

function ConfirmDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const { state } = useStore();
  const t = state.current.elapsedMin;
  return createPortal(
    <div
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="fixed inset-0 z-50 grid place-items-center bg-space-950/80 p-4">
      <div className="fade-in w-full max-w-md rounded-xl border border-gold/60 bg-panel p-5 shadow-2xl">
        <h2 id="confirm-title" className="text-lg font-bold text-gold">
          ★ Ayrılış onayı
        </h2>
        <p className="mt-2 text-sm">
          Kapsül <strong className="num">{clockAt(data, t)} UTC</strong>'de istasyondan ayrılacak ve{' '}
          <strong className="num">{clockAt(data, t + data.mission.return_duration_min)} UTC</strong>'de Dünya'ya ulaşacak. Bu karar geri alınamaz.
        </p>
        <p className="mt-1 text-[12px] text-muted">NOVA tüm koşulları doğruladı. Son karar görev kontrolün.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2">
            Vazgeç
          </button>
          <button type="button" autoFocus onClick={onConfirm} className="rounded-lg bg-gold px-3 py-1.5 text-sm font-bold text-space-950">
            Onaylıyorum, kapsülü ayır
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function ReadinessTree() {
  const { state, dispatch } = useStore();
  const launch = useMemo(() => checkLaunch(data, state.current), [state.current]);
  const [confirm, setConfirm] = useState(false);
  const lit = launch.checks.filter((c) => c.ok).length;
  const ece = data.crew.find((c) => c.id === 'crew_02');

  return (
    <Panel
      title="Hazırlık ağacı · ayrılış koşulları"
      icon="🎄"
      id="tree"
      right={<span className={`num text-[12px] font-bold ${launch.ready ? 'text-gold' : 'text-muted'}`}>{lit}/{launch.checks.length} ışık</span>}
    >
      <div className="grid grid-cols-[minmax(110px,150px)_minmax(0,1fr)] gap-3">
        <svg viewBox="0 0 200 210" className="w-full" role="img" aria-label={`Hazırlık ağacı: ${lit} / ${launch.checks.length} koşul sağlandı${launch.ready ? ', yıldız yandı' : ''}`}>
          <rect x="90" y="182" width="20" height="22" rx="3" fill="#7c4a24" />
          <path d="M100 30 L150 100 H128 L172 175 H28 L72 100 H50 Z" fill="#2F855A" stroke="#68d391" strokeOpacity="0.35" />
          <path d="M78 120 Q102 134 124 118 M60 156 Q100 172 142 154" stroke="#f8fafc55" strokeWidth="2" fill="none" />
          <polygon
            points="100,6 106,22 123,22 109,32 114,48 100,38 86,48 91,32 77,22 94,22"
            fill={launch.ready ? '#FBBF24' : '#3b4566'}
            className={launch.ready ? 'star-on' : ''}
          />
          {launch.checks.map((c, i) => {
            const [cx, cy] = BULBS[i];
            return (
              <g key={c.id}>
                <title>{`${c.label}: ${c.ok ? 'sağlandı' : 'bekleniyor'}`}</title>
                <circle cx={cx} cy={cy} r="7" fill={c.ok ? '#FBBF24' : '#3b4566'} stroke={c.ok ? '#fff7' : '#5b6790'} className={c.ok ? 'bulb-on' : ''} />
                <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize="9" fontWeight="bold" fill={c.ok ? '#0b1020' : '#a3b1c9'}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <ol className="space-y-0.5 text-[12px]">
          {launch.checks.map((c, i) => (
            <li key={c.id} className="flex items-baseline gap-1.5">
              <span className="num w-4 text-right text-muted">{i + 1}</span>
              <span aria-hidden="true" className={c.ok ? 'text-ok' : 'text-muted'}>
                {c.ok ? '✓' : '○'}
              </span>
              <span className={c.ok ? '' : 'text-snow'}>
                {c.label}
                <span className="sr-only">{c.ok ? ' (sağlandı)' : ' (bekleniyor)'}</span>
                <span className="block text-[12px] text-muted">{c.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      {launch.ready && ece && !state.current.departed && (
        <p className="fade-in mt-2 rounded-lg border border-gold/40 bg-gold/10 p-2 text-[12.5px]">
          ★ Yıldız yandı. {ece.name}: “{ece.family_message}”
        </p>
      )}

      <button
        type="button"
        disabled={!launch.ready || state.executing || state.current.departed}
        onClick={() => setConfirm(true)}
        className={`mt-3 w-full rounded-xl px-4 py-3 text-base font-extrabold tracking-wide transition ${
          launch.ready ? 'launch-ready bg-gold text-space-950 hover:brightness-110' : 'cursor-not-allowed border border-line bg-space-950 text-muted'
        }`}
      >
        {launch.ready ? '🚀 AYRILIŞ ONAYI · kapsülü ayır' : `AYRILIŞ KİLİTLİ · ${launch.checks.length - lit} koşul eksik`}
      </button>
      {confirm && (
        <ConfirmDialog
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            dispatch({ type: 'DEPART' });
          }}
        />
      )}
    </Panel>
  );
}
