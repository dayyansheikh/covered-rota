"use client";

import { useState, useSyncExternalStore } from "react";
import type { Message, Shift, Staff } from "@/lib/types";
import { firstName, hoursBetween, relTime } from "@/lib/format";
import { CHANNEL_LABEL, CalendarIcon, ChannelIcon, CopyIcon, DownloadIcon } from "./icons";

const noopSub = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noopSub, () => window.location.origin, () => "");
}

const big =
  "flex w-full items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 text-left text-base font-semibold transition hover:border-accent hover:bg-wash hover:shadow-md active:scale-[0.98] disabled:opacity-50 aria-disabled:opacity-50";

export function WeekTotal({ person, shifts }: { person: Staff; shifts: Shift[] }) {
  const mine = shifts.filter((s) => s.staff_id === person.id);
  const hours = mine.reduce((n, s) => n + hoursBetween(s.starts_at, s.ends_at), 0);
  return (
    <p className="mt-2 text-base text-muted">
      {mine.length} shift{mine.length === 1 ? "" : "s"}, <span className="font-semibold text-foreground">{hours % 1 ? hours.toFixed(1) : hours} hours</span> this week
    </p>
  );
}

export function SubscribeCard({ person }: { person: Staff }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const https = `${origin}/api/cal/${person.calendar_token}.ics`;
  const webcal = https.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const outlook = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=Covered%20shifts`;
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
  const glyph = <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarIcon /></span>;

  return (
    <section className="rounded-3xl border border-line bg-white p-6 shadow-[0_20px_40px_-24px_rgba(15,122,82,0.3)]">
      <h3 className="text-xl font-semibold tracking-tight">Subscribe</h3>
      <p className="mt-1 mb-5 text-muted">One link. It updates itself whenever the rota changes.</p>
      <div className="space-y-3">
        <a href={ready ? webcal : undefined} aria-disabled={!ready} className={big}>{glyph} Apple Calendar</a>
        <a href={ready ? google : undefined} target="_blank" rel="noreferrer" aria-disabled={!ready} className={big}>{glyph} Google Calendar</a>
        <a href={ready ? outlook : undefined} target="_blank" rel="noreferrer" aria-disabled={!ready} className={big}>{glyph} Outlook</a>
        <button type="button" onClick={() => void copy()} disabled={!ready} className={big}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"><CopyIcon /></span>
          {copied ? "Copied" : "Any other calendar"}
        </button>
      </div>
      <a href={ready ? https : undefined} download={`${firstName(person.name).toLowerCase()}-shifts.ics`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline-offset-4 hover:underline">
        <DownloadIcon /> Download .ics
      </a>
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
    <ul className="relative space-y-4 border-l-2 border-accent/40 pl-6">
      {items.length === 0 && <li className="text-sm text-muted">Nothing sent yet.</li>}
      {items.map((m) => {
        const to = m.staff_id ? byId.get(m.staff_id) : undefined;
        return (
          <li key={m.id} className="bubble-in relative text-sm">
            <span className="absolute -left-[37px] top-0 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-brand">
              <ChannelIcon channel={m.channel} />
            </span>
            <p className="leading-snug">{m.body}</p>
            <p className="mt-0.5 text-xs text-muted">
              {CHANNEL_LABEL[m.channel] ?? m.channel} to {to ? firstName(to.name) : "everyone"} · {relTime(m.created_at)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
