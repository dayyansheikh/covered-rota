"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RefObject } from "react";
import { CovTick, type Bubble } from "./stage-types";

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
  msgs,
  draft,
  setDraft,
  onSend,
  hint,
  inputRef,
  typing,
  readOnly,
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

  return (
    <div className="flex h-[520px] w-[400px] overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" }}>
      <div className="flex w-[116px] shrink-0 flex-col bg-[#f2f2f4] p-2.5">
        <div className="mb-3 flex gap-1.5 pt-0.5">
          <i className="h-3 w-3 rounded-full bg-[#ff5f57]" /><i className="h-3 w-3 rounded-full bg-[#febc2e]" /><i className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex items-center gap-1.5 rounded-lg bg-[#dcdce0] px-1.5 py-1.5">
          <CovTick size={26} />
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium leading-tight text-black">Covered</p>
            <p className="truncate text-[10px] leading-tight text-[#6b6b70]">iMessage</p>
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-col items-center border-b border-[#e5e5e7] py-2">
          <CovTick size={24} />
          <p className="mt-0.5 text-[11px] text-black">Covered</p>
        </div>
        <div ref={scroller} className="no-scrollbar flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
          {msgs.map((m) => (
            <div key={m.id} className={`bubble-in flex flex-col ${m.mine ? "items-end" : "items-start"}`}>
              <p className={`max-w-[85%] whitespace-pre-wrap rounded-[18px] px-3 py-1.5 text-[13.5px] leading-snug ${m.mine ? "bg-[#0a84ff] text-white" : "bg-[#e9e9eb] text-black"}`}>{m.body}</p>
              {m.id === lastMine && <p className="mr-1 mt-0.5 text-[10px] text-[#8e8e93]">Delivered</p>}
            </div>
          ))}
          {typing && (
            <div className="flex items-start">
              <span className="flex gap-1 rounded-[18px] bg-[#e9e9eb] px-3 py-2.5">
                {[0, 1, 2].map((i) => <i key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-[#8e8e93]" style={{ animationDelay: `${i * 0.2}s` }} />)}
              </span>
            </div>
          )}
        </div>
        {hint && <p className="px-3 pb-1 text-[11px] text-[#d70015]">{hint}</p>}
        <form
          className="flex items-center gap-2 px-3 pb-3 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim() && !readOnly) onSend(draft);
          }}
        >
          <div className="flex flex-1 items-center rounded-full border border-[#d1d1d6] px-3 py-1">
            <input
              ref={inputRef}
              value={draft}
              readOnly={readOnly}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="iMessage"
              className="min-w-0 flex-1 bg-transparent py-1 text-[13.5px] text-black outline-none placeholder:text-[#8e8e93]"
            />
            {canVoice && (
              <button type="button" onClick={dictate} aria-label="Dictate" className={listening ? "text-[#0a84ff]" : "text-[#8e8e93]"}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V22h2v-3.1A7 7 0 0019 12z" /></svg>
              </button>
            )}
          </div>
          <button type="submit" aria-label="Send" className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0a84ff] text-white">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        </form>
      </div>
    </div>
  );
}
