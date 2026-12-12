import { SoundToggle } from './SoundToggle';
import { useMemo } from 'react';
import { actionById, data } from '../data/scenario';
import { MODULE_ICON, PART_ICON, SEVERITY_LABEL, SKILL_LABEL } from '../data/labels';
import { diagnose, fmtValue, prioritize } from '../engine/nova';
import { useStore } from '../state/store';
import { Bar, Panel, Sparkline, StatusBadge } from './ui';

const TONE: Record<string, string> = { critical: '#f87171', blocked: '#fb923c', degraded: '#fb923c', nominal: '#4ade80' };

export function ModuleGrid() {
  const { state, dispatch } = useStore();
  const diag = useMemo(() => diagnose(data), []);
  return (
    <Panel title="İstasyon modülleri" icon="🛰" id="modules">
      <ul className="grid grid-cols-2 gap-2">
        {data.modules.map((m) => {
          const ms = state.current.modules[m.id];
          const d = diag.find((x) => x.moduleId === m.id)!;
          const active = state.filterModule === m.id;
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => dispatch({ type: 'SET_FILTER', moduleId: active ? null : m.id })}
                className={`w-full rounded-lg border p-2 text-left transition hover:bg-panel-2 ${
                  active ? 'border-ice bg-panel-2' : ms.status === 'critical' ? 'border-crit/50' : 'border-line'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[13px] font-semibold leading-tight">
                    <span aria-hidden="true">{MODULE_ICON[m.id]} </span>
                    {m.name}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <StatusBadge status={ms.status} />
                  <span className="num text-[12px] text-muted">%{ms.health}</span>
                </div>
                <div className="mt-1.5">
                  <Bar value={ms.health} max={100} tone={ms.status === 'nominal' ? 'ok' : ms.status === 'critical' ? 'crit' : 'warn'} label={`${m.name} sağlık`} />
                </div>
                <div className="mt-1.5 flex items-end justify-between gap-1">
                  <span className="num shrink-0 whitespace-nowrap text-[12px]">
                    {fmtValue(ms.reading, m.unit)}
                    <span className="text-muted"> / {fmtValue(m.nominal_reading, m.unit)}</span>
                  </span>
                  <Sparkline values={d.series} tone={TONE[m.status]} label={`${m.name} telemetri: ${d.text}`} />
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-muted">Grafikler 21:35–22:00 UTC telemetrisi. Karta tıklayınca görevler o modüle süzülür.</p>
    </Panel>
  );
}

export function AlertsPanel() {
  const { state, dispatch } = useStore();
  const pri = useMemo(() => prioritize(data, state.current), [state.current]);
  const diag = useMemo(() => diagnose(data), []);
  return (
    <Panel title="Alarmlar · öncelik sırası" icon="🚨" id="alerts" right={<SoundToggle compact />}>
      {pri.length === 0 ? (
        <p className="text-sm text-ok">✓ Açık alarm yok. Tüm modüller nominal.</p>
      ) : (
        <ol className="space-y-2">
          {pri.map((p, i) => {
            const d = diag.find((x) => x.moduleId === p.moduleId);
            const crit = p.status === 'critical';
            return (
              <li
                key={p.moduleId}
                className={`rounded-lg border p-2 ${crit ? 'border-crit/60 bg-crit/10' : 'border-warn/40 bg-warn/5'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold">
                    {i + 1}. {p.name}
                  </span>
                  <StatusBadge status={p.status} />
                </div>
                {d?.log && (
                  <p className="mt-0.5 text-[12px] text-snow/90">
                    <span className="num text-muted">{d.log.time}</span>{' '}
                    <span className="text-muted">[{SEVERITY_LABEL[d.log.severity]}]</span> {d.log.message}
                  </p>
                )}
                <p className="mt-0.5 text-[12px] text-muted">{p.reasons.join(' ')}</p>
                {p.firstAction && (
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'FOCUS_ACTION', actionId: p.firstAction! })}
                    className="mt-1 text-[12px] font-semibold text-ice underline-offset-2 hover:underline"
                  >
                    İlk adım: {actionById(data, p.firstAction)?.name} →
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

export function BotsPanel() {
  const { state } = useStore();
  return (
    <Panel title="Mikro-botlar" icon="🤖" id="bots">
      <ul className="space-y-2">
        {data.bots.map((b) => {
          const bat = state.current.bots[b.id].battery;
          const busy = state.busyBot === b.id;
          return (
            <li key={b.id} className={`rounded-lg border p-2 ${busy ? 'border-gold' : 'border-line'}`}>
              <div className="flex items-center justify-between">
                <span className="font-bold tracking-wide">{b.name}</span>
                <span className={`text-[12px] font-bold ${busy ? 'text-gold' : 'text-muted'}`}>
                  {busy ? '⚙ ÇALIŞIYOR' : '● BOŞTA'}
                </span>
              </div>
              <div className="text-[12px] text-muted">{b.skills.map((s) => SKILL_LABEL[s]).join(' · ')}</div>
              <div className="mt-1 flex items-center gap-2">
                <Bar value={bat} max={b.battery_units} tone={bat < 20 ? 'warn' : 'ice'} label={`${b.name} batarya`} />
                <span className="num w-14 text-right text-[12px]">
                  {bat}/{b.battery_units}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-muted">Şarj mümkün değil. Batarya istasyon enerjisinden ayrıdır.</p>
    </Panel>
  );
}

export function InventoryPanel() {
  const { state } = useStore();
  return (
    <Panel title="Yedek parçalar" icon={PART_ICON} id="inventory">
      <ul className="grid grid-cols-1 gap-1">
        {data.inventory.map((p) => {
          const q = state.current.inventory[p.id];
          return (
            <li key={p.id} className={`flex items-center justify-between text-[13px] ${q === 0 ? 'text-muted line-through' : ''}`}>
              <span>
                <span aria-hidden="true">{PART_ICON} </span>
                {p.name}
              </span>
              <span className="num">{q === 0 ? 'Kullanıldı' : `× ${q}`}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
