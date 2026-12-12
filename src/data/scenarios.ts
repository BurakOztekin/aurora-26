import { BASE_DATA, setActiveData, type Dataset } from './scenario';

/**
 * İleri seviye senaryolar (VERI_SETI.md: "ortak başlangıç senaryosundan ayrı tutun").
 * Kurallar, görevler, robotlar ve parçalar aynıdır; yalnızca başlangıç kaynakları değişir.
 * Değerler çözücüyle kalibre edildi (bkz. scenarios.test.ts).
 */
export type ScenarioId = 'base' | 'o2_leak' | 'energy_crisis' | 'crew_talk';

export interface Scenario {
  id: ScenarioId;
  name: string;
  /** Üst çubuk ve şerit için kısa açıklama */
  summary: string;
  /** Neyin değiştiği, temel değerle birlikte */
  change: string;
  resources: Partial<Dataset['resources']>;
  /** Astronotlarla sohbet ve ruh hali göstergesi açık mı */
  crewChat?: boolean;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'base',
    name: 'Temel senaryo (ortak)',
    summary: 'Tüm takımların ortak başlangıç durumu.',
    change: '',
    resources: {},
  },
  {
    id: 'o2_leak',
    name: 'İleri · Oksijen sızıntısı',
    summary: 'Bir tank sızdırdı: oksijen rezervi düşük. Yavaş filtre seçeneği artık mürettebatı eve götüremez.',
    change: `O₂ rezervi 360 (temel: ${BASE_DATA.resources.oxygen_units})`,
    resources: { oxygen_units: 360 },
  },
  {
    id: 'energy_crisis',
    name: 'İleri · Enerji krizi',
    summary: 'Güneş panelleri gölgede: istasyon enerjisi düşük. Hızlı ama enerji yiyen onarımlar ayrılışı kilitler.',
    change: `Enerji 175 (temel: ${BASE_DATA.resources.energy_units})`,
    resources: { energy_units: 175 },
  },
  {
    id: 'crew_talk',
    name: 'İleri · Mürettebat durumları',
    summary:
      'Astronotların ruh hali kararlarınıza göre değişir. Onlara mesaj yazın; uzman olan astronot sıradaki adımı önerir.',
    change: 'Kaynaklar temel senaryoyla aynı; astronotlarla sohbet açık',
    resources: {},
    crewChat: true,
  },
];

/** Kaynak değerleri temel senaryodan farklı mı (ön ayarlar ve karşılaştırmalar için) */
export const sameResourcesAsBase = (id: ScenarioId) => Object.keys(scenarioById(id).resources).length === 0;

export const scenarioById = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

/** Senaryonun veri setini üretir; temel veri nesnesi değiştirilmez. */
export function datasetFor(id: ScenarioId): Dataset {
  const sc = scenarioById(id);
  if (sc.id === 'base') return BASE_DATA;
  return { ...BASE_DATA, resources: { ...BASE_DATA.resources, ...sc.resources } };
}

/** Etkin veri setini değiştirir. Ardından store'a SET_SCENARIO gönderilmelidir. */
export function activateScenario(id: ScenarioId): void {
  setActiveData(datasetFor(id));
}
