import { roleLabel } from '../data/labels';
import { data } from '../data/scenario';
import { FAMILY_REPLIES, MILESTONE_CREW } from '../data/story';
import { useStore } from '../state/store';
import { Panel } from './ui';

function unlockHint(crewId: string): string {
  const modId = Object.entries(MILESTONE_CREW).find(([, id]) => id === crewId)?.[0];
  const mod = modId ? data.modules.find((m) => m.id === modId) : undefined;
  return mod ? `Mesaj, «${mod.name}» nominal olunca açılacak.` : 'Mesaj, kapsül ayrılınca açılacak.';
}

export function CrewPanel() {
  const { state } = useStore();
  const s = state.current;
  const unlocked = new Set(
    Object.entries(MILESTONE_CREW)
      .filter(([mod]) => s.modules[mod]?.status === 'nominal')
      .map(([, crew]) => crew),
  );
  if (s.departed) unlocked.add('crew_01');
  const commsUp = s.modules.comms?.status === 'nominal';

  return (
    <Panel title="Mürettebat · aile mesajları" icon="👩‍🚀" id="crew" right={<span className="text-[12px] text-ok">4/4 güvende</span>}>
      <ul className="space-y-1.5">
        {data.crew.map((c) => (
          <li key={c.id} className="rounded-lg border border-line p-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">{c.name}</span>
              <span className="text-[12px] text-muted">{roleLabel(c.role)} · <span className="text-ok">✓ güvende</span></span>
            </div>
            {unlocked.has(c.id) ? (
              <p className="fade-in mt-0.5 text-[12px] italic text-gold">“{c.family_message}”</p>
            ) : (
              <p className="mt-0.5 text-[12.5px] text-muted">✉ {unlockHint(c.id)}</p>
            )}
            {commsUp && <p className="fade-in mt-0.5 text-[12px] text-ice">📡 Aileden: “{FAMILY_REPLIES[c.id]}”</p>}
          </li>
        ))}
      </ul>
      {!commsUp && (
        <p className="mt-2 text-[12px] text-muted">📡 İletişim %45 sinyalde. Onarılırsa ailelerden canlı yanıtlar gelir (opsiyonel, 20 dk).</p>
      )}
    </Panel>
  );
}
