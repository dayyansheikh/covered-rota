"use client";

import { useState, useSyncExternalStore } from "react";
import type { Message, Shift, Staff } from "@/lib/types";
import { firstName, fmtLongDay, fmtRange, hoursBetween, relTime } from "@/lib/format";
import { CHANNEL_LABEL, CalendarIcon, ChannelIcon, CopyIcon, DownloadIcon } from "./icons";

const noopSub = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noopSub, () => window.location.origin, () => "");
}

const btn =
  "inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-50";

export function CalendarPanel({ person, shifts }: { person: Staff; shifts: Shift[] }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const mine = shifts.filter((s) => s.staff_id === person.id);
  const hours = mine.reduce((n, s) => n + hoursBetween(s.starts_at, s.ends_at), 0);
  const https = `${origin}/api/cal/${person.calendar_token}.ics`;
  const webcal = https.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const ready = origin !== "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(https);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy your calendar link", https);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(20,21,26,0.04),0_8px_24px_-12px_rgba(20,21,26,0.12)]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{firstName(person.name)}&apos;s calendar</h2>
          <p className="text-sm text-zinc-500">
            {mine.length} shift{mine.length === 1 ? "" : "s"}, <span className="font-medium text-foreground">{hours % 1 ? hours.toFixed(1) : hours} hours</span> this week
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarIcon /></span>
      </div>

      <ul className="mb-4 divide-y divide-line rounded-xl border border-line">
        {mine.length === 0 && <li className="px-3 py-4 text-sm text-zinc-500">No shifts yet. Send an availability reply or take an open shift.</li>}
        {mine.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
            <span className="h-8 w-1 rounded-full" style={{ background: person.colour }} />
            <span className="w-24 font-medium">{fmtLongDay(s.starts_at)}</span>
            <span className="tabular-nums text-zinc-600">{fmtRange(s.starts_at, s.ends_at)}</span>
            <span className="ml-auto rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">{s.area}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        <a href={ready ? webcal : undefined} aria-disabled={!ready} className={`${btn} border-brand bg-brand text-white hover:bg-brand-dark`}>
          <CalendarIcon /> Subscribe in Apple / Outlook
        </a>
        <a href={ready ? google : undefined} target="_blank" rel="noreferrer" className={`${btn} border-line bg-white hover:bg-zinc-50`}>
          Add to Google Calendar
        </a>
        <button type="button" onClick={() => void copy()} disabled={!ready} className={`${btn} border-line bg-white hover:bg-zinc-50`}>
          <CopyIcon /> {copied ? "Copied" : "Copy link"}
        </button>
        <a href={ready ? https : undefined} download={`${firstName(person.name).toLowerCase()}-shifts.ics`} className={`${btn} border-line bg-white hover:bg-zinc-50`}>
          <DownloadIcon /> Download .ics
        </a>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-zinc-500">
        This is a live feed. When the rota changes, the calendar changes. Try taking a shift, then refresh your calendar.
      </p>
    </section>
  );
}

const ACTIVITY_KINDS = ["change_notice", "system", "ack", "open_shift"];

export function Activity({ messages, staff }: { messages: Message[]; staff: Staff[] }) {
  const byId = new Map(staff.map((s) => [s.id, s]));
  const items = messages
    .filter((m) => m.direction === "out" && ACTIVITY_KINDS.includes(m.kind))
    .slice(-8)
    .reverse();
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(20,21,26,0.04),0_8px_24px_-12px_rgba(20,21,26,0.12)]">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">What Covered sent</h2>
      <ul className="space-y-3">
        {items.length === 0 && <li className="text-sm text-zinc-500">Nothing sent yet.</li>}
        {items.map((m) => {
          const to = m.staff_id ? byId.get(m.staff_id) : undefined;
          return (
            <li key={m.id} className="bubble-in flex gap-3 text-sm">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-600">
                <ChannelIcon channel={m.channel} />
              </span>
              <div className="min-w-0">
                <p className="leading-snug">{m.body}</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {CHANNEL_LABEL[m.channel] ?? m.channel} to {to ? firstName(to.name) : "everyone"} · {relTime(m.created_at)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
