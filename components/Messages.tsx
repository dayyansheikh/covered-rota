"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RefObject } from "react";
import { CovTick, type Bubble } from "./stage-types";
import { Glyph, ICON } from "./Phone";

interface Rec {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
}
type RecCtor = new () => Rec;

function getRec(): RecCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function Messages({
  msgs, draft, setDraft, onSend, hint, inputRef, typing, readOnly,
}: {
  msgs: Bubble[];
  draft: string;
  setDraft: (v: string) => void;
  onSend: (text: string) => void;
  hint: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  typing: boolean;
  readOnly: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const canVoice = useSyncExternalStore(() => () => {}, () => getRec() !== null, () => false);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [msgs.length, typing]);
  const lastMine = [...msgs].reverse().find((m) => m.mine)?.id;

  function dictate() {
    const R = getRec();
    if (!R || readOnly) return;
    const r = new R();
    r.lang = "en-GB";
    r.interimResults = false;
    r.onresult = (e) => setDraft(Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  }
  const has = draft.trim().length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" }}>
      <div className="relative flex shrink-0 flex-col items-center border-b border-black/10 bg-[#f6f6f6] pb-1.5 pt-0.5">
        <span className="absolute left-2 top-2 text-[#0a84ff]"><Glyph d={ICON.chevron} size={22} stroke sw={2.6} /></span>
        <CovTick size={32} />
        <p className="mt-0.5 text-[10.5px] text-black">Covered <span className="text-[#8e8e93]">›</span></p>
      </div>
      <div ref={scroller} className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-2">
        {msgs.map((m, i) => {
          const n = msgs[i + 1];
          const last = !n || n.mine !== m.mine;
          const first = i > 0 && msgs[i - 1].mine !== m.mine;
          return (
            <div key={m.id} className={`bubble-in flex flex-col ${m.mine ? "items-end" : "items-start"} ${first ? "mt-2" : "mt-0.5"}`}>
              <p className={`relative max-w-[80%] whitespace-pre-wrap rounded-[17px] px-3 py-1.5 text-[13px] leading-snug ${m.mine ? "bg-[#0a84ff] text-white" : "bg-[#e9e9eb] text-black"}`}>
                {last && (
                  <svg aria-hidden="true" width="10" height="12" viewBox="0 0 10 12" className={`absolute bottom-0 ${m.mine ? "-right-[4px] -scale-x-100" : "-left-[4px]"}`}>
                    <path d="M10 0v12C6 12 3 10 0 12c2-2 4-4 4-7 0-2 2-5 6-5z" fill={m.mine ? "#0a84ff" : "#e9e9eb"} />
                  </svg>
                )}
                {m.body}
              </p>
              {m.id === lastMine && <p className="mr-1 mt-0.5 text-[9.5px] text-[#8e8e93]">Delivered</p>}
            </div>
          );
        })}
        {typing && (
          <div className="mt-1 flex items-start">
            <span className="flex gap-1 rounded-[17px] bg-[#e9e9eb] px-3 py-2.5">
              {[0, 1, 2].map((i) => <i key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-[#8e8e93]" style={{ animationDelay: `${i * 0.2}s` }} />)}
            </span>
          </div>
        )}
      </div>
      {hint && <p className="px-3 pb-1 text-[10.5px] text-[#d70015]">{hint}</p>}
      <form
        className="flex shrink-0 items-center gap-2 px-2.5 pb-1.5 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (has && !readOnly) onSend(draft);
        }}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e9e9eb] text-[#8e8e93]"><Glyph d={ICON.plus} size={16} stroke sw={2.4} /></span>
        <div className="flex min-w-0 flex-1 items-center rounded-full border border-[#d1d1d6] py-0.5 pl-3 pr-1">
          <input
            ref={inputRef}
            value={draft}
            readOnly={readOnly}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Text Message"
            className="min-w-0 flex-1 bg-transparent py-1 text-[13px] text-black outline-none placeholder:text-[#8e8e93]"
          />
          {has ? (
            <button type="submit" aria-label="Send" className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0a84ff] text-white"><Glyph d={ICON.up} size={13} stroke sw={3} /></button>
          ) : canVoice ? (
            <button type="button" onClick={dictate} aria-label="Dictate" className={listening ? "pr-1 text-[#0a84ff]" : "pr-1 text-[#8e8e93]"}><Glyph d={ICON.mic} size={15} /></button>
          ) : <span className="pr-1 text-[#8e8e93]"><Glyph d={ICON.mic} size={15} /></span>}
        </div>
      </form>
    </div>
  );
}
