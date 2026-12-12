import { useId } from 'react';
import { data } from '../data/scenario';
import { clockAt } from '../engine/time';
import { useStore } from '../state/store';
import { Panel } from './ui';

const W = 600;
const H = 120;
const PL = 38;
const PR = 12;
const PT = 10;
const PB = 22;

type Pt = [number, number];

function Chart({
  title,
  max,
  threshold,
  executed,
  projected,
  color,
}: {
  title: string;
  max: number;
  threshold: number;
  executed: Pt[];
  projected: Pt[];
  color: string;
}) {
  const id = useId().replace(/:/g, '');
  const deadline = data.mission.departure_deadline_min;
  const x = (m: number) => PL + (m / deadline) * (W - PL - PR);
  const y = (v: number) => PT + (1 - v / max) * (H - PT - PB);
  const path = (pts: Pt[]) => pts.map(([m, v], i) => `${i ? 'L' : 'M'}${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ty = y(threshold);
  const lastExec = executed[executed.length - 1];
  const lastProj = projected[projected.length - 1] ?? lastExec;
  const summary = `${title}: şu an ${lastExec[1]}, plan sonunda ${lastProj[1]}, eşik ${threshold}.`;

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={summary}>
        <defs>
          <clipPath id={`below-${id}`}>
            <rect x={0} y={ty} width={W} height={H - ty} />
          </clipPath>
        </defs>
        {/* ızgara */}
        {[0, 60, 120, 180, 240, 300, 360].map((m) => (
          <g key={m}>
            <line x1={x(m)} x2={x(m)} y1={PT} y2={H - PB} stroke="#26325a" strokeWidth="1" />
            <text x={x(m)} y={H - 7} textAnchor="middle" fontSize="10" fill="#a3b1c9">
              {clockAt(data, m)}
            </text>
          </g>
        ))}
        {[0, max / 2, max].map((v) => (
          <text key={v} x={PL - 5} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#a3b1c9">
            {Math.round(v)}
          </text>
        ))}
        {/* eşik */}
        <rect x={PL} y={ty} width={W - PL - PR} height={H - PB - ty} fill="#f8717114" />
        <line x1={PL} x2={W - PR} y1={ty} y2={ty} stroke="#f87171" strokeDasharray="4 3" strokeWidth="1.2" />
        <text x={W - PR - 2} y={ty - 3} textAnchor="end" fontSize="10" fill="#f87171">
          ayrılış eşiği {threshold}
        </text>
        {/* son ayrılış */}
        <line x1={x(deadline)} x2={x(deadline)} y1={PT} y2={H - PB} stroke="#fb923c" strokeWidth="1.5" />
        {/* çizgiler */}
        <path d={path(executed)} fill="none" stroke={color} strokeWidth="2.4" />
        {projected.length > 1 && <path d={path(projected)} fill="none" stroke={color} strokeWidth="2" strokeDasharray="6 4" opacity="0.85" />}
        <g clipPath={`url(#below-${id})`}>
          <path d={path(executed)} fill="none" stroke="#f87171" strokeWidth="2.6" />
          {projected.length > 1 && <path d={path(projected)} fill="none" stroke="#f87171" strokeWidth="2.4" strokeDasharray="6 4" />}
        </g>
        <circle cx={x(lastExec[0])} cy={y(lastExec[1])} r="3.5" fill={color} />
        {projected.length > 1 && (
          <text
            x={Math.min(x(lastProj[0]) + 4, W - PR - 30)}
            y={y(lastProj[1]) - 5}
            fontSize="11"
            fontWeight="bold"
            fill={lastProj[1] < threshold ? '#f87171' : color}
          >
            {lastProj[1]}
          </text>
        )}
      </svg>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

export function ResourceChart() {
  const { state, projection } = useStore();
  const s = state.current;
  const r = data.resources;
  const o2Exec: Pt[] = [[0, r.oxygen_units]];
  const enExec: Pt[] = [[0, r.energy_units]];
  for (const st of s.log) {
    o2Exec.push([st.endMin, st.oxygenAfter]);
    enExec.push([st.endMin, st.energyAfter]);
  }
  const o2Proj: Pt[] = [[s.elapsedMin, s.oxygen]];
  const enProj: Pt[] = [[s.elapsedMin, s.energy]];
  for (const st of projection.steps) {
    if (!st.valid) continue;
    o2Proj.push([st.endMin, st.oxygenAfter]);
    enProj.push([st.endMin, st.energyAfter]);
  }
  return (
    <Panel
      title="Kaynak zaman çizelgesi"
      icon="📈"
      id="chart"
      right={
        <span className="text-[12px] text-muted">
          <span className="text-snow">━</span> gerçekleşen · <span className="text-snow">┅</span> plan · <span className="text-warn">│</span> son ayrılış 04:00
        </span>
      }
    >
      <div className="grid gap-2">
        <div>
          <div className="mb-0.5 text-[12px] font-semibold text-ice">Oksijen (O₂)</div>
          <Chart title="Oksijen" max={r.oxygen_units} threshold={r.minimum_oxygen_at_departure} executed={o2Exec} projected={o2Proj} color="#7dd3fc" />
        </div>
        <div>
          <div className="mb-0.5 text-[12px] font-semibold text-gold">İstasyon enerjisi</div>
          <Chart title="Enerji" max={r.energy_units} threshold={r.minimum_energy_at_departure} executed={enExec} projected={enProj} color="#fbbf24" />
        </div>
      </div>
      <p className="mt-1 text-[12px] text-muted">
        Yaşam destek arızalıyken O₂ {r.oxygen_rate_faulted_per_min}/dk, onarımdan sonra {r.oxygen_rate_restored_per_min}/dk tükenir. Eğimdeki kırılma onarımın anıdır.
      </p>
    </Panel>
  );
}
