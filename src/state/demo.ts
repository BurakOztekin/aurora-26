import type { Dispatch } from 'react';
import { TRAP_QUEUE } from '../data/story';
import { OPTIMAL_QUEUE } from '../engine/nova';
import { activateScenario } from '../data/scenarios';
import { prefersReducedMotion, type Action, type AppState } from './store';

/**
 * Otomatik demo: jüri sunumu için senaryoyu baştan sona oynatır.
 * Yalnızca kullanıcının da basabileceği eylemleri sırayla gönderir; motor kuralları aynen geçerlidir.
 */
let runId = 0;

export function isDemoRunning(): boolean {
  return runId % 2 === 1;
}

export function stopDemo(dispatch: Dispatch<Action>): void {
  if (isDemoRunning()) runId++;
  dispatch({ type: 'RUN_STOP' });
  dispatch({ type: 'DEMO_CAPTION', caption: null });
}

function focusPanel(id: string) {
  const el = document.getElementById(`${id}-title`);
  el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

export async function runDemo(dispatch: Dispatch<Action>, getState: () => AppState): Promise<void> {
  if (isDemoRunning()) return;
  const id = ++runId;
  const alive = () => runId === id;
  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
  const say = (caption: string) => dispatch({ type: 'DEMO_CAPTION', caption });

  try {
    // Demo her zaman ortak temel senaryoyla oynar.
    activateScenario('base');
    dispatch({ type: 'SET_SCENARIO', id: 'base' });
    focusPanel('alerts');
    say('1/4 · Başlangıç: 3 kritik arıza. Yaşam destek arızalı, oksijen 2/dk tükeniyor. Kök neden güç hattı.');
    await wait(4500);
    if (!alive()) return;

    dispatch({ type: 'QUEUE_LOAD', cmds: TRAP_QUEUE, label: 'Tuzak senaryosu: yaşam destek ertelendi, iletişim eklendi' });
    focusPanel('queue');
    say('2/4 · Tuzak: yaşam destek ertelenir, iletişim eklenir. NOVA ⛔ dönüşsüz noktayı plan çalışmadan önce işaretler.');
    await wait(7000);
    if (!alive()) return;

    dispatch({ type: 'QUEUE_LOAD', cmds: OPTIMAL_QUEUE, label: 'Optimal plan (190 dk)' });
    say('3/4 · NOVA önerisi: önce güç, hemen ardından yaşam destek. 190 dk, O₂ 190 kalır. Plan çalıştırılıyor…');
    await wait(3500);
    if (!alive()) return;

    dispatch({ type: 'RUN_START' });
    await wait(100);
    while (alive() && getState().executing) await wait(150);
    if (!alive()) return;
    if (getState().queue.length > 0) {
      say('Demo durdu: bir adım reddedildi. Ayrıntı bildirimde.');
      return;
    }

    focusPanel('tree');
    say('4/4 · Hazırlık ağacının 10 ışığı yandı. Ayrılış onayı veriliyor…');
    await wait(3500);
    if (!alive()) return;

    dispatch({ type: 'DEPART' });
    dispatch({ type: 'DEMO_CAPTION', caption: null });
  } finally {
    if (alive()) runId++;
  }
}
