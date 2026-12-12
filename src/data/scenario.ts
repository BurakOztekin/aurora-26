import raw from './space_station.json?raw';

export interface RepairAction {
  id: string;
  name: string;
  module_id: string;
  required_skill: string;
  duration_min: number;
  energy_cost: number;
  battery_cost: number;
  parts_required: Record<string, number>;
  depends_on: string[];
  module_updates: Record<string, string>;
  exclusive_with?: string[];
  required_nominal_modules?: string[];
}

export interface Dataset {
  meta: { dataset: string; version: string; as_of: string; locale: string; fictional: boolean };
  mission: {
    id: string; station: string; ai_core: string; crew_count: number;
    arrival_deadline: string; return_duration_min: number; departure_deadline_min: number;
    elapsed_min: number; capsule_status: string; departed: boolean;
  };
  crew: { id: string; name: string; role: string; status: string; family_message: string }[];
  resources: {
    energy_units: number; oxygen_units: number;
    oxygen_rate_faulted_per_min: number; oxygen_rate_restored_per_min: number;
    minimum_energy_at_departure: number; minimum_oxygen_at_departure: number;
  };
  inventory: { id: string; name: string; quantity: number }[];
  modules: {
    id: string; name: string; status: string; health_percent: number;
    metric: string; reading: number; nominal_reading: number; unit: string;
  }[];
  bots: { id: string; name: string; battery_units: number; skills: string[]; status: string }[];
  telemetry: { id: string; timestamp: string; module_id: string; metric: string; value: number; unit: string }[];
  event_logs: { id: string; timestamp: string; module_id: string; severity: 'info' | 'warning' | 'critical'; message: string }[];
  repair_actions: RepairAction[];
  launch_requirements: { required_module_ids: string[]; required_completed_action_ids: string[]; crew_status: string };
  nova_messages: { id: string; message: string }[];
  simulation_rules: Record<string, string | boolean>;
  initial_state: { completed_action_ids: string[]; crew_status: string };
}

export const RAW_DATASET: string = raw;
/** Ortak temel senaryo (space_station.json, değiştirilmez). */
export const BASE_DATA: Dataset = JSON.parse(raw) as Dataset;
/**
 * Etkin veri seti. Varsayılan temel senaryodur; ileri seviye senaryo seçilince
 * yalnızca başlangıç kaynakları farklı, kuralları aynı bir kopya ile değiştirilir (bkz. scenarios.ts).
 */
export let data: Dataset = BASE_DATA;
export function setActiveData(d: Dataset): void {
  data = d;
}

/** Masaüstündeki orijinal space_station.json dosyasının SHA-256 özeti. */
export const EXPECTED_DATA_SHA256 = '3fbd2a7819eabf2f8966b89bf8dafcd22897342dbd4fc22523201c9791b7f22d';

export const actionById = (d: Dataset, id: string) => d.repair_actions.find((a) => a.id === id);
export const botById = (d: Dataset, id: string) => d.bots.find((b) => b.id === id);
export const moduleById = (d: Dataset, id: string) => d.modules.find((m) => m.id === id);
export const partById = (d: Dataset, id: string) => d.inventory.find((p) => p.id === id);
