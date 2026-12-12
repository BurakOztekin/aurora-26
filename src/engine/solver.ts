import type { Dataset } from '../data/scenario';
import { applyCommand } from './apply';
import { checkLaunch } from './launch';
import type { Command, SimState } from './types';

export interface SolveOptions {
  /** Bu görevler tamamlanmadan aday sayılmaz. */
  require?: string[];
  /** Bu görevler hiç denenmez. */
  forbid?: string[];
  /** Güvenlik sınırı. */
  maxNodes?: number;
}

export interface SolveResult {
  commands: Command[];
  finalState: SimState;
}

/** a, b'den daha iyi mi? Önce kısa süre, sonra fazla O₂, sonra fazla enerji. */
function better(a: SimState, b: SimState): boolean {
  if (a.elapsedMin !== b.elapsedMin) return a.elapsedMin < b.elapsedMin;
  if (a.oxygen !== b.oxygen) return a.oxygen > b.oxygen;
  return a.energy > b.energy;
}

/** Mevcut durumdan ayrılışa hazır olunan en iyi komut dizisini DFS ile bulur. */
export function solve(data: Dataset, state: SimState, opts: SolveOptions = {}): SolveResult | null {
  const require = opts.require ?? [];
  const forbid = new Set(opts.forbid ?? []);
  const maxNodes = opts.maxNodes ?? 200_000;
  let nodes = 0;
  let best: SolveResult | null = null;

  const isGoal = (s: SimState) =>
    checkLaunch(data, s).ready && require.every((r) => s.completed.includes(r));

  const dfs = (s: SimState, path: Command[]) => {
    if (++nodes > maxNodes) return;
    if (isGoal(s)) {
      if (!best || better(s, best.finalState)) best = { commands: [...path], finalState: s };
      return;
    }
    if (s.departed) return;
    for (const action of data.repair_actions) {
      if (forbid.has(action.id) || s.completed.includes(action.id)) continue;
      for (const bot of data.bots) {
        if (!bot.skills.includes(action.required_skill)) continue;
        const cmd = { bot_id: bot.id, action_id: action.id };
        const r = applyCommand(data, s, cmd);
        if (!r.ok) continue;
        path.push(cmd);
        dfs(r.state, path);
        path.pop();
      }
    }
  };

  dfs(state, []);
  return best;
}

const reachCache = new Map<string, boolean>();

function stateKey(s: SimState): string {
  return JSON.stringify([
    [...s.completed].sort(),
    s.elapsedMin,
    s.energy,
    s.oxygen,
    s.bots,
    s.departed,
  ]);
}

/** Bu durumdan ayrılış hâlâ mümkün mü? ("Dönüşsüz Nokta" kontrolü) */
export function isReachable(data: Dataset, state: SimState): boolean {
  if (state.departed) return true;
  const key = stateKey(state);
  const hit = reachCache.get(key);
  if (hit !== undefined) return hit;
  const res = solve(data, state) !== null;
  if (reachCache.size > 5000) reachCache.clear();
  reachCache.set(key, res);
  return res;
}
