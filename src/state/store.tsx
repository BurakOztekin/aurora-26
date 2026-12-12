import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type Dispatch, type ReactNode } from 'react';
import { actionById, botById, data, moduleById } from '../data/scenario';
import { MILESTONE_CREW } from '../data/story';
import { scenarioById, type ScenarioId } from '../data/scenarios';
import { createInitialState } from '../engine/state';
import { executeCommand, simulatePlan } from '../engine/plan';
import { depart } from '../engine/launch';
import { validateCommand } from '../engine/validate';
import { clockAt } from '../engine/time';
import type { Command, PlanProjection, SimState } from '../engine/types';

export type ToastLevel = 'ok' | 'info' | 'warn' | 'critical' | 'family';
export interface Toast {
  id: number;
  level: ToastLevel;
  title: string;
  text: string;
}

export type LogKind = 'ok' | 'reject' | 'warn' | 'critical' | 'info' | 'family' | 'depart';
export interface LogEntry {
  id: number;
  /** Olayın simülasyon dakikası (T+dk) */
  min: number;
  kind: LogKind;
  title: string;
  text: string;
}

export interface ClockAnim {
  from: number;
  to: number;
  start: number;
  dur: number;
}

export interface AppState {
  current: SimState;
  history: SimState[];
  queue: Command[];
  executing: boolean;
  instant: boolean;
  anim: ClockAnim | null;
  busyBot: string | null;
  finale: { arrivalMin: number } | null;
  toasts: Toast[];
  announcement: string;
  filterModule: string | null;
  highlightAction: string | null;
  focusAction: string | null;
  demoCaption: string | null;
  log: LogEntry[];
  scenarioId: ScenarioId;
}

export type Action =
  | { type: 'EXECUTE'; cmd: Command }
  | { type: 'QUEUE_ADD'; cmd: Command }
  | { type: 'QUEUE_REMOVE'; index: number }
  | { type: 'QUEUE_MOVE'; index: number; dir: -1 | 1 }
  | { type: 'QUEUE_CLEAR' }
  | { type: 'QUEUE_LOAD'; cmds: Command[]; label: string }
  | { type: 'RUN_START' }
  | { type: 'RUN_STOP' }
  | { type: 'ANIM_START'; anim: ClockAnim; bot: string }
  | { type: 'EXECUTE_HEAD' }
  | { type: 'SET_INSTANT'; value: boolean }
  | { type: 'UNDO' }
  | { type: 'RESET' }
  | { type: 'DEPART' }
  | { type: 'DISMISS_TOAST'; id: number }
  | { type: 'NOTIFY'; level: ToastLevel; title: string; text: string }
  | { type: 'SET_FILTER'; moduleId: string | null }
  | { type: 'HIGHLIGHT'; actionId: string | null }
  | { type: 'FOCUS_ACTION'; actionId: string | null }
  | { type: 'DEMO_CAPTION'; caption: string | null }
  /** Önce activateScenario(id) çağrılmış olmalı. */
  | { type: 'SET_SCENARIO'; id: ScenarioId };

let toastSeq = 1;

const initialApp = (): AppState => ({
  current: createInitialState(data),
  history: [],
  queue: [],
  executing: false,
  instant: false,
  anim: null,
  busyBot: null,
  finale: null,
  toasts: [],
  announcement: '',
  filterModule: null,
  highlightAction: null,
  focusAction: null,
  demoCaption: null,
  log: [],
  scenarioId: 'base',
});

const label = (cmd: Command) =>
  `«${actionById(data, cmd.action_id)?.name ?? cmd.action_id}» (${botById(data, cmd.bot_id)?.name ?? cmd.bot_id})`;

const LOG_MAX = 80;
const TOAST_KIND: Record<ToastLevel, LogKind> = { ok: 'ok', info: 'info', warn: 'warn', critical: 'critical', family: 'family' };

function addLog(s: AppState, kind: LogKind, title: string, text: string): AppState {
  const entry: LogEntry = { id: toastSeq++, min: s.current.elapsedMin, kind, title, text };
  return { ...s, log: [...s.log, entry].slice(-LOG_MAX) };
}

/** Bildirim gösterir ve aynı olayı görev günlüğüne yazar. */
function pushToast(s: AppState, level: ToastLevel, title: string, text: string): AppState {
  const toast = { id: toastSeq++, level, title, text };
  const kind = level === 'warn' && title.includes('reddedildi') ? 'reject' : TOAST_KIND[level];
  return addLog({ ...s, toasts: [...s.toasts.slice(-3), toast], announcement: `${title}. ${text}` }, kind, title, text);
}

/** Komutu çalıştırır; sonuç ve kilometre taşı bildirimlerini ekler. */
function runCommand(s: AppState, cmd: Command): { state: AppState; ok: boolean } {
  const r = executeCommand(data, s.current, cmd);
  if (!r.ok) {
    return {
      ok: false,
      state: pushToast(s, 'warn', `Komut reddedildi: ${label(cmd)}`, r.rejections.map((x) => x.message).join(' ')),
    };
  }
  let next: AppState = { ...s, history: [...s.history, s.current], current: r.state };
  next = pushToast(
    next,
    'ok',
    `Tamamlandı: ${label(cmd)}`,
    `${clockAt(data, r.step.startMin)}–${clockAt(data, r.step.endMin)} UTC · Enerji ${r.step.energyAfter} · O₂ ${r.step.oxygenAfter}`,
  );
  for (const [modId, st] of Object.entries(r.step.moduleChanges)) {
    if (st !== 'nominal') continue;
    const crewId = MILESTONE_CREW[modId];
    const crew = data.crew.find((c) => c.id === crewId);
    if (crew) {
      next = pushToast(next, 'family', `${moduleById(data, modId)?.name} nominal · ${crew.name}`, `“${crew.family_message}”`);
    }
  }
  for (const w of r.warnings) {
    next = pushToast(next, w.code === 'POINT_OF_NO_RETURN' || w.code === 'RESERVE_OXYGEN' ? 'critical' : 'warn', 'NOVA uyarısı', w.message);
  }
  return { ok: true, state: next };
}

function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'EXECUTE':
      if (s.executing) return s;
      return runCommand(s, a.cmd).state;
    case 'QUEUE_ADD':
      if (s.queue.length >= 12) return pushToast(s, 'warn', 'Kuyruk dolu', 'En fazla 12 komut planlanabilir.');
      return { ...s, queue: [...s.queue, a.cmd], announcement: `Plana eklendi: ${label(a.cmd)}` };
    case 'QUEUE_REMOVE':
      return { ...s, queue: s.queue.filter((_, i) => i !== a.index) };
    case 'QUEUE_MOVE': {
      const j = a.index + a.dir;
      if (j < 0 || j >= s.queue.length) return s;
      const q = [...s.queue];
      [q[a.index], q[j]] = [q[j], q[a.index]];
      return { ...s, queue: q, announcement: `${label(q[j])} ${j + 1}. sıraya taşındı` };
    }
    case 'QUEUE_CLEAR':
      return { ...s, queue: [] };
    case 'QUEUE_LOAD':
      return pushToast({ ...s, queue: [...a.cmds] }, 'info', 'Plan kuyruğa yüklendi', `${a.label}. Çalıştırma kararı sizde.`);
    case 'RUN_START':
      if (s.queue.length === 0 || s.current.departed) return s;
      return { ...s, executing: true };
    case 'RUN_STOP':
      return { ...s, executing: false, anim: null, busyBot: null };
    case 'ANIM_START':
      return { ...s, anim: a.anim, busyBot: a.bot };
    case 'EXECUTE_HEAD': {
      if (!s.executing) return s;
      const [head, ...rest] = s.queue;
      if (!head) return { ...s, executing: false, anim: null, busyBot: null };
      const { state, ok } = runCommand({ ...s, anim: null, busyBot: null }, head);
      if (!ok) return { ...state, executing: false };
      return { ...state, queue: rest, executing: rest.length > 0 };
    }
    case 'SET_INSTANT':
      return { ...s, instant: a.value };
    case 'UNDO': {
      if (s.executing || s.history.length === 0 || s.current.departed) return s;
      const prev = s.history[s.history.length - 1];
      return pushToast({ ...s, current: prev, history: s.history.slice(0, -1) }, 'info', 'Geri alındı', 'Son komut geri alındı.');
    }
    case 'RESET':
      return pushToast({ ...initialApp(), demoCaption: s.demoCaption, scenarioId: s.scenarioId }, 'info', 'Simülasyon sıfırlandı', '24 Aralık 22:00 UTC, başlangıç durumu.');
    case 'DEPART': {
      const r = depart(data, s.current);
      if (!r.ok) return pushToast(s, 'warn', 'Ayrılış reddedildi', r.failed.map((f) => f.label).join(', '));
      return addLog(
        {
          ...s,
          history: [...s.history, s.current],
          current: r.state,
          queue: [],
          finale: { arrivalMin: r.arrivalMin },
          announcement: `Kapsül ayrıldı. Varış ${clockAt(data, r.arrivalMin)} UTC.`,
        },
        'depart',
        'Kapsül ayrıldı',
        `Ayrılış ${clockAt(data, r.state.elapsedMin)} UTC → varış ${clockAt(data, r.arrivalMin)} UTC. Ayrılış onayı insan tarafından verildi.`,
      );
    }
    case 'SET_SCENARIO': {
      const sc = scenarioById(a.id);
      return pushToast(
        { ...initialApp(), demoCaption: s.demoCaption, scenarioId: sc.id },
        'info',
        `Senaryo: ${sc.name}`,
        sc.id === 'base' ? 'Ortak başlangıç durumu, 22:00 UTC.' : `${sc.change}. ${sc.summary}`,
      );
    }
    case 'NOTIFY':
      return pushToast(s, a.level, a.title, a.text);
    case 'DISMISS_TOAST':
      return { ...s, toasts: s.toasts.filter((t) => t.id !== a.id) };
    case 'SET_FILTER':
      return { ...s, filterModule: a.moduleId };
    case 'HIGHLIGHT':
      return { ...s, highlightAction: a.actionId };
    case 'FOCUS_ACTION':
      return { ...s, focusAction: a.actionId, filterModule: null };
    case 'DEMO_CAPTION':
      return { ...s, demoCaption: a.caption, announcement: a.caption ?? s.announcement };
  }
}

interface Ctx {
  state: AppState;
  dispatch: Dispatch<Action>;
  projection: PlanProjection;
  /** Zaman uyumsuz akışlar (otomatik demo) için en güncel durum. */
  getState: () => AppState;
}

const StoreCtx = createContext<Ctx | null>(null);

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialApp);
  const projection = useMemo(() => simulatePlan(data, state.current, state.queue), [state.current, state.queue]);
  const latest = useRef(state);
  latest.current = state;

  // Kuyruk çalıştırma durum makinesi
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state.executing || state.anim) return;
    const head = state.queue[0];
    if (!head) {
      dispatch({ type: 'RUN_STOP' });
      return;
    }
    if (validateCommand(data, state.current, head).length > 0) {
      dispatch({ type: 'EXECUTE_HEAD' }); // reddi bildirir ve durur
      return;
    }
    const action = actionById(data, head.action_id)!;
    const dur = state.instant || prefersReducedMotion() ? 0 : 1300;
    dispatch({
      type: 'ANIM_START',
      bot: head.bot_id,
      anim: { from: state.current.elapsedMin, to: state.current.elapsedMin + action.duration_min, start: performance.now(), dur },
    });
    timer.current = window.setTimeout(() => dispatch({ type: 'EXECUTE_HEAD' }), dur);
  }, [state.executing, state.anim, state.queue, state.current, state.instant]);

  useEffect(() => {
    if (!state.executing) window.clearTimeout(timer.current);
  }, [state.executing]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const getState = useMemo(() => () => latest.current, []);
  const value = useMemo(() => ({ state, dispatch, projection, getState }), [state, projection, getState]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('StoreProvider eksik');
  return ctx;
}
