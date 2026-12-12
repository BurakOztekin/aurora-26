import { describe, expect, it } from 'vitest';
import { data, RAW_DATASET, EXPECTED_DATA_SHA256 } from '../data/scenario';
import { createInitialState } from './state';
import { applyCommand } from './apply';
import { checkLaunch, depart } from './launch';
import { simulatePlan } from './plan';
import { clockAt } from './time';
import { sha256Hex, encodePlanCode, decodePlanCode } from '../security/integrity';
import { OPTIMAL_QUEUE, whatIf } from './nova';
import type { Command, SimState } from './types';

const c = (bot_id: string, action_id: string): Command => ({ bot_id, action_id });
const init = () => createInitialState(data);

function run(cmds: Command[], start: SimState = init()): SimState {
  let s = start;
  for (const cmd of cmds) {
    const r = applyCommand(data, s, cmd);
    if (!r.ok) throw new Error(`${cmd.action_id}: ${r.rejections.map((x) => x.code).join(',')}`);
    s = r.state;
  }
  return s;
}

const codes = (s: SimState, cmd: Command) => {
  const r = applyCommand(data, s, cmd);
  return r.ok ? [] : r.rejections.map((x) => (x.ref ? `${x.code}:${x.ref}` : x.code));
};

describe('ilk komut (VERI_SETI.md örneği)', () => {
  it('scout/scan → E212, O430, SCOUT 42, t15', () => {
    const s = run([c('scout', 'scan')]);
    expect([s.elapsedMin, s.energy, s.oxygen, s.bots.scout.battery]).toEqual([15, 212, 430, 42]);
  });
});

describe('optimal plan (190 dk)', () => {
  const expected = [
    [15, 212, 430, 60, 60, 42],
    [50, 187, 360, 40, 60, 42],
    [80, 152, 300, 40, 42, 42],
    [125, 112, 255, 15, 42, 42],
    [150, 94, 230, 15, 42, 27],
    [175, 78, 205, 15, 27, 27],
    [190, 70, 190, 15, 27, 17],
  ];
  it('her adım tabloyla birebir', () => {
    let s = init();
    OPTIMAL_QUEUE.forEach((cmd, i) => {
      s = run([cmd], s);
      expect([s.elapsedMin, s.energy, s.oxygen, s.bots.spark.battery, s.bots.patch.battery, s.bots.scout.battery]).toEqual(
        expected[i],
      );
    });
    expect(checkLaunch(data, s).ready).toBe(true);
    const d = depart(data, s);
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.arrivalMin).toBe(310);
      expect(d.state.departed).toBe(true);
    }
    expect(clockAt(data, 190)).toBe('01:10');
    expect(clockAt(data, 310)).toBe('03:10');
  });
  it('modüller nominal olunca sağlık 100, okuma nominal', () => {
    const s = run(OPTIMAL_QUEUE);
    expect(s.modules.power).toEqual({ status: 'nominal', health: 100, reading: 28 });
    expect(s.modules.comms.status).toBe('degraded');
  });
});

describe('eko-son tuzağı', () => {
  it('O₂ 45 → ayrılış yalnızca oksijen yüzünden engelli', () => {
    const s = run([
      c('scout', 'scan'),
      c('spark', 'power_fix'),
      c('spark', 'attitude_fix'),
      c('scout', 'calibrate'),
      c('patch', 'dock_fix'),
      c('patch', 'life_eco'),
      c('scout', 'verify'),
    ]);
    expect([s.elapsedMin, s.energy, s.oxygen]).toEqual([215, 87, 45]);
    const l = checkLaunch(data, s);
    expect(l.ready).toBe(false);
    expect(l.checks.filter((x) => !x.ok).map((x) => x.id)).toEqual(['oxygen']);
    expect(depart(data, s).ok).toBe(false);
  });
});

describe('geçersiz komutlar', () => {
  const afterPower = () => run([c('scout', 'scan'), c('spark', 'power_fix')]);
  it('bağımlılık', () => expect(codes(init(), c('spark', 'power_fix'))).toEqual(['DEPENDENCY_MISSING:scan']));
  it('yetenek (scan/SPARK)', () => expect(codes(init(), c('spark', 'scan'))).toEqual(['SKILL_MISMATCH:diagnostic']));
  it('yetenek (attitude_fix/PATCH)', () =>
    expect(codes(afterPower(), c('patch', 'attitude_fix'))).toEqual(['SKILL_MISMATCH:electrical']));
  it('alternatif + stok', () =>
    expect(codes(run([c('patch', 'life_fast')], afterPower()), c('patch', 'life_eco'))).toEqual([
      'EXCLUSIVE_CONFLICT:life_fast',
      'OUT_OF_STOCK:part_filter',
    ]));
  it('verify erken', () =>
    expect(codes(afterPower(), c('scout', 'verify'))).toEqual([
      'DEPENDENCY_MISSING:dock_fix',
      'MODULE_NOT_NOMINAL:life',
      'MODULE_NOT_NOMINAL:attitude',
      'MODULE_NOT_NOMINAL:dock',
    ]));
  it('tekrar', () => expect(codes(run([c('scout', 'scan')]), c('scout', 'scan'))).toEqual(['ALREADY_DONE']));
  it('bilinmeyen', () => {
    expect(codes(init(), c('scout', 'nope'))).toEqual(['UNKNOWN_ACTION:nope']);
    expect(codes(init(), c('robo', 'scan'))).toEqual(['UNKNOWN_BOT:robo']);
  });
  it('süre sınırı', () => {
    const s = { ...init(), elapsedMin: 350 };
    expect(codes(s, c('scout', 'scan'))).toEqual(['DEADLINE_EXCEEDED']);
  });
  it('batarya', () => {
    const s = run([c('scout', 'scan')]);
    s.bots.spark.battery = 10;
    expect(codes(s, c('spark', 'power_fix'))).toEqual(['LOW_BATTERY']);
  });
  it('ayrıldıktan sonra', () => {
    const s = { ...init(), departed: true };
    expect(codes(s, c('scout', 'scan'))).toEqual(['ALREADY_DEPARTED']);
  });
  it('geçersiz komut durumu değiştirmez', () => {
    const s = init();
    const copy = structuredClone(s);
    applyCommand(data, s, c('spark', 'power_fix'));
    applyCommand(data, s, c('spark', 'scan'));
    expect(s).toEqual(copy);
  });
  it('geçerli komut girdiyi değiştirmez', () => {
    const s = init();
    const copy = structuredClone(s);
    applyCommand(data, s, c('scout', 'scan'));
    expect(s).toEqual(copy);
  });
});

describe('plan projeksiyonu', () => {
  it('geçersiz adım kaynak tüketmeden atlanır', () => {
    const p = simulatePlan(data, init(), [c('spark', 'power_fix'), c('scout', 'scan')]);
    expect(p.steps[0].valid).toBe(false);
    expect(p.steps[1].valid).toBe(true);
    expect(p.finalState.elapsedMin).toBe(15);
    expect(p.finalState.oxygen).toBe(430);
  });
});

describe('güvenlik', () => {
  it('veri seti SHA-256 beklenen değerle aynı', async () => {
    expect(await sha256Hex(RAW_DATASET)).toBe(EXPECTED_DATA_SHA256);
  });
  it('plan kodu gidiş-dönüş ve bozulma tespiti', async () => {
    const code = await encodePlanCode(OPTIMAL_QUEUE, EXPECTED_DATA_SHA256);
    const back = await decodePlanCode(code, data, EXPECTED_DATA_SHA256);
    expect(back).toEqual({ ok: true, commands: OPTIMAL_QUEUE });
    const broken = code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a');
    expect((await decodePlanCode(broken, data, EXPECTED_DATA_SHA256)).ok).toBe(false);
    expect((await decodePlanCode('<script>', data, EXPECTED_DATA_SHA256)).ok).toBe(false);
  });
});

describe('"Ne olurdu?" karşılaştırması', () => {
  it('optimal plan Hızlı varyantıyla eşleşir; diğerlerinin farkı doğru', () => {
    const rows = whatIf(data, run(OPTIMAL_QUEUE));
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(rows.filter((r) => r.mine).map((r) => r.id)).toEqual(['fast']);
    expect([by.fast.dMin, by.fast.dOxygen, by.fast.dEnergy]).toEqual([0, 0, 0]);
    expect([by.fast_comms.dMin, by.fast_comms.dOxygen, by.fast_comms.dEnergy]).toEqual([20, -20, -12]);
    expect([by.eco.dMin, by.eco.dOxygen, by.eco.dEnergy]).toEqual([25, -50, 17]);
    expect(by.eco_comms.arrival).toBe('03:55');
  });
  it('yaşam destek geç onarılırsa aynı seçimin en iyisi daha çok O₂ bırakır', () => {
    const late = [c('scout', 'scan'), c('spark', 'power_fix'), c('spark', 'attitude_fix'), c('scout', 'calibrate'), c('patch', 'life_fast'), c('patch', 'dock_fix'), c('scout', 'verify')];
    const fast = whatIf(data, run(late)).find((r) => r.id === 'fast')!;
    expect(fast.mine).toBe(true);
    expect(fast.dMin).toBe(0);
    expect(fast.dOxygen).toBeGreaterThan(0);
  });
});
