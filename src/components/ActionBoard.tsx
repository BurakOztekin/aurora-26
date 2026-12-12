import { useEffect, useRef, useState } from 'react';
import { data, partById, type RepairAction } from '../data/scenario';
import { SKILL_LABEL } from '../data/labels';
import { validateCommand } from '../engine/validate';
import { oxygenRate } from '../engine/state';
import { useStore } from '../state/store';
import { Panel } from './ui';

function depthOf(a: RepairAction): number {
  if (a.depends_on.length === 0) return 0;
  return 1 + Math.max(...a.depends_on.map((d) => depthOf(data.repair_actions.find((x) => x.id === d)!)));
}

const STAGES = (() => {
  const map = new Map<number, RepairAction[]>();
  for (const a of data.repair_actions) {
    const d = depthOf(a);
    map.set(d, [...(map.get(d) ?? []), a]);
  }
  return [...map.entries()].sort((x, y) => x[0] - y[0]);
})();

const defaultBot = (a: RepairAction) => data.bots.find((b) => b.skills.includes(a.required_skill))?.id ?? data.bots[0].id;

const NOVA_HINT: Record<string, string> = {
  life_fast: data.nova_messages.find((m) => m.id === 'nova_02')?.message ?? '',
  life_eco: data.nova_messages.find((m) => m.id === 'nova_02')?.message ?? '',
  comms_fix: data.nova_messages.find((m) => m.id === 'nova_03')?.message ?? '',
};

function ActionCard({ action }: { action: RepairAction }) {
  const { state, dispatch } = useStore();
  const [bot, setBot] = useState(() => defaultBot(action));
  const ref = useRef<HTMLLIElement>(null);
  const cmd = { bot_id: bot, action_id: action.id };
  const done = state.current.completed.includes(action.id);
  const rejections = done ? [] : validateCommand(data, state.current, cmd);
  const queued = state.queue.some((q) => q.action_id === action.id);
  const focused = state.focusAction === action.id;
  const departed = state.current.departed;
  // O₂ maliyeti sabit değil: komuttan önceki duruma göre 2/dk (arızalı) ya da 1/dk
  const o2Rate = oxygenRate(data, state.current);

  useEffect(() => {
    if (focused && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ref.current.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [focused]);

  const alt = action.exclusive_with?.length;
  const optional = !data.launch_requirements.required_module_ids.includes(action.module_id);
  const parts = Object.entries(action.parts_required)
    .map(([p, n]) => `${partById(data, p)?.name ?? p}${n > 1 ? ' ×' + n : ''}`)
    .join(', ');

  let chip: { text: string; cls: string };
  if (done) chip = { text: '✓ Tamamlandı', cls: 'text-ok border-ok/40 bg-ok/10' };
  else if (rejections.length === 0) chip = { text: '▶ Hazır', cls: 'text-ice border-ice/40 bg-ice/10' };
  else chip = { text: '🔒 Kilitli', cls: 'text-muted border-line bg-space-950' };

  return (
    <li
      ref={ref}
      className={`rounded-lg border p-2.5 transition ${done ? 'border-ok/30 bg-ok/5 opacity-75' : 'border-line bg-panel-2/60'} ${
        focused ? 'ring-2 ring-gold' : ''
      }`}
      onMouseLeave={() => focused && dispatch({ type: 'FOCUS_ACTION', actionId: null })}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[14px] font-semibold leading-snug">{action.name}</h3>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[11.5px] font-bold ${chip.cls}`}>{chip.text}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap gap-1">
        {alt ? <span className="rounded bg-gold/15 px-1.5 text-[11.5px] font-bold text-gold">ALTERNATİF</span> : null}
        {optional ? (
          <span className="rounded bg-pine/30 px-1.5 text-[11.5px] font-bold text-pine-light">OPSİYONEL · aile canlı bağlantısını açar</span>
        ) : null}
        {queued && !done ? <span className="rounded bg-ice/15 px-1.5 text-[11.5px] font-bold text-ice">PLANDA</span> : null}
      </div>
      <dl className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12.5px]">
        <div title="Süre"><dt className="sr-only">Süre</dt><dd><span aria-hidden="true">⏱ </span><span className="num">{action.duration_min}</span> dk</dd></div>
        <div title="İstasyon enerjisinden düşer"><dt className="sr-only">İstasyon enerjisi</dt><dd><span aria-hidden="true">⚡ </span><span className="num">{action.energy_cost}</span> <span className="text-muted">enerji</span></dd></div>
        <div title={`Oksijen: ${action.duration_min} dk × ${o2Rate}/dk (yaşam desteği ${o2Rate === 2 ? 'arızalı' : 'onarıldı'})`}>
          <dt className="sr-only">Oksijen</dt>
          <dd><span className="num">−{action.duration_min * o2Rate}</span> <span className="text-muted">O₂</span></dd>
        </div>
        <div title="Görevi yapan robotun bataryasından düşer"><dt className="sr-only">Robot bataryası</dt><dd><span aria-hidden="true">🔋 </span><span className="num">{action.battery_cost}</span> <span className="text-muted">batarya</span></dd></div>
        <div><dt className="sr-only">Gereken yetenek</dt><dd className="text-muted">{SKILL_LABEL[action.required_skill]}</dd></div>
      </dl>
      {parts && <p className="mt-0.5 text-[12.5px] text-muted">🎁 {parts}</p>}
      {!done && rejections.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted"><span aria-hidden="true">🔒 </span>{rejections[0].message}{rejections.length > 1 ? ` (+${rejections.length - 1} neden)` : ''}</p>
      )}
      {NOVA_HINT[action.id] && !done && <p className="mt-1 text-[12.5px] text-ice/90"><span className="font-semibold">NOVA:</span> {NOVA_HINT[action.id]}</p>}
      {!done && !departed && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`bot-${action.id}`}>Robot</label>
          <select
            id={`bot-${action.id}`}
            value={bot}
            onChange={(e) => setBot(e.target.value)}
            className="rounded-md border border-line bg-space-950 px-1.5 py-1 text-[12px]"
          >
            {data.bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.skills.includes(action.required_skill) ? '' : ' (uygun değil)'}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => dispatch({ type: 'QUEUE_ADD', cmd })}
            className="rounded-md bg-ice px-2.5 py-1 text-[13px] font-semibold text-space-950 hover:brightness-110"
          >
            + Plana ekle
          </button>
          <button
            type="button"
            disabled={state.executing}
            onClick={() => dispatch({ type: 'EXECUTE', cmd })}
            className="rounded-md border border-line px-2.5 py-1 text-[13px] font-semibold text-snow hover:border-ice/60 hover:text-ice disabled:opacity-40"
          >
            Şimdi çalıştır
          </button>
        </div>
      )}
    </li>
  );
}

export function ActionBoard() {
  const { state, dispatch } = useStore();
  const filter = state.filterModule;
  const modName = filter ? data.modules.find((m) => m.id === filter)?.name : null;
  return (
    <Panel
      title="Görev panosu · robot komutları"
      icon="🛠"
      id="actions"
      right={
        filter ? (
          <button type="button" onClick={() => dispatch({ type: 'SET_FILTER', moduleId: null })} className="text-[12px] text-ice hover:underline">
            Süzgeç: {modName} ✕
          </button>
        ) : (
          <span className="text-[12px] text-muted">Bağımlılık sırasına göre</span>
        )
      }
    >
      <ol className="space-y-2.5">
        {STAGES.map(([depth, actions]) => {
          const shown = filter ? actions.filter((a) => a.module_id === filter) : actions;
          if (shown.length === 0) return null;
          return (
            <li key={depth}>
              <div className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-muted">
                Aşama {depth + 1}
                {depth > 0 && <span aria-hidden="true"> ↓</span>}
              </div>
              <ul className={`grid gap-2 ${shown.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {shown.map((a) => (
                  <ActionCard key={a.id} action={a} />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
