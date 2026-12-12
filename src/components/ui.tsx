import type { ReactNode } from 'react';
import { STATUS_ICON, STATUS_LABEL } from '../data/labels';

export function Panel({
  title,
  icon,
  right,
  children,
  className = '',
  id,
}: {
  title: string;
  icon?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      aria-labelledby={id ? `${id}-title` : undefined}
      className={`snowcap rounded-xl border border-line bg-panel/90 backdrop-blur-sm shadow-lg shadow-black/30 ${className}`}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h2 id={id ? `${id}-title` : undefined} className="scroll-mt-24 text-[13px] font-semibold uppercase tracking-wider text-ice">
          {icon && <span aria-hidden="true" className="mr-1.5">{icon}</span>}
          {title}
        </h2>
        {right}
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

const STATUS_STYLE: Record<string, string> = {
  critical: 'bg-crit/15 text-crit border-crit/50',
  blocked: 'bg-warn/15 text-warn border-warn/50',
  degraded: 'bg-warn/10 text-warn border-warn/40',
  nominal: 'bg-ok/10 text-ok border-ok/40',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${STATUS_STYLE[status] ?? ''}`}
    >
      <span aria-hidden="true">{STATUS_ICON[status]}</span>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function Bar({
  value,
  max,
  tone = 'ice',
  label,
}: {
  value: number;
  max: number;
  tone?: 'ice' | 'ok' | 'warn' | 'crit' | 'gold';
  label: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const color = { ice: 'bg-ice', ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit', gold: 'bg-gold' }[tone];
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-1.5 w-full overflow-hidden rounded-full bg-space-950"
    >
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Sparkline({ values, tone = '#7dd3fc', label }: { values: number[]; tone?: string; label: string }) {
  if (values.length < 2) return null;
  const w = 88;
  const h = 26;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * (w - 4) + 2},${h - 3 - ((v - min) / span) * (h - 6)}`)
    .join(' ');
  const last = pts.split(' ').pop()!.split(',');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="min-w-0 max-w-full shrink" role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke={tone} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill={tone} />
    </svg>
  );
}
