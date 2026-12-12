export type ModuleStatus = 'critical' | 'degraded' | 'blocked' | 'nominal';

export interface Command {
  bot_id: string;
  action_id: string;
}

export interface ModuleState {
  status: ModuleStatus;
  health: number;
  reading: number;
}

export interface ExecutedStep {
  command: Command;
  startMin: number;
  endMin: number;
  oxygenRate: number;
  energyBefore: number;
  energyAfter: number;
  oxygenBefore: number;
  oxygenAfter: number;
  batteryAfter: number;
  moduleChanges: Record<string, ModuleStatus>;
}

export interface SimState {
  elapsedMin: number;
  energy: number;
  oxygen: number;
  bots: Record<string, { battery: number }>;
  inventory: Record<string, number>;
  modules: Record<string, ModuleState>;
  completed: string[];
  log: ExecutedStep[];
  departed: boolean;
  departedAtMin: number | null;
}

export type RejectCode =
  | 'ALREADY_DEPARTED'
  | 'UNKNOWN_ACTION'
  | 'UNKNOWN_BOT'
  | 'ALREADY_DONE'
  | 'SKILL_MISMATCH'
  | 'DEPENDENCY_MISSING'
  | 'MODULE_NOT_NOMINAL'
  | 'EXCLUSIVE_CONFLICT'
  | 'OUT_OF_STOCK'
  | 'LOW_BATTERY'
  | 'LOW_ENERGY'
  | 'DEADLINE_EXCEEDED'
  | 'OXYGEN_DEPLETED';

export interface Rejection {
  code: RejectCode;
  message: string;
  ref?: string;
}

export type WarningCode = 'RESERVE_ENERGY' | 'RESERVE_OXYGEN' | 'POINT_OF_NO_RETURN';

export interface Warning {
  code: WarningCode;
  message: string;
}

export type ApplyResult =
  | { ok: true; state: SimState; step: ExecutedStep; warnings: Warning[] }
  | { ok: false; rejections: Rejection[] };

export type LaunchCheckId =
  | 'capsule'
  | 'mod_power'
  | 'mod_life'
  | 'mod_attitude'
  | 'mod_dock'
  | 'act_verify'
  | 'crew'
  | 'energy'
  | 'oxygen'
  | 'time';

export interface LaunchCheck {
  id: LaunchCheckId;
  label: string;
  ok: boolean;
  detail: string;
}

export interface LaunchStatus {
  ready: boolean;
  checks: LaunchCheck[];
}

export interface PlanStep {
  command: Command;
  valid: boolean;
  rejections: Rejection[];
  startMin: number;
  endMin: number;
  energyAfter: number;
  oxygenAfter: number;
  oxygenRate: number;
  oxygenDelta: number;
  energyDelta: number;
  batteryAfter: number;
  reachableAfter: boolean;
}

export interface PlanProjection {
  steps: PlanStep[];
  finalState: SimState;
  launch: LaunchStatus;
}
