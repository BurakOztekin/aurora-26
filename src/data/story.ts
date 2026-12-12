/** Kurgusal hikâye verisi. Ortak veri setinden ayrı tutulur. */

/** Hangi modül nominal olunca hangi astronotun aile mesajı belirir. */
export const MILESTONE_CREW: Record<string, string> = {
  power: 'crew_02', // Ece: "Ağacın ışıklarını benim için açık bırakın."
  life: 'crew_03', // Mert: "Sıcak çikolatayı özledim."
  attitude: 'crew_04', // Selin: "Eve döndüğümde anlatacak çok şeyim var."
  // crew_01 (Deniz) ayrılışta
};

/** İletişim onarıldığında Dünya'dan gelen canlı yanıtlar. */
export const FAMILY_REPLIES: Record<string, string> = {
  crew_01: 'Masada senin yerin hazır, komutan.',
  crew_02: 'Işıklar açık, söz. Yıldız seni bekliyor.',
  crew_03: 'Sıcak çikolata ocakta, marşmelovlar hazır.',
  crew_04: 'Hikâyelerini dinlemek için sabırsızlanıyoruz.',
};

export const TRAP_QUEUE = [
  { bot_id: 'scout', action_id: 'scan' },
  { bot_id: 'spark', action_id: 'power_fix' },
  { bot_id: 'spark', action_id: 'attitude_fix' },
  { bot_id: 'scout', action_id: 'calibrate' },
  { bot_id: 'patch', action_id: 'dock_fix' },
  { bot_id: 'spark', action_id: 'comms_fix' },
];
