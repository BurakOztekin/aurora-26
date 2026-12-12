/**
 * NOVA: kural tabanlı, açıklanabilir öneriler. Gerçek AI API'si yok.
 * NOVA hiçbir komutu kendisi çalıştırmaz.
 */
import { actionById, type Dataset } from '../data/scenario';
import { applyCommand } from './apply';
import { createInitialState, oxygenRate } from './state';
import { solve, type SolveResult } from './solver';
import { simulatePlan } from './plan';
import { clockAt, formatDuration } from './time';
import type { Command, PlanProjection, SimState } from './types';

/* ---------- Bağımlılık grafiği ---------- */

/** Bir görevin tamamlanmasını (doğrudan/dolaylı) bekleyen görevler. */
export function dependentsOf(data: Dataset, actionId: string): Set<string> {
  const out = new Set<string>();
  const stack = [actionId];
  while (stack.length) {
    const cur = stack.pop()!;
    const curModule = actionById(data, cur)?.module_id;
    for (const a of data.repair_actions) {
      if (out.has(a.id)) continue;
      const viaDep = a.depends_on.includes(cur);
      const viaModule =
        curModule !== undefined &&
        (a.required_nominal_modules ?? []).includes(curModule) &&
        Object.keys(actionById(data, cur)?.module_updates ?? {}).length > 0;
      if (viaDep || viaModule) {
        out.add(a.id);
        stack.push(a.id);
      }
    }
  }
  return out;
}

/** Görevden başlayıp bağımlılar boyunca giden en uzun süre zinciri (dk). */
export function longestChainMin(data: Dataset, actionId: string): number {
  const a = actionById(data, actionId);
  if (!a) return 0;
  let best = 0;
  for (const b of data.repair_actions) {
    if (b.depends_on.includes(actionId)) best = Math.max(best, longestChainMin(data, b.id));
  }
  return a.duration_min + best;
}

/* ---------- Teşhis ---------- */

export interface Diagnosis {
  moduleId: string;
  name: string;
  unit: string;
  first: number;
  last: number;
  series: number[];
  log?: { message: string; severity: string; time: string };
  text: string;
}

const UNIT_LABEL: Record<string, string> = { V: 'V', index: '', deg: '°', boolean_01: '', percent: '%', C: '°C' };

export function fmtValue(v: number, unit: string): string {
  if (unit === 'boolean_01') return v ? 'evet' : 'hayır';
  const u = UNIT_LABEL[unit] ?? unit;
  return `${Number.isInteger(v) ? v : v.toFixed(1)}${u ? (u.startsWith('°') || u === '%' ? u : ' ' + u) : ''}`;
}

export function diagnose(data: Dataset): Diagnosis[] {
  return data.modules.map((m) => {
    const series = data.telemetry
      .filter((t) => t.module_id === m.id)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .map((t) => t.value);
    const first = series[0] ?? m.reading;
    const last = series[series.length - 1] ?? m.reading;
    const log = data.event_logs.find((l) => l.module_id === m.id);
    const logPart = log ? ` Kayıt: “${log.message}”` : '';
    const trend =
      first === last
        ? `${fmtValue(last, m.unit)} sabit.`
        : `${fmtValue(first, m.unit)} → ${fmtValue(last, m.unit)} (son 25 dk).`;
    return {
      moduleId: m.id,
      name: m.name,
      unit: m.unit,
      first,
      last,
      series,
      log: log
        ? { message: log.message, severity: log.severity, time: log.timestamp.slice(11, 16) }
        : undefined,
      text: `${m.name}: ${trend}${logPart}`,
    };
  });
}

/* ---------- Önceliklendirme ---------- */

export interface Priority {
  moduleId: string;
  name: string;
  status: string;
  score: number;
  required: boolean;
  reasons: string[];
  firstAction?: string;
}

export function prioritize(data: Dataset, state: SimState): Priority[] {
  const required = new Set(data.launch_requirements.required_module_ids);
  const statusScore: Record<string, number> = { critical: 30, blocked: 20, degraded: 10, nominal: 0 };
  const out: Priority[] = [];

  for (const m of data.modules) {
    const st = state.modules[m.id]?.status ?? m.status;
    if (st === 'nominal') continue;
    const modActions = data.repair_actions.filter((a) => a.module_id === m.id);
    const deps = new Set<string>();
    for (const a of modActions) for (const d of dependentsOf(data, a.id)) deps.add(d);
    for (const a of modActions) deps.delete(a.id);
    const reasons: string[] = [];
    let score = statusScore[st] ?? 0;
    if (required.has(m.id)) {
      score += 100;
      reasons.push('Ayrılış için zorunlu.');
    } else {
      reasons.push('Ayrılış için zorunlu değil.');
    }
    score += deps.size * 10;
    if (deps.size >= 5) reasons.push(`Kök neden: ${deps.size} görev bu onarımı bekliyor.`);
    else if (deps.size > 0) reasons.push(`${deps.size} görev bu onarımı bekliyor.`);
    if (m.id === 'life') {
      score += 25;
      const f = data.resources.oxygen_rate_faulted_per_min;
      const r = data.resources.oxygen_rate_restored_per_min;
      reasons.push(`O₂ ${oxygenRate(data, state)}/dk tükeniyor; erken onarım her dakika ${f - r} O₂ kazandırır.`);
    }
    const pending = modActions.filter((a) => !state.completed.includes(a.id));
    const entry = pending.find((a) => a.depends_on.every((d) => state.completed.includes(d))) ?? pending[0];
    if (m.id === 'attitude' && entry) {
      reasons.push(`En uzun zincir: ${longestChainMin(data, entry.id)} dk.`);
    }
    // Güç onarımının ilk adımı taramadır
    let firstAction = entry?.id;
    if (entry && !entry.depends_on.every((d) => state.completed.includes(d))) {
      const missing = entry.depends_on.find((d) => !state.completed.includes(d));
      if (missing && actionById(data, missing)?.module_id === m.id) firstAction = missing;
    }
    out.push({ moduleId: m.id, name: m.name, status: st, score, required: required.has(m.id), reasons, firstAction });
  }
  return out.sort((a, b) => b.score - a.score);
}

/* ---------- Varyant karşılaştırma (Resource Optimizer) ---------- */

export interface VariantRow {
  id: string;
  label: string;
  note: string;
  result: SolveResult | null;
  durationMin?: number;
  departure?: string;
  arrival?: string;
  energy?: number;
  oxygen?: number;
  oxygenMargin?: number;
  energyMargin?: number;
  recommended: boolean;
}

export const VARIANTS = [
  { id: 'fast', label: 'Hızlı', note: 'En kısa süre, en çok O₂ kalır', forbid: ['life_eco', 'comms_fix'], require: [] as string[] },
  { id: 'fast_comms', label: 'Hızlı + İletişim', note: 'Ailelerle canlı bağlantı açılır', forbid: ['life_eco'], require: ['comms_fix'] },
  { id: 'eco', label: 'Eko', note: 'Enerji tasarrufu, daha çok O₂ harcar', forbid: ['life_fast', 'comms_fix'], require: [] as string[] },
  { id: 'eco_comms', label: 'Eko + İletişim', note: 'En uzun plan', forbid: ['life_fast'], require: ['comms_fix'] },
];

export function recommendVariants(data: Dataset, state: SimState): VariantRow[] {
  const rows: VariantRow[] = VARIANTS.map((v) => {
    const conflict = v.forbid.some((f) => state.completed.includes(f));
    const result = conflict ? null : solve(data, state, { forbid: v.forbid, require: v.require });
    const row: VariantRow = { id: v.id, label: v.label, note: v.note, result, recommended: false };
    if (result) {
      const fs = result.finalState;
      row.durationMin = fs.elapsedMin;
      row.departure = clockAt(data, fs.elapsedMin);
      row.arrival = clockAt(data, fs.elapsedMin + data.mission.return_duration_min);
      row.energy = fs.energy;
      row.oxygen = fs.oxygen;
      row.oxygenMargin = fs.oxygen - data.resources.minimum_oxygen_at_departure;
      row.energyMargin = fs.energy - data.resources.minimum_energy_at_departure;
    }
    return row;
  });
  const feasible = rows.filter((r) => r.result);
  if (feasible.length) {
    const best = feasible.reduce((a, b) =>
      a.durationMin! !== b.durationMin! ? (a.durationMin! < b.durationMin! ? a : b) : a.oxygen! >= b.oxygen! ? a : b,
    );
    best.recommended = true;
  }
  return rows;
}

/* ---------- Kuyruk danışmanı ---------- */

export type AdviceLevel = 'ok' | 'info' | 'warn' | 'critical';
export interface Advice {
  level: AdviceLevel;
  text: string;
}

const LIFE_ACTIONS = ['life_fast', 'life_eco'];
const name = (data: Dataset, id: string) => actionById(data, id)?.name ?? id;

export function adviseQueue(data: Dataset, state: SimState, queue: Command[], proj?: PlanProjection): Advice[] {
  if (queue.length === 0) return [];
  const projection = proj ?? simulatePlan(data, state, queue);
  const out: Advice[] = [];

  // 1) Geçersiz adımlar
  projection.steps.forEach((s, i) => {
    if (!s.valid) {
      out.push({
        level: 'warn',
        text: `${i + 1}. adım «${name(data, s.command.action_id)}» geçersiz: ${s.rejections[0]?.message}`,
      });
    }
  });

  // 2) Dönüşsüz nokta + kurtaran seçenek
  let s = state;
  let ponrIndex = -1;
  let lastSafe = state;
  for (let i = 0; i < queue.length; i++) {
    const step = projection.steps[i];
    const r = applyCommand(data, s, queue[i]);
    if (!r.ok) continue;
    if (!step.reachableAfter && ponrIndex === -1) {
      ponrIndex = i;
      lastSafe = s;
      break;
    }
    s = r.state;
    lastSafe = s;
  }
  if (ponrIndex >= 0) {
    const rescue = solve(data, lastSafe);
    const rescueText = rescue?.commands[0]
      ? ` Kurtaran seçenek: önce «${name(data, rescue.commands[0].action_id)}».`
      : '';
    out.push({
      level: 'critical',
      text: `Dönüşsüz nokta: ${ponrIndex + 1}. adım «${name(data, queue[ponrIndex].action_id)}» sonrası eve dönüş imkânsız.${rescueText}`,
    });
  }

  // 3) Yalnızca tek yaşam destek seçeneği kurtarıyorsa söyle
  const lifeDone = LIFE_ACTIONS.some((a) => lastSafe.completed.includes(a));
  if (!lifeDone && solve(data, lastSafe)) {
    const fastOk = solve(data, lastSafe, { forbid: ['life_eco'] }) !== null;
    const ecoOk = solve(data, lastSafe, { forbid: ['life_fast'] }) !== null;
    if (fastOk && !ecoOk) {
      out.push({
        level: 'warn',
        text: `Bu noktadan sonra yalnızca hızlı filtre («${name(data, 'life_fast')}») dönüşü kurtarır; eko filtre O₂'yi eşiğin altına indirir.`,
      });
    }
  }

  // 4) Yaşam destek sırası
  const powerIdx = queue.findIndex((c) => c.action_id === 'power_fix');
  const lifeIdx = queue.findIndex((c) => LIFE_ACTIONS.includes(c.action_id));
  const powerDone = state.completed.includes('power_fix');
  const lifeAlready = LIFE_ACTIONS.some((a) => state.completed.includes(a));
  if (!lifeAlready && lifeIdx === -1 && (powerIdx >= 0 || powerDone)) {
    out.push({ level: 'info', text: 'Planda yaşam destek onarımı yok; ayrılış için zorunlu.' });
  }
  if (!lifeAlready && lifeIdx >= 0) {
    const target = powerIdx >= 0 ? powerIdx + 1 : powerDone ? 0 : -1;
    if (target >= 0 && lifeIdx !== target) {
      const moved = [...queue];
      const [life] = moved.splice(lifeIdx, 1);
      moved.splice(target > lifeIdx ? target - 1 : target, 0, life);
      const alt = simulatePlan(data, state, moved);
      const gain = alt.finalState.oxygen - projection.finalState.oxygen;
      const sameValid =
        alt.steps.filter((x) => x.valid).length >= projection.steps.filter((x) => x.valid).length;
      if (gain > 0 && sameValid) {
        out.push({
          level: 'info',
          text: `Yaşam desteği ${target + 1}. sıraya alırsan ${gain} O₂ kazanırsın (arıza sürerken O₂ ${data.resources.oxygen_rate_faulted_per_min}/dk tükeniyor).`,
        });
      }
    }
  }

  // 5) Eko filtre ödünleşimi
  if (queue.some((c) => c.action_id === 'life_eco')) {
    const fast = actionById(data, 'life_fast')!;
    const eco = actionById(data, 'life_eco')!;
    const dt = eco.duration_min - fast.duration_min;
    const de = fast.energy_cost - eco.energy_cost;
    out.push({
      level: 'info',
      text: `Hızlı filtre: −${dt} dk ve +${dt * data.resources.oxygen_rate_faulted_per_min} O₂ kazandırır, ama ${de} enerji fazla harcar.`,
    });
  }

  // 6) Projeksiyon sonucu
  const fs = projection.finalState;
  if (projection.launch.ready) {
    out.push({
      level: 'ok',
      text: `Bu plan uygulanırsa ayrılışa hazır: ayrılış ${clockAt(data, fs.elapsedMin)}, varış ${clockAt(
        data,
        fs.elapsedMin + data.mission.return_duration_min,
      )} UTC. O₂ ${fs.oxygen}, enerji ${fs.energy}.`,
    });
  } else if (ponrIndex === -1) {
    const missing = projection.launch.checks.filter((c) => !c.ok).map((c) => c.label);
    out.push({ level: 'info', text: `Plan sonunda eksik koşullar: ${missing.join(', ')}.` });
  }
  return out;
}

/* ---------- Görev karnesi ---------- */

export interface Grade {
  stars: 1 | 2 | 3;
  oxygen: number;
  bestOxygen: number;
  durationMin: number;
  usedFast: boolean;
  usedEco: boolean;
  usedComms: boolean;
  lines: string[];
  /** 100 üzerinden toplam puan ve dökümü */
  score: number;
  parts: ScorePart[];
}

export interface ScorePart {
  id: 'oxygen' | 'time' | 'energy' | 'order' | 'family';
  label: string;
  points: number;
  max: number;
  /** Puanın nasıl hesaplandığı (ayrıntı paneli için, Türkçe) */
  detail: string;
}

/** Yıldız eşikleri (puan ≥) */
export const STAR_THRESHOLDS = { three: 85, two: 70 } as const;
/** Varış gecikmesi kaç dakikada zaman puanını sıfırlar */
const TIME_WINDOW_MIN = 50;
const FAMILY_BONUS = 10;

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 1);

/** Aynı başlangıçtan mümkün olan en iyi değerler (4 varyant): puanlar buna göre ölçeklenir. */
function bestOutcomes(data: Dataset) {
  const start = createInitialState(data);
  const finals = VARIANTS.map((v) => solve(data, start, { forbid: v.forbid, require: v.require })?.finalState).filter(
    (x): x is SimState => !!x,
  );
  return {
    minTime: Math.min(...finals.map((f) => f.elapsedMin)),
    maxOxygen: Math.max(...finals.map((f) => f.oxygen)),
    maxEnergy: Math.max(...finals.map((f) => f.energy)),
  };
}

export function gradeMission(data: Dataset, finalState: SimState): Grade | null {
  const done = finalState.completed;
  const forbid = data.repair_actions.map((a) => a.id).filter((id) => !done.includes(id));
  const best = solve(data, createInitialState(data), { require: done, forbid });
  if (!best) return null;
  const bestO2 = best.finalState.oxygen;
  const diff = bestO2 - finalState.oxygen;
  const ref = bestOutcomes(data);
  const minO2 = data.resources.minimum_oxygen_at_departure;
  const minE = data.resources.minimum_energy_at_departure;
  const o2Margin = finalState.oxygen - minO2;
  const o2Best = ref.maxOxygen - minO2;
  const late = finalState.elapsedMin - ref.minTime;
  const eMargin = finalState.energy - minE;
  const eBest = ref.maxEnergy - minE;
  const parts: ScorePart[] = [
    {
      id: 'oxygen',
      label: 'O₂ güvenlik payı',
      max: 40,
      points: 40 * clamp01(o2Margin / o2Best),
      detail: `Ayrılışta kalan O₂ ${finalState.oxygen}, alt sınır ${minO2} → pay ${o2Margin}. Bu senaryoda mümkün olan en büyük pay ${o2Best}. Hesap: 40 × ${o2Margin}/${o2Best}. En çok puan bu kalemde, çünkü tek gerçek tehlike oksijen.`,
    },
    {
      id: 'time',
      label: 'Varış zamanı',
      max: 25,
      points: 25 * clamp01(1 - late / TIME_WINDOW_MIN),
      detail: `Onarım ${finalState.elapsedMin} dk sürdü; en hızlı plan ${ref.minTime} dk → ${late} dk geç. Her ${TIME_WINDOW_MIN / 25} dk gecikme 1 puan götürür (${TIME_WINDOW_MIN} dk gecikmede 0). Hesap: 25 × (1 − ${late}/${TIME_WINDOW_MIN}).`,
    },
    {
      id: 'energy',
      label: 'Enerji payı',
      max: 15,
      points: 15 * clamp01(eMargin / eBest),
      detail: `Kalan enerji ${finalState.energy}, alt sınır ${minE} → pay ${eMargin}. Mümkün olan en büyük pay ${eBest}. Hesap: 15 × ${eMargin}/${eBest}. Hızlı filtre O₂ kazandırır ama enerji harcar; bu kalem o bedeli gösterir.`,
    },
    {
      id: 'order',
      label: 'Sıralama verimliliği',
      max: 20,
      points: 20 * clamp01(finalState.oxygen / bestO2),
      detail: `Aynı görevlerle NOVA'nın bulduğu en iyi sıra ${bestO2} O₂ bırakıyor; sizin sıranız ${finalState.oxygen}. Hesap: 20 × ${finalState.oxygen}/${bestO2}. Yaşam desteği ne kadar erken onarılırsa O₂ o kadar yavaş tükenir.`,
    },
  ];
  if (done.includes('comms_fix'))
    parts.push({
      id: 'family',
      label: 'Aile bağlantısı',
      max: FAMILY_BONUS,
      points: FAMILY_BONUS,
      detail: `İletişim onarıldığı için aileler canlı bağlandı: +${FAMILY_BONUS} bonus. Toplam puan 100'ü geçemez.`,
    });
  // Her satır tam sayıya yuvarlanır; toplam, ekranda görünen sayıların toplamıdır.
  for (const p of parts) p.points = Math.round(p.points);
  const score = Math.min(100, parts.reduce((a, p) => a + p.points, 0));
  const stars: 1 | 2 | 3 = score >= STAR_THRESHOLDS.three ? 3 : score >= STAR_THRESHOLDS.two ? 2 : 1;
  const usedFast = done.includes('life_fast');
  const usedEco = done.includes('life_eco');
  const usedComms = done.includes('comms_fix');
  const fast = actionById(data, 'life_fast')!;
  const eco = actionById(data, 'life_eco')!;
  const dt = eco.duration_min - fast.duration_min;
  const lines: string[] = [];
  if (usedFast) lines.push(`Hızlı filtre seçildi ✓ (−${dt} dk, +${dt * data.resources.oxygen_rate_faulted_per_min} O₂).`);
  if (usedEco) lines.push(`Eko filtre seçildi (${fast.energy_cost - eco.energy_cost} enerji tasarrufu, +${dt} dk).`);
  if (usedComms) {
    const c = actionById(data, 'comms_fix')!;
    lines.push(`İletişim onarıldı: aileler için +${c.duration_min} dk, bilinçli tercih.`);
  } else {
    lines.push('İletişim onarılmadı: zaman ve O₂ korundu.');
  }
  lines.push(
    diff <= 0
      ? `Sıralama verimliliği: O₂ ${finalState.oxygen} / en iyi ${bestO2}. Kusursuz sıralama.`
      : `Sıralama verimliliği: O₂ ${finalState.oxygen} / en iyi ${bestO2}. Yaşam desteği daha erken onarılsaydı ${diff} O₂ kalırdı.`,
  );
  lines.push(`Toplam onarım süresi ${formatDuration(finalState.elapsedMin)}.`);
  return {
    stars,
    oxygen: finalState.oxygen,
    bestOxygen: bestO2,
    durationMin: finalState.elapsedMin,
    usedFast,
    usedEco,
    usedComms,
    lines,
    score,
    parts,
  };
}

export const OPTIMAL_QUEUE: Command[] = [
  { bot_id: 'scout', action_id: 'scan' },
  { bot_id: 'spark', action_id: 'power_fix' },
  { bot_id: 'patch', action_id: 'life_fast' },
  { bot_id: 'spark', action_id: 'attitude_fix' },
  { bot_id: 'scout', action_id: 'calibrate' },
  { bot_id: 'patch', action_id: 'dock_fix' },
  { bot_id: 'scout', action_id: 'verify' },
];

/* ---------- "Ne olurdu?" karşılaştırması ---------- */

export interface WhatIfRow {
  id: string;
  label: string;
  /** Bu başlangıçta ayrılışa götüren bir sıra var mı */
  feasible: boolean;
  /** Kullanıcının seçtiği görev setiyle aynı varyant mı */
  mine: boolean;
  durationMin: number;
  arrival: string;
  energy: number;
  oxygen: number;
  /** Kullanıcının sonucuna göre fark (varyant − sizin) */
  dMin: number;
  dEnergy: number;
  dOxygen: number;
}

/** Kapsül ayrıldıktan sonra: aynı başlangıçtan 4 varyantın sonucu, kullanıcının sonucuyla farkı. */
export function whatIf(data: Dataset, finalState: SimState): WhatIfRow[] {
  const start = createInitialState(data);
  const done = finalState.completed;
  const rows: WhatIfRow[] = [];
  for (const v of VARIANTS) {
    const r = solve(data, start, { forbid: v.forbid, require: v.require });
    const mine = v.forbid.every((f) => !done.includes(f)) && v.require.every((q) => done.includes(q));
    if (!r) {
      rows.push({ id: v.id, label: v.label, feasible: false, mine, durationMin: 0, arrival: '', energy: 0, oxygen: 0, dMin: 0, dEnergy: 0, dOxygen: 0 });
      continue;
    }
    const fs = r.finalState;
    rows.push({
      id: v.id,
      label: v.label,
      feasible: true,
      mine,
      durationMin: fs.elapsedMin,
      arrival: clockAt(data, fs.elapsedMin + data.mission.return_duration_min),
      energy: fs.energy,
      oxygen: fs.oxygen,
      dMin: fs.elapsedMin - finalState.elapsedMin,
      dEnergy: fs.energy - finalState.energy,
      dOxygen: fs.oxygen - finalState.oxygen,
    });
  }
  return rows;
}
