import { describe, expect, it } from 'vitest';
import { data } from '../data/scenario';
import { applyCommand } from './apply';
import { crewContext, crewReply, detectIntent } from './crew';
import { OPTIMAL_QUEUE } from './nova';
import { createInitialState } from './state';
import type { Command, SimState } from './types';

const run = (cmds: Command[], s: SimState = createInitialState(data)) =>
  cmds.reduce((st, c) => {
    const r = applyCommand(data, st, c);
    if (!r.ok) throw new Error(c.action_id);
    return r.state;
  }, s);

const C = (bot_id: string, action_id: string): Command => ({ bot_id, action_id });
const TRAP = [C('scout', 'scan'), C('spark', 'power_fix'), C('spark', 'attitude_fix'), C('scout', 'calibrate'), C('patch', 'dock_fix'), C('spark', 'comms_fix')];

describe('astronot cevabı', () => {
  it('Türkçe niyetleri ekleriyle tanır', () => {
    expect(detectIntent('Oksijen ne durumda?')).toBe('oxygen');
    expect(detectIntent('Ailene ne söylemek istersin?')).toBe('family');
    expect(detectIntent('Sıradaki adım ne olmalı')).toBe('next');
    expect(detectIntent('Selam Ece')).toBe('greet');
    expect(detectIntent('NASILSIN')).toBe('status');
    expect(detectIntent('Varış saatimiz kaç?')).toBe('time');
    expect(detectIntent('evet')).toBe('yes'); // "ev" (aile) ile karışmaz
    expect(detectIntent('Heyecan var mı heyecan')).toBe('feeling');
    expect(detectIntent('Korkuyor musun?')).toBe('feeling');
    expect(detectIntent('Korkma, yanındayız')).toBe('cheer');
    expect(detectIntent('Robotların bataryası nasıl?')).toBe('robot');
    expect(detectIntent('Yönelim sistemi ne durumda?')).toBe('module');
    expect(detectIntent('Kimsin sen?')).toBe('identity');
    expect(detectIntent('Bir şaka yap')).toBe('joke');
    expect(detectIntent('Noel planın ne?')).toBe('xmas');
    expect(detectIntent('Risk ne kadar?')).toBe('risk');
  });

  it('başlangıçta sakin; komutan optimal planın ilk adımını önerir', () => {
    const s = createInitialState(data);
    expect(crewContext(data, s).mood).toBe('calm');
    const r = crewReply(data, s, 'crew_01', 'Ne yapmalıyız?');
    expect(r.suggestion?.cmd).toEqual(OPTIMAL_QUEUE[0]);
  });

  it('uzman olmayan astronot öneriyi uzmana yönlendirir, uzman önerir', () => {
    const s = run([OPTIMAL_QUEUE[0]]); // tarama sonrası sıradaki: sigorta (güç → Ece)
    const mert = crewReply(data, s, 'crew_03', 'sıradaki adım?');
    expect(mert.suggestion).toBeUndefined();
    expect(mert.text).toContain('Ece');
    const ece = crewReply(data, s, 'crew_02', 'sıradaki adım?');
    expect(ece.suggestion?.cmd.action_id).toBe('power_fix');
  });

  it('oksijen azsa endişeli', () => {
    // O₂ 360 (oksijen sızıntısı senaryosu): en iyi planla ayrılışta 90 kalır → pay 30 < 50
    const s = { ...createInitialState(data), oxygen: 360 };
    const r = crewReply(data, s, 'crew_04', 'Durum nasıl?');
    expect(r.mood).toBe('worried');
    expect(crewReply(data, s, 'crew_02', 'oksijen?').text).toContain('90');
  });

  it('dönüşsüz noktadan sonra korkmuş; komutan soğukkanlı kalır', () => {
    const s = run(TRAP);
    expect(crewReply(data, s, 'crew_02', 'durum?').mood).toBe('scared');
    const d = crewReply(data, s, 'crew_01', 'durum?');
    expect(d.mood).toBe('worried');
    expect(d.text).toContain('Geri al');
  });

  it('dönüş yakınsa (tüm koşullar tamam) heyecanlı', () => {
    const s = run(OPTIMAL_QUEUE);
    const r = crewReply(data, s, 'crew_03', 'Ne zaman varırız?');
    expect(r.mood).toBe('excited');
    expect(r.text).toContain('03:10');
  });

  it('modül sorusunda sırası gelmişse uzman önerir, gelmemişse sırayı söyler', () => {
    const s0 = createInitialState(data);
    const early = crewReply(data, s0, 'crew_03', 'Yönelim ne durumda?');
    expect(early.suggestion).toBeUndefined();
    expect(early.text).toContain('önce');
    const s = run(OPTIMAL_QUEUE.slice(0, 3)); // scan, power_fix, life_fast → sıradaki attitude_fix
    const mert = crewReply(data, s, 'crew_03', 'Yönelim ne durumda?');
    expect(mert.suggestion?.cmd.action_id).toBe('attitude_fix');
    expect(crewReply(data, s0, 'crew_02', 'Heyecan var mı heyecan').text).toContain('heyecanlıyım');
  });

  it('cevap tek cümledir ve girdiyi değiştirmez', () => {
    const s = createInitialState(data);
    const before = JSON.stringify(s);
    for (const id of ['crew_01', 'crew_02', 'crew_03', 'crew_04'])
      for (const q of ['merhaba', 'oksijen?', 'enerji?', 'ne yapalım', 'ailen', 'teşekkürler', 'saat kaç', 'korkma', 'xyz', 'heyecan var mı', 'robotlar?', 'yönelim?', 'kimsin', 'şaka yap', 'noel', 'aç mısın', 'dünya görünüyor mu', 'risk?', 'tamam', 'arızalar neler']) {
        const t = crewReply(data, s, id, q).text;
        expect(t.replace(/[.!?]$/, '')).not.toMatch(/[.!?]\s/);
      }
    expect(JSON.stringify(s)).toBe(before);
  });
});
