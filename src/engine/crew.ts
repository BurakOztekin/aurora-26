/**
 * Astronot cevabı: kural tabanlı, internetsiz. Gerçek AI API'si yok (API anahtarı ve ağ isteği yasak).
 * Cevap; o anki simülasyon durumundan (O₂, hazırlık ışıkları, dönüşsüz nokta), astronotun kişiliğinden
 * ve uzmanlık alanından üretilir. Tek cümledir. Uzman astronot sıradaki adımı önerebilir; öneriyi
 * çalıştırmak yine kullanıcının kararıdır (yalnızca plana eklenir).
 */
import { actionById, type Dataset } from '../data/scenario';
import { checkLaunch } from './launch';
import { solve } from './solver';
import { oxygenRate } from './state';
import { clockAt } from './time';
import type { Command, SimState } from './types';

export type Mood = 'calm' | 'hopeful' | 'worried' | 'scared' | 'excited' | 'home';

/** Ruh hali her zaman ikon + metinle gösterilir (yalnızca renge güvenilmez). */
export const MOOD_LABEL: Record<Mood, { icon: string; text: string }> = {
  calm: { icon: '😌', text: 'Sakin' },
  hopeful: { icon: '🙂', text: 'Umutlu' },
  worried: { icon: '😟', text: 'Endişeli' },
  scared: { icon: '😨', text: 'Korkmuş' },
  excited: { icon: '🤩', text: 'Heyecanlı' },
  home: { icon: '🥰', text: 'Eve dönüyor' },
};

export type Intent =
  | 'greet' | 'status' | 'oxygen' | 'energy' | 'next' | 'time' | 'family' | 'cheer' | 'thanks'
  | 'feeling' | 'robot' | 'module' | 'risk' | 'identity' | 'joke' | 'xmas' | 'food' | 'view' | 'yes' | 'unknown';

/** Türkçe karakterleri sadeleştirir: "Oksijen NE DURUMDA?" → "oksijen ne durumda?" */
export function normalizeTr(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/₂/g, '2');
}

/** Sıra önemlidir: ilk eşleşen niyet kazanır ("korkma" teşvik, "korkuyor musun" duygu). */
const INTENT_WORDS: [Intent, string[]][] = [
  ['thanks', ['tesekkur', 'sagol', 'eyvallah']],
  ['cheer', ['korkma', 'merak etme', 'basaracagiz', 'basaracaksiniz', 'guvenin', 'dayan', 'yanindayiz', 'cesaret', 'iyi olacak', 'kurtaracagiz']],
  ['feeling', ['heyecan', 'hissed', 'hissi', 'korku', 'korkuyor', 'korktu', 'mutlu', 'gergin', 'stres', 'endise', 'moral', 'uzgun', 'sikil', 'yorgun', 'keyif', 'kaygi', 'panik', 'sevin']],
  ['oxygen', ['oksijen', 'o2', 'nefes', '=hava', 'co2', 'filtre', 'yasam destek']],
  ['energy', ['enerji', 'guc', 'elektrik', 'sigorta']],
  ['robot', ['robot', '=bot', 'botlar', 'spark', 'patch', 'scout', 'batarya', 'sarj']],
  ['module', ['yonelim', 'itki', 'kalibr', 'kilit', 'kenetlen', 'iletisim', 'sinyal', 'anten', 'telsiz', 'modul', 'ariza', 'tamir', 'onari', 'onar']],
  ['xmas', ['noel', 'yilbasi', 'hediye', '=kar', 'kardan', 'agac', '=sus', 'jingle', 'cam agaci']],
  ['next', ['ne yap', 'siradaki', 'sonraki', 'oneri', 'oner', 'yardim', 'hangi gorev', 'nereden basla', 'plan', 'tavsiye', 'ne edelim', 'nasil yap']],
  ['time', ['saat', 'ne zaman', 'varis', 'ayrilis', 'zaman', 'kac dakika', 'sure', 'yetisir', 'yetis']],
  ['risk', ['risk', 'tehlike', 'basaramaz', 'ya olmazsa', 'sans', 'ihtimal', 'emin mi', 'tehlikede', 'guvende mi', 'olur mu']],
  ['identity', ['kimsin', 'gorevin', 'ne is', 'kendini tanit', 'adin', 'uzmanlik', 'ne yapiyorsun']],
  ['joke', ['saka', 'espri', 'komik', 'guldur', 'fikra']],
  ['food', ['yemek', '=ac', 'acikt', 'cikolata', 'kahve', '=cay', 'yiyecek', 'aksam yeme']],
  ['view', ['dunya', 'manzara', 'pencere', 'gokyuzu', 'yildizlar', 'gorunuyor']],
  ['family', ['aile', 'anne', 'baba', 'cocuk', 'kardes', 'es ', '=ev', '=eve', '=evde', '=evin', 'mesaj', 'ozle', 'sevdik']],
  ['status', ['durum', 'nasil gidiyor', 'ne alemde', 'rapor', 'nasilsin', 'iyi misin', 'naber', 'ne var ne yok']],
  ['greet', ['merhaba', 'selam', 'gunaydin', 'iyi aksamlar', 'iyi geceler', '=hey', '=alo']],
  ['yes', ['=evet', '=tamam', '=olur', 'anlasildi', '=peki', '=ok', '=okey', 'anladim']],
];

/**
 * Anahtar kelime eşleşmesi: boşluklu ifadeler metin içinde, tek kelimeler sözcük başında aranır
 * (Türkçe ekler için: "oksijenimiz" → "oksijen"). "=" ile başlayanlar tam sözcük olmalı ("ev" ≠ "evet").
 */
export function detectIntent(message: string): Intent {
  const m = normalizeTr(message);
  const tokens = m.split(/[^a-z0-9]+/).filter(Boolean);
  const hit = (w: string) =>
    w.startsWith('=') ? tokens.includes(w.slice(1)) : w.includes(' ') ? m.includes(w) : tokens.some((t) => t.startsWith(w));
  for (const [intent, words] of INTENT_WORDS) if (words.some(hit)) return intent;
  return 'unknown';
}

/** Mesajdaki modül adı → modül id */
const MODULE_WORDS: [string, string[]][] = [
  ['attitude', ['yonelim', 'itki', 'kalibr']],
  ['dock', ['kilit', 'kenetlen']],
  ['comms', ['iletisim', 'sinyal', 'anten', 'telsiz']],
  ['life', ['yasam', 'filtre', 'oksijen']],
  ['power', ['guc', 'sigorta', 'elektrik']],
];

export function detectModule(message: string): string | null {
  const tokens = normalizeTr(message).split(/[^a-z0-9]+/).filter(Boolean);
  for (const [id, words] of MODULE_WORDS) if (words.some((w) => tokens.some((t) => t.startsWith(w)))) return id;
  return null;
}

export interface CrewContext {
  mood: Mood;
  oxygen: number;
  rate: number;
  /** O₂ ayrılış eşiğine (60) bu hızla kaç dakikada iner */
  o2Minutes: number;
  energy: number;
  lit: number;
  missing: string[];
  ready: boolean;
  reachable: boolean;
  next: Command | null;
  /** En iyi planın kalan adımları */
  plan: Command[];
  /** En iyi planla ayrılışta kalacak O₂ (yoksa null) */
  o2AtDeparture: number | null;
  /** Şimdiden en iyi planla tahmini varış (HH:mm UTC) */
  arrival: string | null;
  commsUp: boolean;
}

/** En iyi planla ayrılışta eşiğin üstünde kalacak O₂ bundan azsa astronotlar endişelenir. */
const O2_WORRY_SLACK = 50;

export function crewContext(data: Dataset, state: SimState): CrewContext {
  const launch = checkLaunch(data, state);
  const lit = launch.checks.filter((c) => c.ok).length;
  const rate = oxygenRate(data, state);
  const minO2 = data.resources.minimum_oxygen_at_departure;
  const o2Minutes = Math.max(0, Math.floor((state.oxygen - minO2) / rate));
  const best = state.departed || launch.ready ? null : solve(data, state);
  const reachable = state.departed || launch.ready || best !== null;
  const ret = data.mission.return_duration_min;
  const arrival = state.departed
    ? clockAt(data, (state.departedAtMin ?? state.elapsedMin) + ret)
    : launch.ready
      ? clockAt(data, state.elapsedMin + ret)
      : best
        ? clockAt(data, best.finalState.elapsedMin + ret)
        : null;
  let mood: Mood = 'calm';
  if (state.departed) mood = 'home';
  else if (!reachable) mood = 'scared';
  else if (launch.ready) mood = 'excited';
  else if (best && best.finalState.oxygen - minO2 < O2_WORRY_SLACK) mood = 'worried';
  else if (lit >= 8) mood = 'hopeful';
  return {
    mood,
    oxygen: state.oxygen,
    rate,
    o2Minutes,
    energy: state.energy,
    lit,
    missing: launch.checks.filter((c) => !c.ok).map((c) => c.label),
    ready: launch.ready,
    reachable,
    next: best?.commands[0] ?? null,
    plan: best?.commands ?? [],
    o2AtDeparture: best ? best.finalState.oxygen : launch.ready ? state.oxygen : null,
    arrival,
    commsUp: state.modules.comms?.status === 'nominal',
  };
}

interface Persona {
  /** Uzman olduğu modüller (öneri yalnızca uzmandan ya da komutandan gelir) */
  domains: string[] | 'all';
  /** Komutan korkusunu belli etmez: "korkmuş" yerine "endişeli" görünür */
  composed?: boolean;
  greet: string[];
  family: (c: CrewContext) => string;
  cheer: string;
  thanks: string;
  unknown: string;
  identity: string;
  jokes: string[];
  xmas: string;
  food: string;
}

const PERSONAS: Record<string, Persona> = {
  crew_01: {
    domains: 'all',
    composed: true,
    greet: ['Görev kontrol, Deniz dinliyor; ekip yerinde ve kararlarınızı bekliyor.', 'Komutan Deniz burada; kısa ve net konuşalım, vaktimiz değerli.'],
    family: (c) =>
      c.commsUp ? 'Masada yerimin hazır olduğunu duydum; bu Noel hepimiz birlikte olacağız.' : 'Ailelerimize söz verdim: bu Noel birlikte olacağız, iletişim açılınca bunu kendim söyleyeceğim.',
    cheer: 'Ekibime güveniyorum, size de güveniyorum; adım adım ilerleyelim.',
    thanks: 'Asıl teşekkürü siz hak ediyorsunuz görev kontrol; devam edelim.',
    unknown: 'Anlaşıldı görev kontrol; durum, oksijen ya da sıradaki adımı sorarsanız net cevap veririm.',
    identity: 'Komutan Deniz Ayaz; ekibin güvenliği ve ayrılış kararı benim sorumluluğumda, her alanda öneri verebilirim.',
    jokes: ['Uzayda en zor şey ne biliyor musunuz: Noel\'de bacası olmayan bir istasyona hediye getirmek.', 'Ekip bana komutan der, sıcak çikolata sırası gelince herkes komutan olur.'],
    xmas: 'Noel\'i hep birlikte evde geçireceğiz, bu benim ekibime sözüm.',
    food: 'Yemekten önce dönüş: önce ışıkları yakalım, sofrayı sonra konuşuruz.',
  },
  crew_02: {
    domains: ['power', 'comms'],
    greet: ['Selam görev kontrol, Ece burada; elektrik panosunun başındayım.', 'Merhaba! Ece ben; güç hattını izliyorum, siz de ağacın ışıklarını izleyin.'],
    family: (c) =>
      c.commsUp ? 'Işıkların açık kaldığını duydum, yıldız beni bekliyormuş; gözlerim doldu.' : 'Ailem ağacın ışıklarını benim için açık bıraksın; bizim ağaçtaki ışıkları da birlikte yakalım.',
    cheer: 'Teşekkürler, sesinizi duymak iyi geldi; devreler kadar ben de sağlamım.',
    thanks: 'Ne demek, ışıklar yandıkça ben de ısınıyorum!',
    unknown: 'Bunu tam anlayamadım; güç, enerji ya da iletişimle ilgili her şeyi sorabilirsiniz.',
    identity: 'Ben Ece, sistem mühendisiyim; güç dağıtımı ve iletişim benim alanım.',
    jokes: ['Elektrikçi olarak söylüyorum: Noel ağacındaki ışıklar bile bizim sigortadan daha sağlam.', 'Bana \'enerjik\' derler; ama 30\'un altına inersem ben de kilitlenirim!'],
    xmas: 'Evdeki ağacın ışıkları benim için açık bekliyor; hazırlık ağacımızın 10 ışığını da birlikte yakalım.',
    food: 'Annemin Noel kurabiyeleri aklımda; ama önce güç hattı, sonra kurabiye.',
  },
  crew_03: {
    domains: ['attitude', 'dock'],
    greet: ['Mert burada; yönelim kontrolündeyim, sıcak çikolata hariç her şey elimde.', 'Selam görev kontrol! Rota hesapları bende, sorularınızı bekliyorum.'],
    family: (c) =>
      c.commsUp ? 'Ocakta sıcak çikolata varmış; marşmelovlara dokunmasınlar, geliyorum!' : 'Sıcak çikolatayı çok özledim; eve varınca ilk iş ocağı yakacağım.',
    cheer: 'Moral yerinde; rotayı çizdik, sadece doğru sırayla gitmemiz lazım.',
    thanks: 'Rica ederim; bir sıcak çikolata borçlusunuz ama.',
    unknown: 'Hmm, rota hesaplarında böyle bir terim yok; yönelim, kilit ya da varış saatini sorun.',
    identity: 'Mert ben, uçuş mühendisiyim; yönelim, ayrılış kilidi ve dönüş rotası bende.',
    jokes: ['Rota hesabı kolay; asıl zor olan sıcak çikolatayı sıfır yerçekiminde bardakta tutmak.', 'Kapsüle bir kızak çanı taktım; Dünya\'ya inerken herkes bizi duysun diye.'],
    xmas: 'Kardan adam yapmayı çok özledim; burada kar yok, sadece yıldız tozu var.',
    food: 'Sıcak çikolata ve marşmelov; eve varınca ilk iş bu, söz.',
  },
  crew_04: {
    domains: ['life'],
    greet: ['Merhaba, Selin burada; yaşam destek ölçümlerini takip ediyorum.', 'Selin dinliyor; CO₂ değerleri ve oksijen tablosu önümde.'],
    family: (c) =>
      c.commsUp ? 'Hikâyelerimi dinlemek için sabırsızlanıyorlarmış; ben de anlatmak için!' : 'Eve döndüğümde anlatacak çok şeyim var; önce buradan sağ salim çıkalım.',
    cheer: 'Verilere bakınca umutluyum; sakin kalırsak hesap tutuyor.',
    thanks: 'Ben teşekkür ederim; ölçümleri sizinle paylaşmak güven veriyor.',
    unknown: 'Bunu ölçemiyorum; oksijen, CO₂ ya da yaşam destekle ilgili soruları cevaplayabilirim.',
    identity: 'Selin ben, araştırma uzmanıyım; yaşam destek, CO₂ ve oksijen ölçümlerini ben takip ediyorum.',
    jokes: ['Ölçtüm: Noel ruhu bu istasyonda yüzde yüz, CO₂ ise biraz fazla.', 'Bilimsel gerçek: hediye paketlerini sıfır yerçekiminde açmak iki kat sürüyor.'],
    xmas: 'Noel sabahı ailemle yıldızlara bakıp onlara buradan nasıl göründüğünü anlatacağım.',
    food: 'Menüde kurutulmuş yemek var; ama ölçümlerime göre ev yemeği moral değerini iki katına çıkarıyor.',
  },
};

const DOMAIN_EXPERT: Record<string, string> = { power: 'crew_02', comms: 'crew_02', attitude: 'crew_03', dock: 'crew_03', life: 'crew_04' };

export interface CrewReply {
  mood: Mood;
  intent: Intent;
  text: string;
  /** Uzman önerisi: yalnızca kuyruğa eklenir, çalıştırılmaz */
  suggestion?: { cmd: Command; label: string };
}

const pick = <T,>(arr: T[], turn: number) => arr[Math.abs(turn) % arr.length];

export function crewReply(data: Dataset, state: SimState, crewId: string, message: string, turn = 0): CrewReply {
  const persona = PERSONAS[crewId] ?? PERSONAS.crew_01;
  const name = (id: string) => data.crew.find((c) => c.id === id)?.name.split(' ')[0] ?? 'ekip';
  const c = crewContext(data, state);
  const mood: Mood = persona.composed && c.mood === 'scared' ? 'worried' : c.mood;
  const intent = detectIntent(message);
  const out = (text: string, suggestion?: CrewReply['suggestion']): CrewReply => ({ mood, intent, text, suggestion });

  // Duruma bağlı genel cümleler (her niyette önce bunlar kontrol edilir)
  if (c.mood === 'home') {
    if (intent === 'family') return out(persona.family(c));
    return out(`Kapsüldeyiz ve eve gidiyoruz, varış ${c.arrival} UTC; bu Noel'i size borçluyuz görev kontrol!`);
  }
  if (c.mood === 'scared' && intent !== 'family' && intent !== 'thanks') {
    return out(
      persona.composed
        ? 'Açık konuşacağım: bu durumdan hiçbir sıra bizi eve götürmüyor, "Geri al" ile son adımı geri alıp yeniden planlayalım.'
        : `Korkuyorum görev kontrol, hesaplar bu durumdan eve dönüş göstermiyor; lütfen "Geri al" ile son adımı geri alın.`,
    );
  }

  const nextAction = c.next ? actionById(data, c.next.action_id) : undefined;
  const nextBot = c.next ? data.bots.find((b) => b.id === c.next!.bot_id)?.name : undefined;
  const isExpert = (moduleId: string) => persona.domains === 'all' || persona.domains.includes(moduleId);

  const moduleName = (id: string) => data.modules.find((m) => m.id === id)?.name ?? id;
  const STATUS_TR: Record<string, string> = { critical: 'KRİTİK', blocked: 'KİLİTLİ', degraded: 'DÜŞÜK', nominal: 'NOMİNAL' };

  switch (intent) {
    case 'feeling':
      switch (mood) {
        case 'excited':
          return out('Heyecan mı? Kalbim küt küt atıyor; on ışığın onu da yandı, tek eksik sizin ayrılış onayınız!');
        case 'hopeful':
          return out(`Heyecanlıyım ama temkinliyim; ${c.lit}/10 ışık yandı, eksik: ${c.missing.slice(0, 2).join(', ')}.`);
        case 'worried':
          return out(`Açıkçası gerginim; en iyi sırayla bile ayrılışta yalnızca ${c.o2AtDeparture} O₂ kalıyor, eşik 60.`);
        default:
          return out(
            crewId === 'crew_01'
              ? `Komutan olarak sakinim; ${c.lit}/10 ışık yanıyor ve doğru sırayla varış ${c.arrival} UTC.`
              : `Biraz heyecanlıyım ama sakinim; ${c.lit}/10 ışık yanıyor, doğru sırayla varış ${c.arrival} UTC.`,
          );
      }
    case 'identity':
      return out(persona.identity);
    case 'joke':
      return out(pick(persona.jokes, turn));
    case 'xmas':
      return out(persona.xmas);
    case 'food':
      return out(persona.food);
    case 'view':
      return out(`Pencereden Dünya pırıl pırıl görünüyor; doğru sırayla ${c.arrival} UTC'de oradayız.`);
    case 'yes':
      return out(c.ready ? 'Anlaşıldı; bütün ışıklar yanıyor, ayrılış onayı sizde.' : 'Anlaşıldı görev kontrol; hazır olduğunuzda sıradaki adımı sorun, plana ekleyelim.');
    case 'risk':
      if (c.ready) return out(`Risk kalmadı sayılır: on koşulun hepsi tamam, O₂ ${c.oxygen}; tek iş ayrılış onayı.`);
      return out(
        `Asıl risk oksijen: en iyi sırayla ayrılışta ${c.o2AtDeparture} O₂ kalıyor, eşik 60; yaşam destek gecikirse ayrılış kilitlenir.`,
      );
    case 'robot': {
      const list = data.bots.map((b) => `${b.name} ${state.bots[b.id]?.battery ?? 0}`).join(', ');
      const nb = c.next ? data.bots.find((b) => b.id === c.next!.bot_id)?.name : undefined;
      return out(`Batarya durumu: ${list}; şarj yok, ${nb && nextAction ? `sıradaki iş «${nextAction.name}», robot ${nb}` : 'her görevi doğru robota verin'}.`);
    }
    case 'module': {
      const mod = detectModule(message);
      if (!mod) {
        const bad = data.modules.filter((m) => state.modules[m.id] && state.modules[m.id].status !== 'nominal' && m.id !== 'hab');
        if (!bad.length) return out('Bütün modüller nominal; arıza kalmadı görev kontrol.');
        return out(`Arızalı modüller: ${bad.map((m) => `${m.name} (${STATUS_TR[state.modules[m.id].status]})`).join(', ')}.`);
      }
      const st = state.modules[mod]?.status ?? 'nominal';
      if (st === 'nominal') return out(`«${moduleName(mod)}» nominal, o taraf tamam; sıradaki işlere bakalım.`);
      const step = c.plan.find((cmd) => actionById(data, cmd.action_id)?.module_id === mod);
      const act = step ? actionById(data, step.action_id) : undefined;
      const expertId = DOMAIN_EXPERT[mod];
      if (!act) return out(`«${moduleName(mod)}» şu an ${STATUS_TR[st]}; ayrılış için zorunlu değil, en iyi planda onarımı yok.`);
      const bot = data.bots.find((b) => b.id === step!.bot_id)?.name;
      const isNow = c.next && step === c.next;
      const mine = persona.domains === 'all' || persona.domains.includes(mod);
      if (isNow && mine)
        return out(`«${moduleName(mod)}» ${STATUS_TR[st]}; tam sırası, «${act.name}» ${bot} ile yapılsın.`, { cmd: step!, label: `${act.name} · ${bot}` });
      if (isNow) return out(`«${moduleName(mod)}» ${STATUS_TR[st]} ve sırası geldi: «${act.name}»; ayrıntıyı ${name(expertId)} anlatır.`);
      return out(`«${moduleName(mod)}» ${STATUS_TR[st]}; onarımı «${act.name}», ama önce ${nextAction ? `«${nextAction.name}»` : 'önceki adımlar'} gerekiyor.`);
    }
    case 'greet':
      return out(pick(persona.greet, turn));
    case 'family':
      return out(persona.family(c));
    case 'cheer':
      return out(persona.cheer);
    case 'thanks':
      return out(persona.thanks);
    case 'oxygen': {
      const lifeOk = state.modules.life?.status === 'nominal';
      const base = `O₂ ${c.oxygen}, şu an dakikada ${c.rate} birim gidiyor, ayrılış eşiği 60'a ${c.o2Minutes} dakika var`;
      if (crewId === 'crew_04')
        return out(
          lifeOk
            ? `${base}; filtre çalışıyor, tüketim yarıya indi, nefesimiz rahatladı.`
            : `${base}; filtre onarılırsa tüketim 1/dk'ya düşer, her erken dakika 1 O₂ kazandırır.`,
          !lifeOk && nextAction?.module_id === 'life' && c.next ? { cmd: c.next, label: `${nextAction.name} · ${nextBot}` } : undefined,
        );
      if (mood === 'worried') return out(`Endişeliyim: ${base}, en iyi planla bile ayrılışta yalnızca ${c.o2AtDeparture} O₂ kalıyor; hata payımız çok az.`);
      return out(`${base}; şimdilik idare ediyoruz ama ${name('crew_04')} yaşam desteğin erken onarılmasını istiyor.`);
    }
    case 'energy':
      if (crewId === 'crew_02')
        return out(
          `İstasyon enerjisi ${c.energy}, ayrılış için en az 30 gerekiyor; ${state.modules.power?.status === 'nominal' ? 'güç hattı nominal, sigorta yerinde' : 'kök neden güç hattı, sigorta değişmeden hiçbir şey ilerlemez'}.`,
          nextAction && ['power', 'comms'].includes(nextAction.module_id) && c.next ? { cmd: c.next, label: `${nextAction.name} · ${nextBot}` } : undefined,
        );
      return out(`Enerji ${c.energy}, sınır 30; elektrik tarafını ${name('crew_02')} benden iyi bilir.`);
    case 'time':
      if (c.ready) return out(`Şimdi ayrılırsak varış ${c.arrival} UTC, Noel sabahından çok önce evdeyiz!`);
      return out(
        crewId === 'crew_03'
          ? `Rota hesabı: en iyi sırayla varış ${c.arrival} UTC, dönüş yolculuğu ${data.mission.return_duration_min} dakika sürüyor.`
          : `En iyi planla varış ${c.arrival} UTC görünüyor; son ayrılış 04:00, yani acele etmeden ama oyalanmadan.`,
      );
    case 'next': {
      if (c.ready) return out('Bütün ışıklar yanıyor; ayrılış onayını vermek size kalmış görev kontrol!');
      if (!c.next || !nextAction) return out('Sıradaki adımı hesaplayamadım; NOVA panelindeki planlara bakalım.');
      if (isExpert(nextAction.module_id))
        return out(
          crewId === 'crew_01'
            ? `Emrim net: sıradaki adım «${nextAction.name}», ${nextBot} yapsın; plana ekleyebilirsiniz.`
            : `Bu benim alanım: sıradaki adım «${nextAction.name}», ${nextBot} ile; hazırsanız plana ekleyin.`,
          { cmd: c.next, label: `${nextAction.name} · ${nextBot}` },
        );
      const expert = DOMAIN_EXPERT[nextAction.module_id];
      return out(`Sıradaki adım «${nextAction.name}», ama bu konunun uzmanı ${name(expert)}; ona sorarsanız ayrıntısını anlatır.`);
    }
    case 'status':
    case 'unknown':
    default: {
      if (intent === 'unknown')
        return out(
          turn % 2 === 1
            ? persona.unknown
            : `Bunu tam anlayamadım ama özetleyeyim: ${c.lit}/10 ışık yanıyor, O₂ ${c.oxygen}; duygularımı, riski, robotları ya da sıradaki adımı sorabilirsiniz.`,
        );
      switch (mood) {
        case 'excited':
          return out(`On ışığın onu da yandı, O₂ ${c.oxygen}; kalbim küt küt atıyor, ayrılış onayını bekliyoruz!`);
        case 'worried':
          return out(`İçim rahat değil: O₂ ${c.oxygen}, en iyi sırayla bile ayrılışta ${c.o2AtDeparture} kalıyor, eşik 60; tek bir yanlış adım bizi kilitler.`);
        case 'hopeful':
          return out(`${c.lit}/10 ışık yandı, eksik kalan: ${c.missing.slice(0, 2).join(', ')}; eve çok yakınız.`);
        default:
          return out(`${c.lit}/10 ışık yanıyor, O₂ ${c.oxygen}; doğru sırayla gidersek varış ${c.arrival} UTC.`);
      }
    }
  }
}
