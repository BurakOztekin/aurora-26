import { actionById, moduleById, type Dataset } from '../data/scenario';
import { oxygenRate } from './state';
import { validateCommand } from './validate';
import type { ApplyResult, Command, ModuleStatus, SimState, Warning } from './types';

/**
 * Geçerli komutu uygular; geçersizse durumu değiştirmeden nedenleri döndürür.
 * Girdi durumu asla değiştirilmez.
 */
export function applyCommand(data: Dataset, state: SimState, cmd: Command): ApplyResult {
  const rejections = validateCommand(data, state, cmd);
  if (rejections.length > 0) return { ok: false, rejections };

  const action = actionById(data, cmd.action_id)!;
  const rate = oxygenRate(data, state); // komuttan ÖNCEKİ duruma göre
  const next: SimState = structuredClone(state);

  const startMin = state.elapsedMin;
  next.elapsedMin += action.duration_min;
  next.energy -= action.energy_cost;
  next.oxygen -= action.duration_min * rate;
  next.bots[cmd.bot_id].battery -= action.battery_cost;
  for (const [part, q] of Object.entries(action.parts_required)) next.inventory[part] -= q;

  const moduleChanges: Record<string, ModuleStatus> = {};
  for (const [modId, status] of Object.entries(action.module_updates)) {
    const s = status as ModuleStatus;
    const m = next.modules[modId];
    m.status = s;
    if (s === 'nominal') {
      m.health = 100;
      m.reading = moduleById(data, modId)?.nominal_reading ?? m.reading;
    }
    moduleChanges[modId] = s;
  }

  next.completed.push(action.id);
  const step = {
    command: { ...cmd },
    startMin,
    endMin: next.elapsedMin,
    oxygenRate: rate,
    energyBefore: state.energy,
    energyAfter: next.energy,
    oxygenBefore: state.oxygen,
    oxygenAfter: next.oxygen,
    batteryAfter: next.bots[cmd.bot_id].battery,
    moduleChanges,
  };
  next.log.push(step);

  const warnings: Warning[] = [];
  if (next.energy < data.resources.minimum_energy_at_departure) {
    warnings.push({
      code: 'RESERVE_ENERGY',
      message: `Enerji ${next.energy}; ayrılış için en az ${data.resources.minimum_energy_at_departure} gerekir.`,
    });
  }
  if (next.oxygen < data.resources.minimum_oxygen_at_departure) {
    warnings.push({
      code: 'RESERVE_OXYGEN',
      message: `Oksijen ${next.oxygen}; ayrılış için en az ${data.resources.minimum_oxygen_at_departure} gerekir.`,
    });
  }

  return { ok: true, state: next, step, warnings };
}
