import type { Dataset } from '../data/scenario';

/** Simülasyon saati: meta.as_of + dakika. Gerçek saat kullanılmaz. */
export function simClock(data: Dataset, minutes: number): Date {
  return new Date(Date.parse(data.meta.as_of) + minutes * 60_000);
}

const fmt = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'UTC',
});

/** "HH:mm" (UTC). Yerel saat dilimi kullanılmaz. */
export function formatUtc(date: Date): string {
  return fmt.format(date);
}

export function clockAt(data: Dataset, minutes: number): string {
  return formatUtc(simClock(data, minutes));
}

/** 170 → "2 sa 50 dk" */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} dk`;
  if (r === 0) return `${h} sa`;
  return `${h} sa ${r} dk`;
}
