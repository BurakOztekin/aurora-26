import { roleLabel } from '../data/labels';
import { data } from '../data/scenario';
import { FAMILY_REPLIES, MILESTONE_CREW } from '../data/story';
import { scenarioById } from '../data/scenarios';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { crewContext, crewReply, MOOD_LABEL, type CrewReply, type Mood } from '../engine/crew';
import { prefersReducedMotion, useStore } from '../state/store';
import { Panel } from './ui';

const MOOD_CLS: Record<Mood, string> = {
  calm: 'text-ice',
  hopeful: 'text-ok',
  worried: 'text-warn',
  scared: 'text-warn',
  excited: 'text-gold',
  home: 'text-gold',
};

function MoodTag({ mood }: { mood: Mood }) {
  const m = MOOD_LABEL[mood];
  return (
    <span className={`whitespace-nowrap text-[12px] font-semibold ${MOOD_CLS[mood]}`}>
      <span aria-hidden="true">{m.icon} </span>
      {m.text}
    </span>
  );
}

const QUICK = ['Durum nasıl?', 'Oksijen ne durumda?', 'Sıradaki adım ne?', 'Ne zaman varırız?', 'Ailene mesajın var mı?'];

interface Line {
  id: number;
  from: 'me' | string;
  text: string;
  reply?: CrewReply;
  added?: boolean;
}

/** Astronot Cevabı: kullanıcı astronota yazar, astronot duruma göre tek cümleyle cevap verir. */
function CrewChat({ crewId, onClose }: { crewId: string; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const crew = data.crew.find((c) => c.id === crewId)!;
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const turn = useRef(0);
  const nextId = useRef(1);
  const inputId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }, [lines, typing]);

  const send = (msg: string) => {
    const m = msg.trim().slice(0, 140);
    if (!m || typing) return;
    setText('');
    const myId = nextId.current++;
    setLines((l) => [...l.slice(-10), { id: myId, from: 'me', text: m }]);
    const answer = () => {
      const reply = crewReply(data, state.current, crewId, m, turn.current++);
      setLines((l) => [...l.slice(-10), { id: nextId.current++, from: crewId, text: reply.text, reply }]);
      setTyping(false);
    };
    if (prefersReducedMotion()) answer();
    else {
      setTyping(true);
      timer.current = window.setTimeout(answer, 650);
    }
  };

  return (
    <div className="mt-2 rounded-lg border border-ice/40 bg-space-950/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold">
          💬 {crew.name} ile konuşuyorsunuz
        </p>
        <button type="button" onClick={onClose} className="rounded px-1.5 text-[12.5px] text-muted hover:text-snow" aria-label="Sohbeti kapat">
          ✕
        </button>
      </div>
      <ol ref={listRef} aria-live="polite" className="scroll-thin mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {lines.length === 0 && (
          <li className="text-[12.5px] text-muted">Kısa bir mesaj yazın ya da aşağıdaki sorulardan birini seçin. Cevap o anki duruma göre değişir.</li>
        )}
        {lines.map((l) =>
          l.from === 'me' ? (
            <li key={l.id} className="ml-8 rounded-lg bg-ice/15 px-2.5 py-1.5 text-[13px]">
              <span className="sr-only">Siz: </span>
              {l.text}
            </li>
          ) : (
            <li key={l.id} className="mr-6 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-[13px]">
              <div className="mb-0.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold">{crew.name.split(' ')[0]}</span>
                {l.reply && <MoodTag mood={l.reply.mood} />}
              </div>
              <p>{l.text}</p>
              {l.reply?.suggestion && (
                <button
                  type="button"
                  disabled={l.added}
                  onClick={() => {
                    dispatch({ type: 'QUEUE_ADD', cmd: l.reply!.suggestion!.cmd });
                    setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, added: true } : x)));
                  }}
                  className="mt-1.5 rounded-md bg-ice px-2 py-0.5 text-[12.5px] font-semibold text-space-950 hover:brightness-110 disabled:bg-transparent disabled:text-ok"
                >
                  {l.added ? `✓ Plana eklendi: ${l.reply.suggestion.label}` : `+ Plana ekle: ${l.reply.suggestion.label}`}
                </button>
              )}
            </li>
          ),
        )}
        {typing && (
          <li className="mr-6 text-[12.5px] text-muted" aria-live="off">
            {crew.name.split(' ')[0]} yazıyor…
          </li>
        )}
      </ol>
      <div className="mt-2 flex flex-wrap gap-1">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => send(q)}
            className="rounded-full border border-line px-2 py-0.5 text-[12px] text-muted hover:border-ice/60 hover:text-snow"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {crew.name} için mesaj
        </label>
        <input
          id={inputId}
          value={text}
          maxLength={140}
          onChange={(e) => setText(e.target.value)}
          placeholder="Mesajınızı yazın…"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-md border border-line bg-space-950 px-2 py-1 text-[13px] placeholder:text-muted/70"
        />
        <button type="submit" disabled={!text.trim() || typing} className="rounded-md bg-ice px-3 py-1 text-[13px] font-semibold text-space-950 disabled:opacity-40">
          Gönder
        </button>
      </form>
    </div>
  );
}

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
  const chatOn = !!scenarioById(state.scenarioId).crewChat;
  const [chatWith, setChatWith] = useState<string | null>(null);
  const mood = useMemo(() => crewContext(data, s).mood, [s]);
  const moodOf = (id: string): Mood => (id === 'crew_01' && mood === 'scared' ? 'worried' : mood);

  return (
    <Panel title={chatOn ? 'Mürettebat · durumlar ve sohbet' : 'Mürettebat · aile mesajları'} icon="👩‍🚀" id="crew" right={<span className="text-[12px] text-ok">4/4 güvende</span>}>
      <ul className="space-y-1.5">
        {data.crew.map((c) => (
          <li key={c.id} className="rounded-lg border border-line p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">{c.name}</span>
              <span className="text-[12px] text-muted">{roleLabel(c.role)} · <span className="text-ok">✓ güvende</span></span>
            </div>
            {chatOn && (
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <MoodTag mood={moodOf(c.id)} />
              <button
                type="button"
                aria-expanded={chatWith === c.id}
                onClick={() => setChatWith((w) => (w === c.id ? null : c.id))}
                className={`rounded-md border px-2 py-0.5 text-[12.5px] font-semibold ${chatWith === c.id ? 'border-ice bg-ice/15 text-ice' : 'border-line hover:border-ice/60'}`}
              >
                💬 {chatWith === c.id ? 'Sohbet açık' : 'Mesaj yaz'}
              </button>
            </div>
            )}
            {unlocked.has(c.id) ? (
              <p className="fade-in mt-0.5 text-[12px] italic text-gold">“{c.family_message}”</p>
            ) : (
              <p className="mt-0.5 text-[12.5px] text-muted">✉ {unlockHint(c.id)}</p>
            )}
            {commsUp && <p className="fade-in mt-0.5 text-[12px] text-ice">📡 Aileden: “{FAMILY_REPLIES[c.id]}”</p>}
            {chatOn && chatWith === c.id && <CrewChat key={`${c.id}-${state.scenarioId}`} crewId={c.id} onClose={() => setChatWith(null)} />}
          </li>
        ))}
      </ul>
      {!commsUp && (
        <p className="mt-2 text-[12px] text-muted">📡 İletişim %45 sinyalde. Onarılırsa ailelerden canlı yanıtlar gelir (opsiyonel, 20 dk).</p>
      )}
    </Panel>
  );
}
