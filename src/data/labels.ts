export const SKILL_LABEL: Record<string, string> = {
  electrical: 'Elektrik',
  mechanical: 'Mekanik',
  diagnostic: 'Tanılama',
  calibration: 'Kalibrasyon',
};

export const STATUS_LABEL: Record<string, string> = {
  critical: 'KRİTİK',
  blocked: 'KİLİTLİ',
  degraded: 'DÜŞÜK',
  nominal: 'NOMİNAL',
};

export const STATUS_ICON: Record<string, string> = {
  critical: '⛔',
  blocked: '🔒',
  degraded: '⚠',
  nominal: '✓',
};

export const SEVERITY_LABEL: Record<string, string> = {
  critical: 'KRİTİK',
  warning: 'UYARI',
  info: 'BİLGİ',
};

export const MODULE_ICON: Record<string, string> = {
  power: '⚡',
  life: '🫁',
  attitude: '🧭',
  dock: '🛰',
  comms: '📡',
  hab: '🏠',
};

export const PART_ICON = '🎁';

export const ROLE_LABEL: Record<string, string> = {
  Commander: 'Komutan',
  'Systems Engineer': 'Sistem Mühendisi',
  'Flight Engineer': 'Uçuş Mühendisi',
  'Research Specialist': 'Araştırma Uzmanı',
};
export const roleLabel = (role: string) => ROLE_LABEL[role] ?? role;
