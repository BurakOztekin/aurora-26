import type { Dataset } from '../data/scenario';
import type { ModuleStatus, SimState } from './types';

export function createInitialState(data: Dataset): SimState {
  return {
    elapsedMin: data.mission.elapsed_min,
    energy: data.resources.energy_units,
    oxygen: data.resources.oxygen_units,
    bots: Object.fromEntries(data.bots.map((b) => [b.id, { battery: b.battery_units }])),
    inventory: Object.fromEntries(data.inventory.map((p) => [p.id, p.quantity])),
    modules: Object.fromEntries(
      data.modules.map((m) => [
        m.id,
        { status: m.status as ModuleStatus, health: m.health_percent, reading: m.reading },
      ]),
    ),
    completed: [...data.initial_state.completed_action_ids],
    log: [],
    departed: data.mission.departed,
    departedAtMin: null,
  };
}

export function oxygenRate(data: Dataset, state: SimState): number {
  return state.modules.life?.status === 'nominal'
    ? data.resources.oxygen_rate_restored_per_min
    : data.resources.oxygen_rate_faulted_per_min;
}
