"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { CovTick, type Bubble } from "./stage-types";
import { Glyph, ICON } from "./Phone";
import { fmtTime } from "@/lib/format";

const BLUE = "#007aff";
const COV = "#06cf9c";
const HUES = ["#d1613f", "#3f7cd1", "#a15bd1", "#b8862b", "#1b9aaa", "#c2457a"];
function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}
const PATTERN = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><g fill="none" stroke="#000" stroke-opacity="0.06" stroke-width="1.2"><circle cx="10" cy="10" r="4"/><path d="M30 8l6 6M36 8l-6 6"/><path d="M8 34q4-6 8 0"/><rect x="30" y="30" width="8" height="6" rx="2"/></g></svg>')}")`;

function Ticks() {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" aria-hidden="true" className="inline-block">
      <path d="M1 6l3 3 6-8M6 9l1 1 7-9" fill="none" stroke="#53bdeb" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Avatar({ name, covered }: { name: string; covered?: boolean }) {
  if (covered) return <CovTick size={28} />;
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] text-[10px] font-medium text-[#54656f]">
      {name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
    </span>
  );
}

function Msg({ b, first, last, onReply, readOnly }: { b: Bubble; first: boolean; last: boolean; onReply: (b: Bubble) => void; readOnly: boolean }) {
  const [dx, setDx] = useState(0);
  const [drag, setDrag] = useState(false);
  const start = useRef<number | null>(null);
  const sentinel = !b.mine && b.sender === "Covered";
  return (
    <div className={`bubble-in flex items-end gap-1 px-2 ${b.mine ? "justify-end" : "justify-start"} ${first ? "mt-3" : "mt-2"}`} data-bid={b.id}>
      {!b.mine && <div className="w-7 shrink-0">{last && <Avatar name={b.sender} covered={sentinel} />}</div>}
      <div className="relative max-w-[78%]">
        {dx > 12 && (
          <span className="absolute -left-7 top-1/2 -translate-y-1/2 text-[#54656f]" style={{ opacity: Math.min(1, dx / 48) }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14L4 9l5-5" /><path d="M20 20v-6a5 5 0 00-5-5H4" /></svg>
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
          className={`wa-bubble relative select-none rounded-[9px] px-2 py-1 text-[13px] leading-snug text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,.13)] ${b.mine ? "bg-[#d9fdd3]" : "bg-white"} ${last ? (b.mine ? "rounded-br-none" : "rounded-bl-none") : ""}`}
        >
          {last && (
            <svg aria-hidden="true" width="8" height="12" viewBox="0 0 8 12" className={`absolute bottom-0 ${b.mine ? "-right-[7px] -scale-x-100" : "-left-[7px]"}`}>
              <path d="M8 0v12H0c4-1 8-5 8-12z" fill={b.mine ? "#d9fdd3" : "#fff"} />
            </svg>
          )}
          {!b.mine && first && <p className="mb-0.5 text-[12px] font-semibold" style={{ color: sentinel ? COV : hue(b.sender) }}>{b.sender}</p>}
          <span className="whitespace-pre-wrap">{b.body}</span>
          <span className="float-right ml-3 mt-1.5 flex items-center gap-1 text-[10px] text-[#667781]">
            {fmtTime(b.at)}
            {b.mine && <Ticks />}
          </span>
        </div>
        {b.note && <p className="mt-0.5 px-1 text-[10.5px] italic text-[#667781]">{b.note}</p>}
      </div>
    </div>
  );
}

export function WhatsApp({
  title, subtitle, msgs, draft, setDraft, onSend, hint, hintOk, inputRef, quote, setQuote, readOnly, busy, focusId, focusReq, contact, actions, link, typing,
}: {
  contact?: boolean;
  actions?: { id: string; options: string[]; onPick: (i: number) => void } | null;
  link?: { id: string; label: string; onClick: () => void } | null;
  typing?: boolean;
  title: string;
  subtitle: string;
  msgs: Bubble[];
  draft: string;
  setDraft: (v: string) => void;
  onSend: (text: string) => void;
  hint: string | null;
  hintOk?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  quote: Bubble | null;
  setQuote: (b: Bubble | null) => void;
  readOnly: boolean;
  busy: boolean;
  focusId?: string;
  focusReq: number;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const handled = useRef(0);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [msgs.length]);
  useEffect(() => {
    if (!focusReq || handled.current === focusReq || !focusId || readOnly) return;
    handled.current = focusReq;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-bid="${focusId}"]`);
    if (el && scroller.current) {
      scroller.current.scrollTo({ top: Math.max(0, el.offsetTop - 60), behavior: "smooth" });
      const bub = el.querySelector<HTMLElement>(".wa-bubble");
      bub?.classList.add("pulse-glow");
      setTimeout(() => bub?.classList.remove("pulse-glow"), 1800);
    }
    inputRef.current?.focus({ preventScroll: true });
  }, [focusReq, focusId, readOnly, inputRef]);

  const has = draft.trim().length > 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" }}>
      <div className="flex shrink-0 items-center gap-1.5 border-b border-black/10 bg-[#f6f6f6] px-2 pb-2 pt-1" style={{ color: BLUE }}>
        <span className="flex items-center"><Glyph d={ICON.chevron} size={20} stroke sw={2.6} />{!contact && <span className="text-[14px]">3</span>}</span>
        {contact ? <CovTick size={32} /> : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] text-[#54656f]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.2" /><circle cx="17" cy="9" r="2.5" /><path d="M2.5 19c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5zM15.5 14c3 0 6 1.7 6 4.5h-4.5c0-1.8-.6-3.3-1.5-4.5z" /></svg>
        </span>)}
        <div className="min-w-0 flex-1 text-black">
          <p className="truncate text-[13.5px] font-bold leading-tight">{title}</p>
          <p className="truncate text-[10.5px] leading-tight text-[#667781]">{subtitle}</p>
        </div>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7a2 2 0 012-2h9a2 2 0 012 2v3l5-3v10l-5-3v3a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></svg>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.4.55 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.2.2 2.3.55 3.4a1 1 0 01-.25 1z" /></svg>
      </div>
      <div ref={scroller} className="no-scrollbar relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#efeae2] pb-2 pt-2" style={{ backgroundImage: PATTERN }}>
        <p className="mx-auto mb-1.5 rounded-md bg-white/90 px-2 py-0.5 text-[10.5px] text-[#54656f] shadow-sm">Today</p>
        {msgs.map((b, i) => {
          const p = msgs[i - 1];
          const n = msgs[i + 1];
          const same = (o?: Bubble) => !!o && o.mine === b.mine && o.sender === b.sender;
          return (
            <div key={b.id}>
              <Msg b={b} first={!same(p)} last={!same(n)} onReply={setQuote} readOnly={readOnly} />
              {actions?.id === b.id && (
                <div className="bubble-in ml-9 mt-0.5 flex w-[66%] flex-col gap-px">
                  {actions.options.map((label, i) => (
                    <button key={label} type="button" disabled={busy} onClick={() => actions.onPick(i)} className="w-full cursor-pointer bg-white py-2 text-center text-[13.5px] font-medium shadow-[0_1px_0.5px_rgba(11,20,26,.13)] first:rounded-t-[9px] last:rounded-b-[9px] disabled:opacity-60" style={{ color: "#027eb5" }}>{label}</button>
                  ))}
                </div>
              )}
              {link?.id === b.id && (
                <div className="bubble-in ml-9 mt-0.5 flex w-[66%] flex-col gap-px">
                  <button type="button" onClick={link.onClick} className="w-full cursor-pointer rounded-[9px] bg-white py-2 text-center text-[13.5px] font-medium shadow-[0_1px_0.5px_rgba(11,20,26,.13)]" style={{ color: "#027eb5" }}>{link.label}</button>
                </div>
              )}
            </div>
          );
        })}
        {typing && <p className="bubble-in mx-3 mt-2 w-fit rounded-[9px] bg-white px-3 py-1 text-[13px] text-[#667781] shadow-sm">...</p>}
      </div>
      {hint && <p className={`bg-[#f6f6f6] px-3 pt-1 text-[10.5px] ${hintOk ? "text-[#667781]" : "text-[#b42318]"}`}>{hint}</p>}
      {quote && (
        <div className="flex items-center gap-2 border-l-4 bg-[#f6f6f6] px-2 py-1 text-[11px]" style={{ borderColor: COV }}>
          <div className="min-w-0 flex-1">
            <p className="font-medium" style={{ color: COV }}>{quote.mine ? "You" : quote.sender}</p>
            <p className="truncate text-[#667781]">{quote.body}</p>
          </div>
          <button type="button" onClick={() => setQuote(null)} aria-label="Clear reply" className="text-[#667781]">✕</button>
        </div>
      )}
      <form
        className="flex shrink-0 items-center gap-2 bg-[#f6f6f6] px-2 pb-1.5 pt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (has && !readOnly && !busy) onSend(draft);
        }}
      >
        <span style={{ color: BLUE }}><Glyph d={ICON.plus} size={22} stroke sw={2} /></span>
        <div className="flex min-w-0 flex-1 items-center rounded-full border border-black/10 bg-white px-3">
          <input
            ref={inputRef}
            id="composer-input"
            value={draft}
            readOnly={readOnly}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[13.5px] text-[#111b21] outline-none placeholder:text-[#8696a0]"
          />
        </div>
        {has ? (
          <button type="submit" aria-label="Send" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-white">
            <Glyph d={ICON.up} size={16} stroke sw={3} />
          </button>
        ) : (
          <span className="flex items-center gap-2.5 text-[#54656f]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            <Glyph d={ICON.mic} size={19} />
          </span>
        )}
      </form>
    </div>
  );
}
