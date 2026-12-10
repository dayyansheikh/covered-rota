"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { CovTick, type Bubble } from "./stage-types";
import { fmtTime } from "@/lib/format";

const WA_GREEN = "#008069";

function Ticks() {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" aria-hidden="true" className="inline-block">
      <path d="M1 6l3 3 6-8M6 9l1 1 7-9" fill="none" stroke="#53bdeb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Avatar({ name, covered }: { name: string; covered?: boolean }) {
  if (covered) return <CovTick size={32} />;
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] text-[11px] font-medium text-[#54656f]">
      {name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
    </span>
  );
}

function Msg({ b, onReply, readOnly }: { b: Bubble; onReply: (b: Bubble) => void; readOnly: boolean }) {
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const start = useRef<number | null>(null);
  const sentinel = !b.mine && b.sender === "Covered";
  return (
    <div className={`bubble-in flex ${b.mine ? "justify-end" : "justify-start"} px-3`}>
      <div className="relative max-w-[82%]">
        {dx > 12 && (
          <span className="absolute -left-8 top-1/2 -translate-y-1/2 text-[#54656f]" style={{ opacity: Math.min(1, dx / 48) }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14L4 9l5-5" /><path d="M20 20v-6a5 5 0 00-5-5H4" /></svg>
          </span>
        )}
        <div
          onPointerDown={(e) => {
            if (readOnly || !b.shiftId) return;
            start.current = e.clientX;
            setDrag(true);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (start.current !== null) setDx(Math.max(0, Math.min(90, e.clientX - start.current)));
          }}
          onPointerUp={() => {
            if (start.current !== null && dx > 48) onReply(b);
            start.current = null;
            setDrag(false);
            setDx(0);
          }}
          onPointerCancel={() => {
            start.current = null;
            setDrag(false);
            setDx(0);
          }}
          onDoubleClick={() => !readOnly && b.shiftId && onReply(b)}
          style={{ transform: `translateX(${dx}px)`, transition: drag ? "none" : "transform .2s ease", touchAction: "pan-y", opacity: b.dim ? 0.6 : 1 }}
          className={`select-none rounded-lg px-2 py-1.5 text-[14px] leading-snug text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,.13)] ${b.mine ? "bg-[#d9fdd3]" : "bg-white"}`}
        >
          {!b.mine && <p className="mb-0.5 text-[12.5px] font-medium" style={{ color: sentinel ? WA_GREEN : "#8696a0" }}>{b.sender}</p>}
          <span className="whitespace-pre-wrap">{b.body}</span>
          <span className="float-right ml-3 mt-1 flex items-center gap-1 text-[10.5px] text-[#667781]">
            {fmtTime(b.at)}
            {b.mine && <Ticks />}
          </span>
        </div>
        {b.note && <p className="mt-0.5 px-1 text-[11px] italic text-[#667781]">{b.note}</p>}
      </div>
    </div>
  );
}

export function WhatsApp({
  title,
  subtitle,
  msgs,
  draft,
  setDraft,
  onSend,
  hint,
  inputRef,
  quote,
  setQuote,
  readOnly,
  busy,
}: {
  title: string;
  subtitle: string;
  msgs: Bubble[];
  draft: string;
  setDraft: (v: string) => void;
  onSend: (text: string) => void;
  hint: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  quote: Bubble | null;
  setQuote: (b: Bubble | null) => void;
  readOnly: boolean;
  busy: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [msgs.length]);

  return (
    <div className="flex h-[600px] w-[320px] flex-col overflow-hidden rounded-[40px] border-[9px] border-[#111] bg-[#efeae2] shadow-2xl" style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif" }}>
      <div className="flex items-center gap-2.5 px-3 pb-2.5 pt-5 text-white" style={{ background: WA_GREEN }}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] text-[#54656f]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.2" /><circle cx="17" cy="9" r="2.5" /><path d="M2.5 19c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5zM15.5 14c3 0 6 1.7 6 4.5h-4.5c0-1.8-.6-3.3-1.5-4.5z" /></svg>
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-medium leading-tight">{title}</p>
          <p className="truncate text-[11.5px] leading-tight text-white/80">{subtitle}</p>
        </div>
      </div>
      <div ref={scroller} className="no-scrollbar flex flex-1 flex-col gap-1 overflow-y-auto py-2.5">
        {msgs.map((b) => (
          <div key={b.id} className="flex items-end gap-1.5">
            {!b.mine && <div className="pl-2"><Avatar name={b.sender} covered={b.sender === "Covered"} /></div>}
            <div className="min-w-0 flex-1">
              <Msg b={b} onReply={setQuote} readOnly={readOnly} />
            </div>
          </div>
        ))}
      </div>
      {hint && <p className="bg-[#efeae2] px-3 pb-1 text-[11.5px] text-[#b42318]">{hint}</p>}
      {quote && (
        <div className="mx-2 flex items-center gap-2 rounded-t-lg border-l-4 bg-white/90 px-2 py-1.5 text-[12px]" style={{ borderColor: WA_GREEN }}>
          <div className="min-w-0 flex-1">
            <p className="font-medium" style={{ color: WA_GREEN }}>{quote.mine ? "You" : quote.sender}</p>
            <p className="truncate text-[#667781]">{quote.body}</p>
          </div>
          <button type="button" onClick={() => setQuote(null)} aria-label="Clear reply" className="text-[#667781]">✕</button>
        </div>
      )}
      <form
        className="flex items-center gap-2 px-2 pb-3 pt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim() && !readOnly && !busy) onSend(draft);
        }}
      >
        <input
          ref={inputRef}
          id="composer-input"
          value={draft}
          readOnly={readOnly}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message"
          className="min-w-0 flex-1 rounded-full bg-white px-4 py-2 text-[14px] text-[#111b21] outline-none placeholder:text-[#8696a0]"
        />
        <button type="submit" aria-label="Send" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" style={{ background: WA_GREEN }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5v-6.7L13 12 3 10.2V3.5L22 12z" /></svg>
        </button>
      </form>
    </div>
  );
}
