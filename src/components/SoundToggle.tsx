import { useSyncExternalStore } from 'react';
import { isSoundEnabled, playLight, setSoundEnabled, subscribeSound } from '../audio/sound';
import { useStore } from '../state/store';

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(subscribeSound, isSoundEnabled, () => false);
}

/** Ses / alarm sesi düğmesi. Üst çubukta ve Alarmlar panelinde aynı durumu gösterir. */
export function SoundToggle({ compact = false }: { compact?: boolean }) {
  const on = useSoundEnabled();
  const { dispatch } = useStore();
  return (
    <button
      type="button"
      aria-label={on ? 'Sesi ve Jingle Alarmını sessize al' : 'Sesi ve Jingle Alarmını aç'}
      title={on ? 'Sessize al (alarm ve Noel sesleri)' : 'Sesi aç'}
      onClick={() => {
        if (on) {
          setSoundEnabled(false);
          return;
        }
        const ok = setSoundEnabled(true);
        if (ok) playLight(5);
        else dispatch({ type: 'NOTIFY', level: 'warn', title: 'Ses açılamadı', text: 'Bu tarayıcı sayfa seslerini engelliyor.' });
      }}
      className={
        compact
          ? `rounded-md border px-2 py-0.5 text-[12.5px] font-semibold ${on ? 'border-line text-snow hover:bg-panel-2' : 'border-gold/60 text-gold'}`
          : `rounded-lg border px-3 py-1.5 text-sm ${on ? 'border-line hover:bg-panel-2' : 'border-gold/60 text-gold'}`
      }
    >
      {on ? (compact ? '🔔 Sessize al' : '🔔 Ses açık') : '🔕 Sessizde'}
    </button>
  );
}
