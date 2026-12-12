import { describe, expect, it } from 'vitest';
import { data } from '../data/scenario';
import { createInitialState } from './state';
import { applyCommand } from './apply';
import { isReachable, solve } from './solver';
import { simulatePlan } from './plan';
import { adviseQueue, gradeMission, prioritize, recommendVariants, OPTIMAL_QUEUE } from './nova';
import { TRAP_QUEUE } from '../data/story';
import type { Command, SimState } from './types';

const c = (bot_id: string, action_id: string): Command => ({ bot_id, action_id });
function run(cmds: Command[], start: SimState = createInitialState(data)): SimState {
  let s = start;
  for (const cmd of cmds) {
    const r = applyCommand(data, s, cmd);
    if (!r.ok) throw new Error(cmd.action_id);
    s = r.state;
  }
  return s;
}

const FIVE = [c('scout', 'scan'), c('spark', 'power_fix'), c('spark', 'attitude_fix'), c('scout', 'calibrate'), c('patch', 'dock_fix')];

describe('çözücü', () => {
  it('başlangıçtan optimal plan 190 dk, O₂ 190, E 70', () => {
    const r = solve(data, createInitialState(data))!;
    expect(r.finalState.elapsedMin).toBe(190);
    expect(r.finalState.oxygen).toBe(190);
    expect(r.finalState.energy).toBe(70);
    expect(r.commands).toEqual(OPTIMAL_QUEUE);
  });

  it('dört varyant tabloyla aynı', () => {
    const rows = recommendVariants(data, createInitialState(data));
    const sum = rows.map((r) => [r.id, r.durationMin, r.energy, r.oxygen, r.departure, r.arrival]);
    expect(sum).toEqual([
      ['fast', 190, 70, 190, '01:10', '03:10'],
      ['fast_comms', 210, 58, 170, '01:30', '03:30'],
      ['eco', 215, 87, 140, '01:35', '03:35'],
      ['eco_comms', 235, 75, 120, '01:55', '03:55'],
    ]);
    expect(rows.find((r) => r.recommended)?.id).toBe('fast');
  });

  it('dönüşsüz nokta', () => {
    const p = run(FIVE);
    expect([p.elapsedMin, p.oxygen]).toEqual([145, 170]);
    expect(isReachable(data, p)).toBe(true);
    expect(solve(data, p)!.commands[0].action_id).toBe('life_fast');
    const q = run([c('spark', 'comms_fix')], p);
    expect([q.elapsedMin, q.oxygen]).toEqual([165, 130]);
    expect(isReachable(data, q)).toBe(false);
  });

  it('tuzak kuyruğu projeksiyonu', () => {
    const proj = simulatePlan(data, createInitialState(data), TRAP_QUEUE);
    expect(proj.steps[4].reachableAfter).toBe(true);
    expect(proj.steps[5].reachableAfter).toBe(false);
    const advice = adviseQueue(data, createInitialState(data), TRAP_QUEUE, proj);
    expect(advice.some((a) => a.level === 'critical' && a.text.includes('Dönüşsüz nokta'))).toBe(true);
    expect(advice.some((a) => a.text.includes('yalnızca hızlı filtre'))).toBe(true);
  });
});

describe('NOVA önceliklendirme', () => {
  it('güç → yaşam destek → yönelim → kilit → iletişim', () => {
    const p = prioritize(data, createInitialState(data));
    expect(p.map((x) => x.moduleId)).toEqual(['power', 'life', 'attitude', 'dock', 'comms']);
    expect(p[0].firstAction).toBe('scan');
  });
});

describe('görev karnesi', () => {
  it('optimal 3★', () => {
    expect(gradeMission(data, run(OPTIMAL_QUEUE))!.stars).toBe(3);
  });
  it('puan dökümü: 5 plan farklı yıldız alır', () => {
    const plan = (forbid: string[], require: string[] = []) =>
      gradeMission(data, solve(data, createInitialState(data), { forbid, require })!.finalState)!;
    const fast = plan(['life_eco', 'comms_fix']);
    const fastComms = plan(['life_eco'], ['comms_fix']);
    const eco = plan(['life_fast', 'comms_fix']);
    const ecoComms = plan(['life_fast'], ['comms_fix']);
    expect([fast.score, fast.stars]).toEqual([96, 3]);
    expect([fastComms.score, fastComms.stars]).toEqual([86, 3]);
    expect([eco.score, eco.stars]).toEqual([73, 2]);
    expect([ecoComms.score, ecoComms.stars]).toEqual([62, 1]);
    for (const g of [fast, fastComms, eco, ecoComms]) expect(g.score).toBe(g.parts.reduce((a, p) => a + p.points, 0));
    expect(fastComms.parts.find((p) => p.id === 'family')?.points).toBe(10);
    expect(fast.parts.reduce((a, p) => a + p.max, 0)).toBe(100);
  });
  it('yaşam destek geç → O₂ 95 → 1★', () => {
    const s = run([...FIVE, c('patch', 'life_fast'), c('scout', 'verify')]);
    expect(s.oxygen).toBe(95);
    const g = gradeMission(data, s)!;
    expect(g.bestOxygen).toBe(190);
    expect(g.stars).toBe(1);
  });
});
