import { roleLabel } from '../data/labels';
import { scenarioById } from '../data/scenarios';
import { Component, lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { data } from '../data/scenario';
import { FAMILY_REPLIES } from '../data/story';
import { gradeMission, STAR_THRESHOLDS, whatIf, type Grade, type WhatIfRow } from '../engine/nova';
import { clockAt, formatDuration } from '../engine/time';
import { prefersReducedMotion, useStore } from '../state/store';

const loadScene = () => import('./ReturnScene3D');
const ReturnScene3D = lazy(loadScene);
/** 3D dosyasını (≈545 kB) final açılmadan önce, sayfa sakinleşince indir. */
export function preloadReturnScene() {
  loadScene().catch(() => {});
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('[Aurora] 3D sahne açılamadı, 2D final gösteriliyor:', error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const ok = !!(c.getContext('webgl2') || c.getContext('webgl'));
    if (!ok) console.warn('[Aurora] Bu tarayıcıda WebGL yok; 3D sahne atlandı.');
    return ok;
  } catch (e) {
    console.warn('[Aurora] WebGL denetimi başarısız:', e);
    return false;
  }
}

const signed = (n: number, unit = '') => (n === 0 ? '±0' : `${n > 0 ? '+' : '−'}${Math.abs(n)}${unit}`);

/** "Ne olurdu?": aynı başlangıçtan 4 varyantın sonucu, sizin sonucunuza göre farkıyla. */
function WhatIfTable({ rows }: { rows: WhatIfRow[] }) {
  const mineBetter = rows.find((r) => r.mine)?.dOxygen ?? 0;
  return (
    <details open className="mt-3 rounded-xl border border-ice/40 bg-ice/5 p-3">
      <summary className="cursor-pointer text-sm font-bold">Ne olurdu? · aynı başlangıçtan {rows.length} alternatif</summary>
      <table className="mt-2 w-full text-[12px]">
        <caption className="sr-only">Alternatif planların sizin sonucunuza göre farkı</caption>
        <thead className="text-left text-[11.5px] uppercase tracking-wider text-muted">
          <tr>
            <th className="py-1 pr-2 font-semibold">Plan</th>
            <th className="py-1 pr-2 text-right font-semibold">Varış</th>
            <th className="py-1 pr-2 text-right font-semibold">Süre</th>
            <th className="py-1 pr-2 text-right font-semibold">Enerji</th>
            <th className="py-1 text-right font-semibold">O₂</th>
          </tr>
        </thead>
        <tbody className="num">
          {rows.map((r) =>
            !r.feasible ? (
              <tr key={r.id} className="border-t border-line/60 text-muted">
                <td className="py-1 pr-2 font-sans">{r.label}</td>
                <td colSpan={4} className="py-1 text-right font-sans">— bu koşullarda ayrılışa götürmez</td>
              </tr>
            ) : (
            <tr key={r.id} className={`border-t border-line/60 ${r.mine ? 'bg-gold/10' : ''}`}>
              <td className="py-1 pr-2 font-sans">
                {r.label}
                {r.mine && <span className="ml-1 text-gold">● sizin seçiminiz</span>}
              </td>
              <td className="py-1 pr-2 text-right">{r.arrival}</td>
              <td className="whitespace-nowrap py-1 pr-2 text-right">{r.mine ? `${r.durationMin} dk` : signed(r.dMin, ' dk')}</td>
              <td className="py-1 pr-2 text-right">{r.mine ? r.energy - r.dEnergy : signed(r.dEnergy)}</td>
              <td className="py-1 text-right">{r.mine ? r.oxygen - r.dOxygen : signed(r.dOxygen)}</td>
            </tr>
            ),
          )}
        </tbody>
      </table>
      <p className="mt-1.5 text-[12px] text-muted">
        Diğer satırlar sizin sonucunuza göre farktır (her biri NOVA'nın o seçimle bulduğu en iyi sıralama).
        {mineBetter > 0 && ` Aynı seçimlerle daha iyi bir sıra ${mineBetter} O₂ daha bırakırdı.`}
      </p>
    </details>
  );
}

/** Görev karnesi; (i) düğmesi her kalemin nasıl hesaplandığını açar. */
function ScoreCard({ grade }: { grade: Grade }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mt-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-bold">
          Görev karnesi · <span className="num text-gold">{grade.score}/100</span>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? 'Puan ayrıntılarını gizle' : 'Puan ayrıntılarını göster'}
            title="Puanlar nasıl hesaplandı?"
            className={`pointer-events-auto inline-flex h-6 w-6 items-center justify-center rounded-full border text-[12px] font-bold italic leading-none ${
              open ? 'border-gold bg-gold text-space-950' : 'border-gold/70 text-gold hover:bg-gold/20'
            }`}
          >
            i
          </button>
        </span>
        <span className="text-xl text-gold" aria-label={`${grade.stars} / 3 yıldız, ${grade.score} puan`}>
          {'★'.repeat(grade.stars)}
          <span className="text-muted">{'☆'.repeat(3 - grade.stars)}</span>
        </span>
      </div>
      <ul className="mt-2 space-y-1 text-[12.5px]" aria-label="Puan dökümü">
        {grade.parts.map((p) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3.2rem] items-center gap-2">
            <span className="text-muted">{p.id === 'family' ? `🎄 ${p.label}` : p.label}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-space-950" aria-hidden="true">
              <span className="block h-full rounded-full bg-gold" style={{ width: `${(p.points / p.max) * 100}%` }} />
            </span>
            <span className="num text-right">{p.id === 'family' ? `+${p.points}` : `${p.points}/${p.max}`}</span>
          </li>
        ))}
      </ul>
      {open && (
        <div id={panelId} className="mt-2 rounded-lg border border-gold/30 bg-space-950/80 p-2.5 text-[12.5px]">
          <p className="font-semibold text-gold">Puanlar nasıl hesaplandı?</p>
          <dl className="mt-1.5 space-y-1.5">
            {grade.parts.map((p) => (
              <div key={p.id}>
                <dt className="font-semibold">
                  {p.label} <span className="num text-gold">{p.id === 'family' ? `+${p.points}` : `${p.points}/${p.max}`}</span>
                </dt>
                <dd className="text-muted">{p.detail}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-muted">
            Her kalem tam sayıya yuvarlanır; toplam, görünen sayıların toplamıdır ({grade.parts.map((p) => p.points).join(' + ')} ={' '}
            {grade.parts.reduce((a, p) => a + p.points, 0)}
            {grade.parts.reduce((a, p) => a + p.points, 0) > grade.score ? `, 100 ile sınırlı → ${grade.score}` : ''}). Yıldız: ★★★ ≥ {STAR_THRESHOLDS.three}, ★★ ≥ {STAR_THRESHOLDS.two}, altı ★.
          </p>
        </div>
      )}
      <ul className="mt-2 space-y-0.5 text-[12px]">
        {grade.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p className="mt-1 text-[11.5px] text-muted">★★★ ≥ {STAR_THRESHOLDS.three} · ★★ ≥ {STAR_THRESHOLDS.two} · ★ altı. Puanlar aynı başlangıçtan mümkün olan en iyi sonuca göre ölçeklenir.</p>
    </div>
  );
}

const CONFETTI_COLORS = ['#fbbf24', '#7dd3fc', '#f8fafc', '#68d391'];

export function FinaleOverlay() {
  const { state, dispatch } = useStore();
  const finale = state.finale;
  const s = state.current;
  const grade = useMemo(() => (finale ? gradeMission(data, s) : null), [finale, s]);
  const alternatives = useMemo(() => (finale ? whatIf(data, s) : []), [finale, s]);
  const reduced = prefersReducedMotion();
  const has3D = useMemo(() => webglAvailable(), []);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (finale) heading.current?.focus();
  }, [finale]);

  if (!finale) return null;
  const depart = s.departedAtMin ?? s.elapsedMin;
  const arrivalMin = finale.arrivalMin;
  const deadlineArrival = data.mission.departure_deadline_min + data.mission.return_duration_min;
  const early = deadlineArrival - arrivalMin;
  const commsUp = s.modules.comms?.status === 'nominal';
  const usedParts = data.inventory.filter((p) => s.inventory[p.id] < p.quantity).map((p) => p.name);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="finale-title" className="fixed inset-0 z-40 overflow-y-auto bg-space-950">
      {has3D && (
        <SceneBoundary>
          <Suspense fallback={null}>
            <ReturnScene3D reducedMotion={reduced} />
          </Suspense>
        </SceneBoundary>
      )}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {!reduced &&
          Array.from({ length: 40 }, (_, i) => (
            <span
              key={i}
              className="confetti"
              style={{
                left: `${(i * 37) % 100}%`,
                background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDuration: `${5 + (i % 7)}s`,
                animationDelay: `${(i % 10) * 0.4}s`,
                opacity: 0.8,
              }}
            />
          ))}
      </div>

      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col justify-end gap-4 p-4 pt-[50vh] pb-10 sm:p-6 sm:pt-[50vh] md:max-w-none md:flex-row md:items-end md:justify-between md:px-8 md:pt-6">
        <div className="fade-in max-w-md rounded-2xl border border-gold/50 bg-space-950/75 p-5 backdrop-blur">
          <p className="text-[12px] font-semibold uppercase tracking-widest text-gold">Görev başarılı · <span lang="en">Mission: Home for Christmas</span></p>
          {state.scenarioId !== 'base' && (
            <p className="mt-0.5 text-[12px] font-semibold text-warn">⚠ {scenarioById(state.scenarioId).name} · {scenarioById(state.scenarioId).change}</p>
          )}
          <h2 id="finale-title" ref={heading} tabIndex={-1} className="mt-1 text-2xl font-extrabold leading-tight outline-none">
            Kapsül ayrıldı {clockAt(data, depart)} UTC → Varış {clockAt(data, arrivalMin)} UTC
          </h2>
          <p className="mt-1 text-sm text-muted">
            Noel sabahı 06:00 hedefinden <strong className="text-snow">{formatDuration(early)}</strong> önce evde. 🎄
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
            <div className="rounded-lg border border-line p-2">
              <dt className="text-muted">Onarım süresi</dt>
              <dd className="num text-base font-bold">{s.elapsedMin} dk</dd>
            </div>
            <div className="rounded-lg border border-line p-2">
              <dt className="text-muted">Kalan enerji</dt>
              <dd className="num text-base font-bold">{s.energy}</dd>
            </div>
            <div className="rounded-lg border border-line p-2">
              <dt className="text-muted">Kalan O₂</dt>
              <dd className="num text-base font-bold">{s.oxygen}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[12px] text-muted">
            Robot bataryaları: {data.bots.map((b) => `${b.name} ${s.bots[b.id].battery}`).join(' · ')}
            <br />
            Kullanılan parçalar: {usedParts.join(', ')}
          </p>
          {grade && <ScoreCard grade={grade} />}
          {alternatives.length > 0 && <WhatIfTable rows={alternatives} />}
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET' })}
            className="pointer-events-auto mt-4 w-full rounded-xl bg-ice px-4 py-2.5 font-bold text-space-950 hover:brightness-110"
          >
            ⟲ Yeniden dene (sıfırla)
          </button>
        </div>

        <ul className="max-w-sm space-y-2 md:w-72 md:shrink-0">
          {data.crew.map((c, i) => (
            <li
              key={c.id}
              className="fade-in rounded-xl border border-line bg-space-950/75 p-3 backdrop-blur"
              style={{ animationDelay: `${1.2 + i * 0.9}s` }}
            >
              <div className="text-[13px] font-semibold">
                {c.name} <span className="font-normal text-muted">· {roleLabel(c.role)}</span>
              </div>
              <p className="text-[13px] italic text-gold">“{c.family_message}”</p>
              {commsUp && <p className="text-[12px] text-ice">📡 “{FAMILY_REPLIES[c.id]}”</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
