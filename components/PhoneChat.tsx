"use client";

import { useEffect, useRef, useState } from "react";
import type { Channel, Message, Shift, Staff, Team } from "@/lib/types";
import { parseAvailability } from "@/lib/parseAvailability";
import { supabase } from "@/lib/supabase";
import { firstName, fmtRange, fmtLongDay, fmtTime } from "@/lib/format";
import { BotIcon, LockIcon, MicIcon, SendIcon } from "./icons";

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "whatsapp", label: "WhatsApp" },
  { id: "imessage", label: "iMessage" },
  { id: "email", label: "Email" },
  { id: "sms", label: "Text" },
];

const QUICK = ["I can do Sunday evening", "Friday daytime and Sat from 6", "Any day except Monday"];

interface Theme {
  wall: string;
  headBg: string;
  headFg: string;
  mine: string;
  theirs: string;
  radius: string;
  sub: string;
}

const THEMES: Record<Channel, Theme> = {
  whatsapp: {
    wall: "#e9e0d2",
    headBg: "#0f5c4a",
    headFg: "#fff",
    mine: "bg-[#d9fdd3] text-zinc-900",
    theirs: "bg-white text-zinc-900",
    radius: "rounded-2xl",
    sub: "WhatsApp group",
  },
  imessage: {
    wall: "#ffffff",
    headBg: "#f6f6f8",
    headFg: "#111",
    mine: "bg-[#0a84ff] text-white",
    theirs: "bg-[#e9e9eb] text-zinc-900",
    radius: "rounded-[20px]",
    sub: "iMessage",
  },
  email: {
    wall: "#f4f4f5",
    headBg: "#ffffff",
    headFg: "#111",
    mine: "bg-white text-zinc-900 border border-zinc-300",
    theirs: "bg-white text-zinc-900 border border-zinc-200",
    radius: "rounded-md",
    sub: "Mail thread",
  },
  sms: {
    wall: "#ffffff",
    headBg: "#f2f2f2",
    headFg: "#111",
    mine: "bg-[#34c759] text-white",
    theirs: "bg-[#e5e5ea] text-zinc-900",
    radius: "rounded-[18px]",
    sub: "Text message",
  },
};

function isClaimPhrase(text: string): boolean {
  const t = text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /^(yes )?(ill |i will )?take (it|that|that one)( please)?$/.test(t) || /^(yes )?mine$/.test(t) || t === "yes mine";
}

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface Recogniser {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecogniserCtor = new () => Recogniser;

interface Props {
  team: Team;
  staff: Staff[];
  shifts: Shift[];
  messages: Message[];
  selectedId: string;
  onSelect: (id: string) => void;
  channel: Channel;
  onChannel: (c: Channel) => void;
  onAfterRpc: () => Promise<void>;
}

export function PhoneChat({ team, staff, shifts, messages, selectedId, onSelect, channel, onChannel, onAfterRpc }: Props) {
  const me = staff.find((s) => s.id === selectedId);
  const byId = new Map(staff.map((s) => [s.id, s]));
  const shiftById = new Map(shifts.map((s) => [s.id, s]));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceHint, setVoiceHint] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const recRef = useRef<Recogniser | null>(null);
  const transcript = useRef("");
  const theme = THEMES[channel];

  const thread = messages
    .filter((m) => {
      if (m.direction === "in") return true;
      return m.staff_id === null || m.staff_id === selectedId;
    })
    .slice(-60);

  const openShifts = shifts.filter((s) => s.status === "open");
  const parsed = parseAvailability(input);
  const lastId = thread[thread.length - 1]?.id;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [lastId, busy, pending]);

  async function send(raw: string, voice = false) {
    const text = raw.trim();
    if (!text || busy || !me) return;
    setBusy(true);
    setErr(null);
    setPending(voice ? `Voice note: "${text}"` : text);
    setInput("");
    try {
      if (isClaimPhrase(text) && openShifts.length) {
        const first = [...openShifts].sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
        const { error } = await supabase.rpc("claim_shift", { p_shift: first.id, p_staff: me.id, p_channel: channel });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("submit_availability", {
          p_staff: me.id,
          p_slots: parseAvailability(text).slots,
          p_body: voice ? `Voice note: "${text}"` : text,
          p_channel: channel,
        });
        if (error) throw error;
      }
      await new Promise((r) => setTimeout(r, 350));
      await onAfterRpc();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send that. Try again.");
    } finally {
      setPending(null);
      setBusy(false);
    }
  }

  async function takeShift(shiftId: string) {
    if (!me || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const { error } = await supabase.rpc("claim_shift", { p_shift: shiftId, p_staff: me.id, p_channel: channel });
      if (error) throw error;
      await onAfterRpc();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't claim that shift.");
    } finally {
      setBusy(false);
    }
  }

  function toggleMic() {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: RecogniserCtor; webkitSpeechRecognition?: RecogniserCtor };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceHint(true);
      setTimeout(() => setVoiceHint(false), 3000);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-GB";
    rec.interimResults = true;
    rec.continuous = false;
    transcript.current = "";
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      transcript.current = t;
      setInput(t);
    };
    rec.onerror = () => setRecording(false);
    rec.onend = () => {
      setRecording(false);
      const t = transcript.current.trim();
      if (t) void send(t, true);
    };
    recRef.current = rec;
    setRecording(true);
    rec.start();
  }

  const nameOf = (id: string | null) => (id ? byId.get(id) : undefined);

  return (
    <div className="flex flex-col items-center">
      <div className="mb-3 flex w-full max-w-[340px] flex-col gap-2">
        <label className="text-xs font-medium text-zinc-500" htmlFor="as-select">You are replying as</label>
        <select
          id="as-select"
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium shadow-sm transition hover:border-zinc-300"
        >
          {staff.map((s) => (
            <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
          ))}
        </select>
        <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-100 p-1">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={channel === c.id}
              type="button"
              onClick={() => onChannel(c.id)}
              className={`rounded-lg px-1 py-1.5 text-xs font-semibold transition active:scale-95 ${channel === c.id ? "bg-white text-foreground shadow-sm" : "text-zinc-500 hover:text-foreground"}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full max-w-[340px] rounded-[44px] bg-zinc-900 p-2.5 shadow-[0_30px_60px_-20px_rgba(20,21,26,0.5)]">
        <div className="relative flex h-[600px] flex-col overflow-hidden rounded-[34px] bg-white">
          <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-zinc-900" />
          <div className="px-5 pb-2 pt-9" style={{ background: theme.headBg, color: theme.headFg }}>
            <div className="truncate text-sm font-semibold">{team.name.replace(" (sample team)", "")} staff</div>
            <div className="text-[11px] opacity-70">{theme.sub} · {staff.length} people</div>
          </div>
          <div
            ref={scroller}
            className="flex-1 space-y-2 overflow-y-auto px-3 py-3"
            style={{ background: theme.wall }}
            aria-live="polite"
          >
            {thread.map((m) => {
              const mineMsg = m.direction === "in" && m.staff_id === selectedId;
              const sender = nameOf(m.staff_id);
              const isBot = m.direction === "out";
              const priv = isBot && m.staff_id === selectedId;
              const shift = m.shift_id ? shiftById.get(m.shift_id) : undefined;
              const align = mineMsg ? "items-end" : "items-start";
              return (
                <div key={m.id} className={`bubble-in flex flex-col ${align}`}>
                  {!mineMsg && (
                    <div className="mb-0.5 flex items-center gap-1 px-1 text-[10px] font-semibold" style={{ color: isBot ? "#0f5c4a" : sender?.colour }}>
                      {isBot ? (
                        <>
                          <span className="inline-flex items-center gap-0.5 rounded bg-brand-soft px-1 py-px text-brand"><BotIcon /> Covered</span>
                          {priv && <span className="inline-flex items-center gap-0.5 text-zinc-500"><LockIcon /> only you see this</span>}
                        </>
                      ) : (
                        sender?.name ?? "Someone"
                      )}
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] px-3 py-2 text-[13px] leading-snug ${theme.radius} ${mineMsg ? theme.mine : theme.theirs} ${priv ? "outline-dashed outline-1 outline-offset-2 outline-zinc-400" : ""}`}
                  >
                    {m.kind === "open_shift" && shift ? (
                      <div>
                        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">Shift going</div>
                        <div className="font-semibold">{shift.area}, {fmtLongDay(shift.starts_at)}</div>
                        <div className="mb-2 tabular-nums text-zinc-600">{fmtRange(shift.starts_at, shift.ends_at)}</div>
                        {shift.status === "open" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void takeShift(shift.id)}
                            className="w-full rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-dark active:scale-[0.97] disabled:opacity-50"
                          >
                            I&apos;ll take it
                          </button>
                        ) : (
                          <div className="rounded-lg bg-zinc-100 px-3 py-1.5 text-center text-xs font-semibold text-zinc-600">
                            Taken by {nameOf(shift.staff_id) ? firstName(nameOf(shift.staff_id)!.name) : "someone"}
                          </div>
                        )}
                      </div>
                    ) : (
                      m.body
                    )}
                    <div className="mt-0.5 text-right text-[9px] tabular-nums opacity-50">{fmtTime(m.created_at)}</div>
                  </div>
                </div>
              );
            })}
            {pending && (
              <div className="bubble-in flex flex-col items-end">
                <div className={`max-w-[85%] px-3 py-2 text-[13px] ${theme.radius} ${theme.mine}`}>{pending}</div>
              </div>
            )}
            {busy && (
              <div className="flex items-start">
                <div className={`flex gap-1 px-3 py-2.5 ${theme.radius} ${theme.theirs}`} aria-label="Covered is typing">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="typing-dot h-1.5 w-1.5 rounded-full bg-zinc-400" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-zinc-200 bg-white px-3 pb-3 pt-2">
            {err && <p className="mb-1 text-[11px] text-red-600">{err}</p>}
            <div className="mb-2 flex min-h-[22px] flex-wrap items-center gap-1 text-[11px]">
              <span className="text-zinc-500">Covered understands:</span>
              {parsed.summary.length ? (
                parsed.summary.map((s, i) => (
                  <span key={i} className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">{s}</span>
                ))
              ) : (
                <span className="text-zinc-400">{input.trim() ? "No days found yet" : "Type to see"}</span>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
              className="relative flex items-center gap-1.5"
            >
              <input
                id="composer-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={busy}
                placeholder={recording ? "Listening..." : "Reply in your own words"}
                className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-[13px] outline-none transition focus:border-brand focus:bg-white disabled:opacity-60"
              />
              <button
                type="button"
                onClick={toggleMic}
                disabled={busy}
                title="Voice notes need Chrome or Safari"
                aria-label={recording ? "Stop recording" : "Record a voice note"}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition active:scale-90 disabled:opacity-50 ${recording ? "rec border-red-500 bg-red-500 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"}`}
              >
                <MicIcon />
              </button>
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition hover:bg-brand-dark active:scale-90 disabled:opacity-40"
              >
                <SendIcon />
              </button>
              {voiceHint && (
                <div className="bubble-in absolute -top-9 right-0 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] text-white shadow-lg">
                  Voice notes need Chrome or Safari
                </div>
              )}
            </form>
            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => void send(q)}
                  className="shrink-0 rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-brand hover:text-brand active:scale-95 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
