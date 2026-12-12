import { actionById, type Dataset } from '../data/scenario';
import { applyCommand } from './apply';
import { checkLaunch } from './launch';
import { oxygenRate } from './state';
import { isReachable } from './solver';
import type { ApplyResult, Command, PlanProjection, PlanStep, SimState } from './types';

/**
 * Komut dizisini sırayla simüle eder. Geçersiz adım işaretlenir ve durum
 * değişmeden bir sonraki adıma geçilir (geçersiz komut kaynak tüketmez).
 */
export function simulatePlan(data: Dataset, state: SimState, cmds: Command[]): PlanProjection {
  let s = state;
  const steps: PlanStep[] = [];
  for (const cmd of cmds) {
    const r = applyCommand(data, s, cmd);
    if (r.ok) {
      steps.push({
        command: cmd,
        valid: true,
        rejections: [],
        startMin: r.step.startMin,
        endMin: r.step.endMin,
        energyAfter: r.state.energy,
        oxygenAfter: r.state.oxygen,
        oxygenRate: r.step.oxygenRate,
        oxygenDelta: r.state.oxygen - s.oxygen,
        energyDelta: r.state.energy - s.energy,
        batteryAfter: r.step.batteryAfter,
        reachableAfter: isReachable(data, r.state),
      });
      s = r.state;
    } else {
      const action = actionById(data, cmd.action_id);
      steps.push({
        command: cmd,
        valid: false,
        rejections: r.rejections,
        startMin: s.elapsedMin,
        endMin: s.elapsedMin + (action?.duration_min ?? 0),
        energyAfter: s.energy,
        oxygenAfter: s.oxygen,
        oxygenRate: oxygenRate(data, s),
        oxygenDelta: 0,
        energyDelta: 0,
        batteryAfter: s.bots[cmd.bot_id]?.battery ?? 0,
        reachableAfter: isReachable(data, s),
      });
    }
  }
  return { steps, finalState: s, launch: checkLaunch(data, s) };
}

/** Komutu uygular ve "Dönüşsüz nokta" uyarısını ekler. */
export function executeCommand(data: Dataset, state: SimState, cmd: Command): ApplyResult {
  const r = applyCommand(data, state, cmd);
  if (r.ok && !isReachable(data, r.state) && isReachable(data, state)) {
    r.warnings.push({
      code: 'POINT_OF_NO_RETURN',
      message: 'Bu komuttan sonra eve dönüş artık mümkün değil. Son komutu geri alın veya sıfırlayın.',
    });
  }
  return r;
}
