import { actionById, type Dataset } from '../data/scenario';
import { STATUS_LABEL } from '../data/labels';

const CAPSULE_LABEL: Record<string, string> = { ready: 'HAZIR' };
import { clockAt } from './time';
import type { LaunchCheck, LaunchCheckId, LaunchStatus, SimState } from './types';

const MODULE_CHECKS: [LaunchCheckId, string, string][] = [
  ['mod_power', 'power', 'Güç dağıtımı nominal'],
  ['mod_life', 'life', 'Yaşam destek nominal'],
  ['mod_attitude', 'attitude', 'Yönelim nominal'],
  ['mod_dock', 'dock', 'Ayrılış kilidi nominal'],
];

/** Ayrılışın 10 koşulu (Hazırlık Ağacı'nın 10 ışığı). */
export function checkLaunch(data: Dataset, state: SimState): LaunchStatus {
  const r = data.resources;
  const latestArrival = data.mission.departure_deadline_min + data.mission.return_duration_min; // 480
  const checks: LaunchCheck[] = [];

  const capsuleOk = data.mission.capsule_status === 'ready' && !state.departed;
  checks.push({
    id: 'capsule',
    label: 'Kapsül hazır',
    ok: capsuleOk,
    detail: state.departed ? 'Kapsül ayrıldı' : `Durum: ${CAPSULE_LABEL[data.mission.capsule_status] ?? data.mission.capsule_status}`,
  });

  for (const [id, modId, label] of MODULE_CHECKS) {
    if (!data.launch_requirements.required_module_ids.includes(modId)) continue;
    const st = state.modules[modId]?.status;
    checks.push({ id, label, ok: st === 'nominal', detail: `Durum: ${st ? STATUS_LABEL[st] ?? st : 'bilinmiyor'}` });
  }

  const verifyOk = data.launch_requirements.required_completed_action_ids.every((a) => state.completed.includes(a));
  checks.push({
    id: 'act_verify',
    label: 'Dönüş kontrol listesi doğrulandı',
    ok: verifyOk,
    detail: verifyOk
      ? 'SCOUT doğrulamayı tamamladı'
      : `«${data.launch_requirements.required_completed_action_ids.map((a) => actionById(data, a)?.name ?? a).join(', ')}» görevi bekleniyor`,
  });

  const safe = data.crew.filter((c) => c.status === data.launch_requirements.crew_status).length;
  checks.push({
    id: 'crew',
    label: 'Mürettebat güvende',
    ok: safe === data.crew.length,
    detail: `${safe}/${data.crew.length} güvende`,
  });

  checks.push({
    id: 'energy',
    label: `Enerji ≥ ${r.minimum_energy_at_departure}`,
    ok: state.energy >= r.minimum_energy_at_departure,
    detail: `Enerji ${state.energy}`,
  });
  checks.push({
    id: 'oxygen',
    label: `Oksijen ≥ ${r.minimum_oxygen_at_departure}`,
    ok: state.oxygen >= r.minimum_oxygen_at_departure,
    detail: `O₂ ${state.oxygen}`,
  });

  const arrivalMin = state.elapsedMin + data.mission.return_duration_min;
  checks.push({
    id: 'time',
    label: 'Varış 06:00 UTC öncesi',
    ok: arrivalMin <= latestArrival,
    detail: `Şimdi ayrılırsa varış ${clockAt(data, arrivalMin)} UTC`,
  });

  return { ready: checks.every((c) => c.ok), checks };
}

export type DepartResult =
  | { ok: true; state: SimState; arrivalMin: number }
  | { ok: false; failed: LaunchCheck[] };

export function depart(data: Dataset, state: SimState): DepartResult {
  const status = checkLaunch(data, state);
  if (!status.ready) return { ok: false, failed: status.checks.filter((c) => !c.ok) };
  const next = structuredClone(state);
  next.departed = true;
  next.departedAtMin = state.elapsedMin;
  return { ok: true, state: next, arrivalMin: state.elapsedMin + data.mission.return_duration_min };
}
