import { Garland } from './Chrome';
import { useEffect, useState } from 'react';
import { data } from '../data/scenario';
import { oxygenRate } from '../engine/state';
import { clockAt, formatDuration } from '../engine/time';
import { useStore } from '../state/store';
import { runDemo, stopDemo } from '../state/demo';
import { activateScenario, SCENARIOS, type ScenarioId } from '../data/scenarios';
import { isSoundEnabled, playLight, setSoundEnabled } from '../audio/sound';

function useAnimatedMinute(): number {
  const { state } = useStore();
  const [min, setMin] = useState(state.current.elapsedMin);
  useEffect(() => {
    const a = state.anim;
    if (!a || a.dur === 0) {
      setMin(state.current.elapsedMin);
      return;
    }
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - a.start) / a.dur);
      setMin(Math.round(a.from + (a.to - a.from) * t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.anim, state.current.elapsedMin]);
  return min;
}

function Stat({ label, value, sub, tone = 'text-snow' }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[12px] uppercase tracking-wider text-muted">{label}</span>
      <span className={`num text-lg font-semibold ${tone}`}>{value}</span>
      {sub && <span className="text-[12px] text-muted">{sub}</span>}
    </div>
  );
}

export function TopBar() {
  const { state, dispatch, getState } = useStore();
  const s = state.current;
  const min = useAnimatedMinute();
  const [sound, setSound] = useState(isSoundEnabled());
  const demoOn = state.demoCaption !== null;
  const r = data.resources;
  const deadline = data.mission.departure_deadline_min;
  const remaining = deadline - min;
  const rate = oxygenRate(data, s);
  const energyTone = s.energy < r.minimum_energy_at_departure ? 'text-crit' : 'text-snow';
  const oxyTone = s.oxygen < r.minimum_oxygen_at_departure ? 'text-crit' : rate > 1 ? 'text-warn' : 'text-ok';
  const safe = data.crew.filter((c) => c.status === 'safe').length;

  return (
    <header className="relative z-10 border-b border-line bg-space-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <div className="mr-2 flex items-center gap-2.5">
          <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
            <path d="M32 10 L46 34 H38 L50 52 H14 L26 34 H18 Z" fill="#2F855A" />
            <polygon points="32,4 34.5,10 41,10 36,14 38,20 32,16.5 26,20 28,14 23,10 29.5,10" fill="#FBBF24" />
          </svg>
          <div className="leading-tight">
            <h1 className="text-[15px] font-bold tracking-wide">AURORA-26 · EVE DÖNÜŞ GÖREV KONTROLÜ</h1>
            <p className="text-[12px] text-muted">Dünya Görev Kontrol · NOVA çekirdeği çevrimiçi · Kurgusal simülasyon</p>
          </div>
        </div>

        <Stat label="Simülasyon saati" value={`${clockAt(data, min)} UTC`} sub={`24→25 Aralık · T+${min} dk`} tone="text-ice" />
        <Stat
          label="Son ayrılışa"
          value={formatDuration(remaining)}
          sub={`Sınır ${clockAt(data, deadline)} UTC`}
          tone={remaining < 60 ? 'text-crit' : 'text-snow'}
        />
        <Stat label="İstasyon enerjisi" value={`${s.energy}`} sub={`ayrılış için ≥ ${r.minimum_energy_at_departure}`} tone={energyTone} />
        <Stat label="Oksijen" value={`${s.oxygen}`} sub={`tüketim ${rate}/dk ${rate > 1 ? '· arızalı' : '· normal'} · ≥ ${r.minimum_oxygen_at_departure}`} tone={oxyTone} />
        <Stat label="Mürettebat" value={`${safe}/${data.crew.length}`} sub="güvende" tone="text-ok" />

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[12px] text-muted">
            Senaryo
            <select
              value={state.scenarioId}
              disabled={state.executing}
              onChange={(e) => {
                const id = e.target.value as ScenarioId;
                if (demoOn) stopDemo(dispatch);
                activateScenario(id);
                dispatch({ type: 'SET_SCENARIO', id });
              }}
              className={`rounded-lg border bg-space-950 px-2 py-1.5 text-sm text-snow ${state.scenarioId === 'base' ? 'border-line' : 'border-warn/70'}`}
            >
              {SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
            <input
              type="checkbox"
              checked={state.instant}
              onChange={(e) => dispatch({ type: 'SET_INSTANT', value: e.target.checked })}
              className="accent-ice"
            />
            Anında çalıştır
          </label>
          <button
            type="button"
            aria-pressed={sound}
            title="Noel sesleri (varsayılan kapalı)"
            onClick={() => {
              const ok = setSoundEnabled(!sound);
              setSound(ok);
              if (ok) playLight(5);
              else if (!sound) dispatch({ type: 'NOTIFY', level: 'warn', title: 'Ses açılamadı', text: 'Bu tarayıcı sayfa seslerini engelliyor.' });
            }}
            className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2"
          >
            {sound ? '🔔 Ses açık' : '🔕 Ses kapalı'}
          </button>
          {demoOn ? (
            <button
              type="button"
              onClick={() => stopDemo(dispatch)}
              className="rounded-lg border border-gold/60 px-3 py-1.5 text-sm text-gold hover:bg-gold/10"
            >
              ■ Demoyu durdur
            </button>
          ) : (
            <button
              type="button"
              title="Senaryoyu baştan sona otomatik oynatır: tuzak → NOVA planı → ayrılış"
              onClick={() => void runDemo(dispatch, getState)}
              className="rounded-lg border border-gold/60 px-3 py-1.5 text-sm text-gold hover:bg-gold/10"
            >
              ▶ Otomatik demo
            </button>
          )}
          <button
            type="button"
            onClick={() => dispatch({ type: 'UNDO' })}
            disabled={state.history.length === 0 || state.executing || s.departed}
            className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2 disabled:opacity-40"
          >
            ↶ Geri al
          </button>
          <button
            type="button"
            onClick={() => {
              if (demoOn) stopDemo(dispatch);
              dispatch({ type: 'RESET' });
            }}
            className="rounded-lg border border-ice/50 px-3 py-1.5 text-sm text-ice hover:bg-ice/10"
          >
            ⟲ Sıfırla
          </button>
        </div>
      </div>
      <Garland />
    </header>
  );
}
