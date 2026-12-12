import { sameResourcesAsBase } from '../data/scenarios';
import { useMemo } from 'react';
import { data } from '../data/scenario';
import { TRAP_QUEUE } from '../data/story';
import { adviseQueue, recommendVariants, type AdviceLevel } from '../engine/nova';
import { formatDuration } from '../engine/time';
import { useStore } from '../state/store';
import { Panel } from './ui';

const ADVICE_STYLE: Record<AdviceLevel, string> = {
  ok: 'border-ok/50 bg-ok/10',
  info: 'border-ice/30 bg-ice/5',
  warn: 'border-warn/50 bg-warn/10',
  critical: 'border-crit/70 bg-crit/15 font-semibold',
};
const ADVICE_ICON: Record<AdviceLevel, string> = { ok: '✓', info: '💡', warn: '⚠', critical: '⛔' };

export function NovaPanel() {
  const { state, dispatch, projection } = useStore();
  const s = state.current;
  const variants = useMemo(() => recommendVariants(data, s), [s]);
  const anyFeasible = variants.some((v) => v.result);
  const best = variants.find((v) => v.recommended && v.result);
  const advice = useMemo(() => adviseQueue(data, s, state.queue, projection), [s, state.queue, projection]);
  const busy = state.executing || s.departed;
  const nothingDone = s.completed.length === 0;

  return (
    <Panel title="NOVA · yerel yapay zekâ çekirdeği" icon="✨" id="nova" right={<span className="text-[12px] text-muted">öneri sunar, karar sizde</span>}>
      <div className="space-y-2" aria-live="polite">
        {nothingDone && state.queue.length === 0 && (
          <p className="rounded-lg border border-ice/30 bg-ice/5 p-2 text-[12.5px]">
            <span aria-hidden="true">💬 </span>
            {data.nova_messages[0].message} Telemetri: güç 28 V → 19 V, CO₂ 3 → 8, yönelim hatası 1° → 12°. Ortak kök neden güç hattı; tüm onarımlar
            sigorta değişimini bekliyor.
          </p>
        )}
        {advice.map((a, i) => (
          <p key={i} className={`rounded-lg border p-2 text-[12.5px] ${ADVICE_STYLE[a.level]}`}>
            <span aria-hidden="true">{ADVICE_ICON[a.level]} </span>
            {a.text}
          </p>
        ))}
      </div>

      <h3 className="mt-3 mb-1 text-[12px] font-semibold uppercase tracking-wider text-muted">Alternatif planlar (mevcut durumdan)</h3>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full text-[12px]">
          <caption className="sr-only">NOVA'nın hesapladığı plan varyantları</caption>
          <thead>
            <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
              <th className="py-1 pr-2">Plan</th>
              <th className="py-1 pr-2 text-right">Süre</th>
              <th className="py-1 pr-2 text-right">Varış</th>
              <th className="py-1 pr-2 text-right">Enerji</th>
              <th className="py-1 pr-2 text-right">O₂</th>
              <th className="py-1"><span className="sr-only">Yükle</span></th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id} className={`border-t border-line ${v.recommended ? 'bg-gold/10' : ''}`}>
                <td className="py-1.5 pr-2">
                  <div className="font-semibold">
                    {v.label} {v.recommended && <span className="text-gold">★ önerilen</span>}
                  </div>
                  <div className="text-[12px] text-muted">{v.result ? v.note : nothingDone ? 'Bu koşullarda mümkün değil' : 'Artık mümkün değil'}</div>
                </td>
                {v.result ? (
                  <>
                    <td className="num whitespace-nowrap py-1.5 pr-2 text-right" title={formatDuration(v.durationMin!)}>
                      {v.durationMin} dk
                    </td>
                    <td className="num py-1.5 pr-2 text-right">{v.arrival}</td>
                    <td className="num py-1.5 pr-2 text-right">{v.energy}</td>
                    <td className="num py-1.5 pr-2 text-right">{v.oxygen}</td>
                    <td className="py-1.5 text-right">
                      {v.result.commands.length === 0 ? (
                        <span className="whitespace-nowrap text-[12.5px] text-ok">✓ hazır</span>
                      ) : (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${v.label} planını kuyruğa yükle`}
                        onClick={() => dispatch({ type: 'QUEUE_LOAD', cmds: v.result!.commands, label: `NOVA planı: ${v.label}` })}
                        className="whitespace-nowrap rounded-md border border-ice/60 px-2 py-0.5 text-[12.5px] text-ice hover:bg-ice/10 disabled:opacity-40"
                      >
                        Yükle
                      </button>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={5} className={`py-1.5 text-right text-[12.5px] ${anyFeasible ? 'text-muted' : 'text-crit'}`}>
                    {anyFeasible ? '— uygulanamaz' : '⛔ çözüm yok'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2">
        <span className="w-full text-[12px] uppercase tracking-wider text-muted">Senaryo ön ayarları (yalnızca kuyruğu doldurur)</span>
        {sameResourcesAsBase(state.scenarioId) && (
        <button
          type="button"
          disabled={busy || !nothingDone}
          onClick={() => dispatch({ type: 'QUEUE_LOAD', cmds: TRAP_QUEUE, label: 'Tuzak senaryosu: yaşam destek ertelendi, iletişim eklendi' })}
          className="rounded-md border border-warn/60 px-2 py-1 text-[12px] text-warn hover:bg-warn/10 disabled:opacity-40"
        >
          ⚠ Tuzağı göster
        </button>
        )}
        <button
          type="button"
          disabled={busy || !nothingDone || !best}
          onClick={() =>
            best?.result &&
            dispatch({ type: 'QUEUE_LOAD', cmds: best.result.commands, label: `NOVA'nın en iyi planı: ${best.label} (${best.durationMin} dk)` })
          }
          className="rounded-md border border-ok/60 px-2 py-1 text-[12px] text-ok hover:bg-ok/10 disabled:opacity-40"
        >
          ✓ Optimal planı yükle
        </button>
      </div>
    </Panel>
  );
}
