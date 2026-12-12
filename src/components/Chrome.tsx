import { useEffect, useMemo, useRef, useState } from 'react';
import { initSound, playCriticalAlarm, playJingle, playLight, playReject, playTick } from '../audio/sound';
import { checkLaunch } from '../engine/launch';
import { stopDemo } from '../state/demo';
import { scenarioById } from '../data/scenarios';
import { data, EXPECTED_DATA_SHA256, RAW_DATASET } from '../data/scenario';
import { decodePlanCode, encodePlanCode, hasSubtleCrypto, verifyDataset, type DatasetCheck } from '../security/integrity';
import { useStore, type ToastLevel } from '../state/store';

const TOAST_STYLE: Record<ToastLevel, string> = {
  ok: 'border-ok/50',
  info: 'border-ice/50',
  warn: 'border-warn/70',
  critical: 'border-crit bg-crit/20',
  family: 'border-gold/70',
};

export function Toasts() {
  const { state, dispatch } = useStore();
  useEffect(() => {
    if (state.toasts.length === 0) return;
    const t = state.toasts[0];
    const ms = t.level === 'critical' || t.level === 'warn' ? 9000 : 5000;
    const id = window.setTimeout(() => dispatch({ type: 'DISMISS_TOAST', id: t.id }), ms);
    return () => window.clearTimeout(id);
  }, [state.toasts, dispatch]);

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {state.announcement}
      </div>
      <ol className="fixed bottom-4 left-4 z-30 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
        {state.toasts.slice(-3).map((t) => (
          <li key={t.id} className={`fade-in rounded-xl border bg-panel/95 p-3 shadow-xl backdrop-blur ${TOAST_STYLE[t.level]}`}>
            <div className="flex items-start justify-between gap-2">
              <strong className={`text-[13px] ${t.level === 'critical' ? 'text-crit' : t.level === 'family' ? 'text-gold' : ''}`}>
                {t.level === 'family' ? '🎄 ' : t.level === 'critical' ? '⛔ ' : t.level === 'warn' ? '⚠ ' : ''}
                {t.title}
              </strong>
              <button
                type="button"
                aria-label="Bildirimi kapat"
                onClick={() => dispatch({ type: 'DISMISS_TOAST', id: t.id })}
                className="text-muted hover:text-snow"
              >
                ✕
              </button>
            </div>
            <p className="mt-0.5 text-[12.5px] text-snow/90">{t.text}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

const GARLAND_COLORS = ['#fbbf24', '#68d391', '#7dd3fc', '#f8fafc'];

/** Üst çubuğun altında Noel ışık zinciri (yalnızca dekor). */
export function Garland() {
  return (
    <div className="garland" aria-hidden="true">
      <div className="garland-wire" />
      {Array.from({ length: 48 }, (_, i) => {
        const c = GARLAND_COLORS[i % GARLAND_COLORS.length];
        return (
          <span
            key={i}
            className="garland-bulb"
            style={{
              left: `${(i + 0.5) * (100 / 48)}%`,
              top: i % 2 ? '7px' : '9px',
              background: c,
              color: c,
              animationDelay: `${(i % 7) * 0.4}s`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Arka planda yavaşça parlayan yıldızlar ve ara sıra bir kayan yıldız. */
export function TwinkleStars() {
  const stars = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: (i * 37.7 + 5) % 100,
        top: (i * 53.3 + 11) % 100,
        size: 7 + (i % 4) * 3,
        dur: 2.5 + (i % 5) * 0.9,
        delay: -((i * 0.73) % 4),
      })),
    [],
  );
  return (
    <div aria-hidden="true">
      {stars.map((s, i) => (
        <span
          key={i}
          className="twinkle-star"
          style={{ left: `${s.left}%`, top: `${s.top}%`, fontSize: `${s.size}px`, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` }}
        >
          ✦
        </span>
      ))}
      <span className="shooting-star" style={{ left: '8%', top: '12%' }} />
      <span className="shooting-star" style={{ left: '52%', top: '6%', animationDelay: '-5.5s', animationDuration: '13s' }} />
    </div>
  );
}

export function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        left: (i * 29.3) % 100,
        size: 8 + (i % 5) * 3,
        dur: 12 + (i % 9) * 2.5,
        delay: -((i * 1.7) % 20),
      })),
    [],
  );
  return (
    <div aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{ left: `${f.left}%`, fontSize: `${f.size}px`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

export function Briefing() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="relative z-10 border-b border-line bg-pine/20">
      <div className="mx-auto flex max-w-[1680px] items-center gap-3 px-4 py-1.5 text-[12.5px]">
        <span className="font-semibold text-pine-light">Görev brifingi:</span>
        <span>
          ① Alarmları ve telemetriyi incele → ② Robotlara komut ver ya da plan kur, NOVA'ya danış → ③ Ağacın 10 ışığını yak, kapsülü ayır.
          Mürettebat Noel sabahı 06:00 UTC'ye kadar evde olmalı.
        </span>
        <button type="button" onClick={() => setOpen(false)} aria-label="Brifingi kapat" className="ml-auto text-muted hover:text-snow">
          ✕
        </button>
      </div>
    </div>
  );
}

/** İleri seviye senaryo seçiliyken ortak senaryodan ayrı olduğunu açıkça gösterir. */
export function ScenarioBanner() {
  const { state } = useStore();
  if (state.scenarioId === 'base') return null;
  const sc = scenarioById(state.scenarioId);
  return (
    <div role="note" className="relative z-10 border-b border-warn/40 bg-warn/10">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-1.5 text-[12.5px]">
        <span className="font-semibold text-warn">⚠ İleri seviye senaryo: {sc.name.replace('İleri · ', '')}</span>
        <span className="num text-warn">{sc.change}</span>
        <span className="text-muted">{sc.summary} Kurallar aynı; ortak temel senaryodan ayrıdır.</span>
      </div>
    </div>
  );
}

export function Footer() {
  const { state, dispatch } = useStore();
  const [check, setCheck] = useState<DatasetCheck | null>(null);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    verifyDataset(RAW_DATASET, EXPECTED_DATA_SHA256).then(setCheck);
  }, []);

  const share = async () => {
    if (!hasSubtleCrypto()) return setMsg('SHA-256 bu bağlamda yok (HTTPS gerekli).');
    const c = await encodePlanCode(state.queue, EXPECTED_DATA_SHA256);
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setMsg('Plan kodu panoya kopyalandı.');
    } catch {
      setMsg('Plan kodu aşağıda; elle kopyalayın.');
    }
  };
  const load = async () => {
    const r = await decodePlanCode(code, data, EXPECTED_DATA_SHA256);
    if (r.ok) {
      dispatch({ type: 'QUEUE_LOAD', cmds: r.commands, label: 'Plan kodu doğrulandı (SHA-256)' });
      setMsg('Kod doğrulandı, kuyruğa yüklendi.');
    } else {
      setMsg(r.error);
      dispatch({ type: 'NOTIFY', level: 'warn', title: 'Plan kodu reddedildi', text: `${r.error} Kuyruk değiştirilmedi.` });
    }
  };

  return (
    <footer className="relative z-10 mx-auto mt-4 max-w-[1680px] px-4 pb-6 text-[12px] text-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
        <span>
          Veri seti SHA-256:{' '}
          {check === null && 'doğrulanıyor…'}
          {check?.state === 'ok' && (
            <span className="num text-ok" title={check.hash}>
              {check.hash.slice(0, 12)}… ✓ doğrulandı
            </span>
          )}
          {check?.state === 'mismatch' && (
            <span className="num text-warn" title={check.hash}>
              {check.hash.slice(0, 12)}… ⚠ beklenen sürümle eşleşmiyor
            </span>
          )}
          {check?.state === 'unavailable' && <span className="text-warn">doğrulanamadı (güvenli bağlam yok)</span>}
        </span>
        <span>Kurgusal simülasyon · gerçek saat değil, simülasyon saati (UTC)</span>
        <span>Jingle Web Jam 2026 · GDG on Campus TEDU</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={share}
            disabled={state.queue.length === 0}
            className="rounded-md border border-line px-2 py-1 hover:bg-panel-2 disabled:opacity-40"
          >
            Planı paylaş
          </button>
          <label htmlFor="plan-code" className="sr-only">
            Plan kodu
          </label>
          <input
            id="plan-code"
            value={code}
            maxLength={2000}
            onChange={(e) => setCode(e.target.value)}
            placeholder="AUR26.… plan kodu"
            className="num w-48 rounded-md border border-line bg-space-950 px-2 py-1 text-[12px] text-snow"
          />
          <button
            type="button"
            onClick={load}
            disabled={!code || state.executing}
            className="rounded-md border border-line px-2 py-1 hover:bg-panel-2 disabled:opacity-40"
          >
            Kodu yükle
          </button>
          {msg && (
            <span role="status" className="text-snow">
              {msg}
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}

/** Otomatik demo sırasında ekranın üstünde anlatım altyazısı. */
export function DemoCaption() {
  const { state, dispatch } = useStore();
  if (!state.demoCaption) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-30 flex justify-center px-3">
      <div className="fade-in pointer-events-auto flex max-w-2xl items-start gap-3 rounded-xl border border-gold/60 bg-space-950/95 px-4 py-2.5 shadow-xl backdrop-blur">
        <span aria-hidden="true" className="text-gold">▶</span>
        <p className="text-[13.5px] leading-snug">
          <strong className="text-gold">Otomatik demo · </strong>
          {state.demoCaption}
        </p>
        <button
          type="button"
          onClick={() => stopDemo(dispatch)}
          className="shrink-0 rounded-md border border-line px-2 py-0.5 text-[12px] text-muted hover:text-snow"
        >
          ■ Durdur
        </button>
      </div>
    </div>
  );
}

/** Durum değişikliklerini seslere çevirir (ses kapalıyken hiçbir şey çalmaz). */
export function SoundDirector() {
  const { state } = useStore();
  const lit = useMemo(() => checkLaunch(data, state.current).checks.filter((c) => c.ok).length, [state.current]);
  const prev = useRef({ lit, done: state.current.completed.length, finale: false, toast: 0 });

  // Jingle Alarmı: tarayıcı sese izin verdiği ilk anda, açık kritik alarm varsa bir kez çalar.
  const latest = useRef(state.current);
  latest.current = state.current;
  useEffect(() => {
    initSound(() => {
      const anyCritical = Object.values(latest.current.modules).some((m) => m.status === 'critical');
      if (anyCritical) window.setTimeout(playCriticalAlarm, 150);
    });
  }, []);

  useEffect(() => {
    const p = prev.current;
    const done = state.current.completed.length;
    const finale = state.finale !== null;
    const lastToast = state.toasts[state.toasts.length - 1];
    if (finale && !p.finale) playJingle();
    else if (lit > p.lit) playLight(lit);
    else if (done > p.done) playTick();
    if (lastToast && lastToast.id !== p.toast) {
      if (lastToast.level === 'critical') playCriticalAlarm();
      else if (lastToast.level === 'warn' && lastToast.title.includes('reddedildi')) playReject();
    }
    prev.current = { lit, done, finale, toast: lastToast?.id ?? p.toast };
  }, [lit, state.current, state.finale, state.toasts]);

  return null;
}
