import { actionById, botById, data } from '../data/scenario';
import { clockAt } from '../engine/time';
import { useStore } from '../state/store';
import { Panel } from './ui';

export function PlanQueue() {
  const { state, dispatch, projection } = useStore();
  const q = state.queue;
  const fs = projection.finalState;
  const lastValid = projection.steps.filter((s) => s.valid).length;
  const ponr = projection.steps.findIndex((s, i) => s.valid && !s.reachableAfter && (i === 0 || projection.steps[i - 1].reachableAfter));
  const departed = state.current.departed;

  return (
    <Panel
      title="Plan kuyruğu · projeksiyon"
      icon="🗂"
      id="queue"
      right={<span className="text-[12px] text-muted">{q.length} komut · sıralı yürütme</span>}
    >
      {q.length === 0 ? (
        <p className="text-sm text-muted">
          Kuyruk boş. Görev panosundan <strong className="text-ice">+ Plana ekle</strong> ile komut ekleyin ya da NOVA'nın önerdiği planı yükleyin.
          Her adımın süre, enerji, O₂ ve batarya etkisi burada çalıştırmadan önce hesaplanır.
        </p>
      ) : (
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
            <caption className="sr-only">Planlanan komutlar ve öngörülen etkileri</caption>
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wider text-muted">
                <th className="py-1 pr-1">#</th>
                <th className="py-1 pr-2">Görev · robot</th>
                <th className="py-1 pr-2">Saat (UTC)</th>
                <th className="py-1 pr-2 text-right">Enerji</th>
                <th className="py-1 pr-2 text-right">O₂</th>
                <th className="py-1 pr-2 text-right">Batarya</th>
                <th className="py-1"><span className="sr-only">İşlemler</span></th>
              </tr>
            </thead>
            <tbody>
              {projection.steps.map((st, i) => {
                const a = actionById(data, st.command.action_id);
                const b = botById(data, st.command.bot_id);
                const isPonr = i === ponr;
                const unreachable = st.valid && !st.reachableAfter;
                const running = state.executing && i === 0 && state.anim;
                return (
                  <tr
                    key={`${i}-${st.command.action_id}`}
                    className={`border-t border-line align-top ${!st.valid ? 'bg-warn/5' : ''} ${unreachable ? 'bg-crit/10' : ''} ${
                      running ? 'bg-gold/10' : ''
                    }`}
                  >
                    <td className="num py-1.5 pr-1 text-muted">{i + 1}</td>
                    <td className="py-1.5 pr-2">
                      <div className="font-semibold">
                        {st.valid ? <span className="text-ok" aria-label="geçerli">✓ </span> : <span className="text-warn" aria-label="geçersiz">✗ </span>}
                        {a?.name ?? st.command.action_id}
                      </div>
                      <div className="text-[12.5px] text-muted">{b?.name ?? st.command.bot_id}</div>
                      {!st.valid && (
                        <ul className="mt-0.5 text-[12.5px] text-warn">
                          {st.rejections.map((r) => (
                            <li key={r.code + (r.ref ?? '')}>{r.message}</li>
                          ))}
                          <li className="text-muted">Bu adım kaynak tüketmez, atlanır.</li>
                        </ul>
                      )}
                      {isPonr && (
                        <div className="mt-0.5 text-[12.5px] font-bold text-crit">⛔ Dönüşsüz nokta: bu adımdan sonra eve dönüş imkânsız</div>
                      )}
                    </td>
                    <td className="num py-1.5 pr-2">
                      {st.valid ? `${clockAt(data, st.startMin)}–${clockAt(data, st.endMin)}` : '—'}
                    </td>
                    <td className="num py-1.5 pr-2 text-right">
                      {st.valid ? (
                        <>
                          <div>{st.energyAfter}</div>
                          <div className="text-[12px] text-muted">{st.energyDelta}</div>
                        </>
                      ) : '—'}
                    </td>
                    <td className="num py-1.5 pr-2 text-right">
                      {st.valid ? (
                        <>
                          <div className={st.oxygenAfter < data.resources.minimum_oxygen_at_departure ? 'text-crit font-bold' : ''}>{st.oxygenAfter}</div>
                          <div className="text-[12px] text-muted">
                            {st.oxygenDelta} ({a?.duration_min} dk × {st.oxygenRate}/dk)
                          </div>
                        </>
                      ) : '—'}
                    </td>
                    <td className="num py-1.5 pr-2 text-right">{st.valid ? st.batteryAfter : '—'}</td>
                    <td className="py-1.5 whitespace-nowrap text-right">
                      <button
                        type="button"
                        aria-label={`${a?.name} yukarı taşı`}
                        disabled={i === 0 || state.executing}
                        onClick={() => dispatch({ type: 'QUEUE_MOVE', index: i, dir: -1 })}
                        className="rounded px-1.5 py-0.5 hover:bg-panel-2 disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`${a?.name} aşağı taşı`}
                        disabled={i === q.length - 1 || state.executing}
                        onClick={() => dispatch({ type: 'QUEUE_MOVE', index: i, dir: 1 })}
                        className="rounded px-1.5 py-0.5 hover:bg-panel-2 disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        aria-label={`${a?.name} kuyruktan çıkar`}
                        disabled={state.executing}
                        onClick={() => dispatch({ type: 'QUEUE_REMOVE', index: i })}
                        className="rounded px-1.5 py-0.5 text-muted hover:bg-panel-2 hover:text-snow disabled:opacity-30"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {q.length > 0 && (
        <div
          className={`mt-3 rounded-lg border p-2.5 text-[13px] ${
            projection.launch.ready ? 'border-ok/50 bg-ok/10' : ponr >= 0 ? 'border-crit/60 bg-crit/10' : 'border-line bg-space-950/60'
          }`}
          aria-live="polite"
        >
          <strong>Bu plan uygulanırsa:</strong>{' '}
          <span className="num">
            {lastValid} geçerli adım · bitiş {clockAt(data, fs.elapsedMin)} UTC · Enerji {fs.energy} (≥{data.resources.minimum_energy_at_departure}) · O₂{' '}
            {fs.oxygen} (≥{data.resources.minimum_oxygen_at_departure})
          </span>
          {projection.launch.ready ? (
            <div className="mt-1 font-bold text-ok">
              ✓ AYRILIŞA HAZIR · ayrılış {clockAt(data, fs.elapsedMin)}, varış {clockAt(data, fs.elapsedMin + data.mission.return_duration_min)} UTC
            </div>
          ) : (
            <div className="mt-1 text-muted">
              Eksik: {projection.launch.checks.filter((c) => !c.ok).map((c) => c.label).join(', ')}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={q.length === 0 || state.executing || departed}
          onClick={() => dispatch({ type: 'RUN_START' })}
          className="rounded-lg bg-ice px-3 py-1.5 text-sm font-bold text-space-950 hover:brightness-110 disabled:opacity-40"
        >
          ▶ Kuyruğu çalıştır
        </button>
        {state.executing && (
          <button type="button" onClick={() => dispatch({ type: 'RUN_STOP' })} className="rounded-lg border border-warn px-3 py-1.5 text-sm text-warn">
            ■ Durdur
          </button>
        )}
        <button
          type="button"
          disabled={q.length === 0 || state.executing}
          onClick={() => dispatch({ type: 'QUEUE_CLEAR' })}
          className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2 disabled:opacity-40"
        >
          Temizle
        </button>
      </div>
    </Panel>
  );
}
