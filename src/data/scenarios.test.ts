import { afterEach, describe, expect, it } from 'vitest';
import { BASE_DATA, data } from './scenario';
import { activateScenario, datasetFor, SCENARIOS } from './scenarios';
import { createInitialState } from '../engine/state';
import { gradeMission, recommendVariants, whatIf } from '../engine/nova';
import { solve } from '../engine/solver';

const feasible = (id: Parameters<typeof datasetFor>[0]) => {
  const d = datasetFor(id);
  return Object.fromEntries(recommendVariants(d, createInitialState(d)).map((v) => [v.id, v.result ? v.result.finalState : null]));
};

afterEach(() => activateScenario('base'));

describe('ileri seviye senaryolar', () => {
  it('temel veri değişmez; senaryolar yalnızca kaynakları değiştirir', () => {
    expect(BASE_DATA.resources.oxygen_units).toBe(460);
    expect(BASE_DATA.resources.energy_units).toBe(220);
    for (const sc of SCENARIOS) {
      const d = datasetFor(sc.id);
      expect(d.repair_actions).toBe(BASE_DATA.repair_actions);
      expect(d.bots).toBe(BASE_DATA.bots);
    }
  });
  it('oksijen sızıntısı: yalnızca hızlı filtre kurtarır', () => {
    const f = feasible('o2_leak');
    expect(f.fast?.oxygen).toBe(90);
    expect(f.fast_comms?.oxygen).toBe(70);
    expect(f.eco).toBeNull();
    expect(f.eco_comms).toBeNull();
  });
  it('enerji krizi: yalnızca eko filtre kurtarır', () => {
    const f = feasible('energy_crisis');
    expect(f.fast).toBeNull();
    expect(f.fast_comms).toBeNull();
    expect(f.eco?.energy).toBe(42);
    expect(f.eco_comms?.energy).toBe(30);
  });
  it('senaryonun en iyi planı 3★; ne olurdu tablosu imkânsızları işaretler', () => {
    const d = datasetFor('energy_crisis');
    const best = solve(d, createInitialState(d), { forbid: ['life_fast', 'comms_fix'] })!;
    expect(gradeMission(d, best.finalState)!.stars).toBe(3);
    const rows = whatIf(d, best.finalState);
    expect(rows.filter((r) => !r.feasible).map((r) => r.id)).toEqual(['fast', 'fast_comms']);
    expect(rows.find((r) => r.mine)?.id).toBe('eco');
  });
  it('activateScenario etkin veri setini değiştirir', () => {
    activateScenario('o2_leak');
    expect(data.resources.oxygen_units).toBe(360);
    activateScenario('base');
    expect(data).toBe(BASE_DATA);
  });
});
