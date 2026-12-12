/**
 * Noel sesleri: dosya veya ağ isteği yok, tarayıcının Web Audio motoruyla üretilir.
 * Varsayılan kapalıdır; yalnızca kullanıcı "Ses" düğmesine basınca açılır.
 */
let ctx: AudioContext | null = null;
/** Ana çıkış: sınırlayıcı (kompresör) sayesinde üst üste binen notalar bozulmaz. */
let master: AudioNode | null = null;
let enabled = false;

export function isSoundEnabled(): boolean {
  return enabled;
}

/**
 * Tarayıcı ses motorunu askıya alabilir (sekme arka plana geçince, uyku sonrası, başka uygulama sesi alınca;
 * Safari'de "interrupted"). Her çalmadan önce ve her kullanıcı etkileşiminde yeniden başlatılır.
 */
function ensureRunning(): void {
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
}

let gestureHooked = false;
function hookGestures(): void {
  if (gestureHooked || typeof window === 'undefined') return;
  gestureHooked = true;
  const wake = () => {
    if (enabled) ensureRunning();
  };
  // Safari, askıdan çıkarmak için kullanıcı hareketi ister.
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  if (!on) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -18;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.knee.value = 0;
      limiter.release.value = 0.2;
      const gain = ctx.createGain();
      gain.gain.value = 1.2;
      gain.connect(limiter).connect(ctx.destination);
      master = gain;
    }
    ensureRunning();
    hookGestures();
  } catch {
    enabled = false;
  }
}

/** Zil sesi: temel ton + yüksek armonik, hızlı sönümlenen zarf. */
function bell(freq: number, at: number, dur = 0.9, vol = 0.3) {
  if (!ctx || !master) return;
  ensureRunning();
  const t0 = ctx.currentTime + at;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  out.connect(master);
  for (const [mult, level] of [
    [1, 1],
    [2.76, 0.25],
    [5.4, 0.08],
  ] as const) {
    const g = ctx.createGain();
    g.gain.value = level;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + dur);
  }
}

// Pentatonik dizi (C majör): ışık yandıkça bir basamak yükselir.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];

/** Hazırlık ağacında bir ışık yandı. */
export function playLight(index: number): void {
  if (!enabled) return;
  bell(SCALE[Math.max(0, Math.min(SCALE.length - 1, index - 1))], 0);
}

/** Görev tamamlandı: kısa, yumuşak tık. */
export function playTick(): void {
  if (!enabled) return;
  bell(1318.51, 0, 0.25, 0.14);
}

/** Komut reddedildi: alçak, iki notalı inen ton (alarm değil, uyarı). */
export function playReject(): void {
  if (!enabled) return;
  bell(392, 0, 0.35, 0.22);
  bell(311.13, 0.14, 0.45, 0.22);
}

/** Kapsül ayrıldı: geleneksel "Jingle Bells" nakaratı (1857, kamu malı). */
export function playJingle(): void {
  if (!enabled) return;
  const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
  const q = 0.24;
  const notes: [number, number][] = [
    [E, 1], [E, 1], [E, 2],
    [E, 1], [E, 1], [E, 2],
    [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
  ];
  let t = 0.15;
  for (const [f, len] of notes) {
    bell(f, t, Math.max(0.5, len * q * 1.6), 0.28);
    t += len * q;
  }
}
