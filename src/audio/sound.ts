/**
 * Noel sesleri: dosya veya ağ isteği yok, tarayıcının Web Audio motoruyla üretilir.
 * Varsayılan AÇIK (Jingle Alarmı); tarayıcı ilk tıklama/tuşa kadar ses çaldırmaz, motor o anda başlar.
 * "Sessize al" tercihi bu cihazda hatırlanır (localStorage, ağ yok).
 */
let ctx: AudioContext | null = null;
/** Ana çıkış: sınırlayıcı (kompresör) sayesinde üst üste binen notalar bozulmaz. */
let master: AudioNode | null = null;
const PREF_KEY = 'aurora26-sound';

function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}
let enabled = typeof window !== 'undefined' ? readPref() : false;

// Üst çubuk ve Alarmlar panelindeki düğmeler aynı durumu gösterir.
const listeners = new Set<() => void>();
export function subscribeSound(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((f) => f());

export function isSoundEnabled(): boolean {
  return enabled;
}

/**
 * Tarayıcı ses motorunu askıya alabilir (sekme arka plana geçince, uyku sonrası, başka uygulama sesi alınca;
 * Safari'de "interrupted"). Her çalmadan önce ve her kullanıcı etkileşiminde yeniden başlatılır.
 */
function ensureRunning(): void {
  if (ctx && ctx.state !== 'running') ctx.resume().catch((e) => console.warn('[Aurora] Ses motoru başlatılamadı:', e));
}

function ensureContext(): boolean {
  if (ctx) return true;
  try {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Bu tarayıcıda Web Audio yok');
    ctx = new Ctor();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.knee.value = 0;
    limiter.release.value = 0.2;
    const gain = ctx.createGain();
    gain.gain.value = 1.2;
    gain.connect(limiter);
    limiter.connect(ctx.destination);
    master = gain;
    ctx.addEventListener('statechange', () => console.info('[Aurora] Ses motoru durumu:', ctx?.state));
    console.info('[Aurora] Ses motoru hazır ·', ctx.sampleRate, 'Hz');
    return true;
  } catch (e) {
    console.warn('[Aurora] Ses açılamadı:', e);
    ctx = null;
    return false;
  }
}

let gestureHooked = false;
let unlocked = false;
let onUnlock: (() => void) | null = null;
function hookGestures(): void {
  if (gestureHooked || typeof window === 'undefined') return;
  gestureHooked = true;
  const wake = () => {
    if (!enabled) return;
    const first = !unlocked;
    if (!ensureContext()) return;
    ensureRunning();
    unlocked = true;
    if (first) onUnlock?.();
  };
  // Tarayıcılar sesi yalnızca kullanıcı hareketinden sonra çaldırır (Safari: tıklama/dokunma/tuş).
  for (const ev of ['pointerdown', 'click', 'touchend', 'keydown']) window.addEventListener(ev, wake, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });
}

/** Uygulama açılırken çağrılır. Ses açıksa ilk kullanıcı hareketinde motor başlar ve `firstUnlock` çalışır. */
export function initSound(firstUnlock: () => void): void {
  onUnlock = firstUnlock;
  hookGestures();
}

/** Sesi açar/kapatır (sessize al). Ses motoru başlatılamazsa false döner. */
export function setSoundEnabled(on: boolean): boolean {
  enabled = on;
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch {
    /* gizli mod: tercih yalnızca bu oturumda */
  }
  hookGestures();
  if (!on) {
    // Gerçek sessizlik: çalmakta olan notalar da hemen kesilir.
    void ctx?.suspend().catch(() => {});
    emit();
    return false;
  }
  const ok = ensureContext();
  if (ok) {
    ensureRunning();
    unlocked = true;
  } else enabled = false;
  emit();
  return ok;
}

/** Zil sesi: temel ton + yüksek armonik, hızlı sönümlenen zarf. */
let bellErrorLogged = false;
function bell(freq: number, at: number, dur = 0.9, vol = 0.3) {
  try {
    bellInner(freq, at, dur, vol);
  } catch (e) {
    if (!bellErrorLogged) console.warn('[Aurora] Ses çalınamadı:', e);
    bellErrorLogged = true;
  }
}

function bellInner(freq: number, at: number, dur: number, vol: number) {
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
    o.connect(g);
    g.connect(out);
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

/** Kızak zilleri: yüksek frekanslı kısa gürültü patlamaları (çıngırak). */
let noiseBuf: AudioBuffer | null = null;
function sleighBells(at: number, shakes = 10, vol = 0.22) {
  if (!ctx || !master) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  }
  for (let i = 0; i < shakes; i++) {
    const t0 = ctx.currentTime + at + i * 0.085;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6500 + (i % 3) * 900;
    bp.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol * (i % 2 ? 0.7 : 1), t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + 0.12);
  }
}

/**
 * Jingle Alarmı: kritik uyarı. İki tonlu uyarı ("di-da di-da"), ardından Noel çanı ve kızak zilleri.
 * Kırmızı alarmlarla birlikte çalar; "Sessize al" ile susturulur.
 */
export function playCriticalAlarm(): void {
  if (!enabled || !ctx) return;
  ensureRunning();
  [0, 0.36].forEach((t) => {
    bell(987.77, t, 0.22, 0.3);
    bell(739.99, t + 0.18, 0.22, 0.3);
  });
  // Noel çanı (alçak kilise çanı + beşli)
  bell(392, 0.8, 1.8, 0.3);
  bell(587.33, 0.8, 1.4, 0.16);
  sleighBells(0.8, 12);
}
