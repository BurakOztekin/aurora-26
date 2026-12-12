import { actionById, botById, moduleById, partById, type Dataset } from '../data/scenario';
import { SKILL_LABEL, STATUS_LABEL } from '../data/labels';
import { oxygenRate } from './state';
import type { Command, Rejection, SimState } from './types';

const actionName = (data: Dataset, id: string) => actionById(data, id)?.name ?? id;

/** Komutu kontrol eder. Boş dizi = geçerli. Sıra PLAN.md §5.3. */
export function validateCommand(data: Dataset, state: SimState, cmd: Command): Rejection[] {
  if (state.departed) {
    return [{ code: 'ALREADY_DEPARTED', message: 'Kapsül ayrıldı; yeni komut verilemez.' }];
  }
  const action = actionById(data, cmd.action_id);
  const bot = botById(data, cmd.bot_id);
  const early: Rejection[] = [];
  if (!action) early.push({ code: 'UNKNOWN_ACTION', message: 'Bilinmeyen görev.', ref: cmd.action_id });
  if (!bot) early.push({ code: 'UNKNOWN_BOT', message: 'Bilinmeyen robot.', ref: cmd.bot_id });
  if (!action || !bot) return early;

  const out: Rejection[] = [];

  if (state.completed.includes(action.id)) {
    out.push({
      code: 'ALREADY_DONE',
      message: `«${action.name}» zaten tamamlandı; aynı görev ikinci kez uygulanamaz.`,
    });
  }

  if (!bot.skills.includes(action.required_skill)) {
    const capable = data.bots.filter((b) => b.skills.includes(action.required_skill)).map((b) => b.name);
    out.push({
      code: 'SKILL_MISMATCH',
      message: `${bot.name} «${SKILL_LABEL[action.required_skill] ?? action.required_skill}» yeteneğine sahip değil. Uygun robot: ${capable.join(', ') || 'yok'}.`,
      ref: action.required_skill,
    });
  }

  for (const dep of action.depends_on) {
    if (!state.completed.includes(dep)) {
      out.push({ code: 'DEPENDENCY_MISSING', message: `Önce «${actionName(data, dep)}» tamamlanmalı.`, ref: dep });
    }
  }

  for (const m of action.required_nominal_modules ?? []) {
    const st = state.modules[m]?.status;
    if (st !== 'nominal') {
      out.push({
        code: 'MODULE_NOT_NOMINAL',
        message: `«${moduleById(data, m)?.name ?? m}» nominal değil (şu an: ${STATUS_LABEL[st ?? ''] ?? st}).`,
        ref: m,
      });
    }
  }

  for (const x of action.exclusive_with ?? []) {
    if (state.completed.includes(x)) {
      out.push({
        code: 'EXCLUSIVE_CONFLICT',
        message: `«${actionName(data, x)}» zaten uygulandı; bu alternatif aynı planda kullanılamaz.`,
        ref: x,
      });
    }
  }

  for (const [part, need] of Object.entries(action.parts_required)) {
    const have = state.inventory[part] ?? 0;
    if (have < need) {
      out.push({
        code: 'OUT_OF_STOCK',
        message: `Stokta «${partById(data, part)?.name ?? part}» yok (gerekli ${need}, mevcut ${have}).`,
        ref: part,
      });
    }
  }

  const battery = state.bots[bot.id]?.battery ?? 0;
  if (battery < action.battery_cost) {
    out.push({
      code: 'LOW_BATTERY',
      message: `${bot.name} bataryası yetersiz (gerekli ${action.battery_cost}, mevcut ${battery}). Şarj mümkün değil.`,
    });
  }
  if (state.energy < action.energy_cost) {
    out.push({
      code: 'LOW_ENERGY',
      message: `İstasyon enerjisi yetersiz (gerekli ${action.energy_cost}, mevcut ${state.energy}).`,
    });
  }

  const end = state.elapsedMin + action.duration_min;
  if (end > data.mission.departure_deadline_min) {
    out.push({
      code: 'DEADLINE_EXCEEDED',
      message: `Görev ${end}. dakikada biter; ${data.mission.departure_deadline_min} dakikalık ayrılış sınırını aşar.`,
    });
  }

  if (state.oxygen - action.duration_min * oxygenRate(data, state) < 0) {
    out.push({ code: 'OXYGEN_DEPLETED', message: 'Bu görev sırasında oksijen sıfırın altına iner.' });
  }

  return out;
}
