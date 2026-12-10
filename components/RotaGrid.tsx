"use client";

import { useEffect, useState } from "react";
import type { Shift, Staff, Team } from "@/lib/types";
import {
  DAY_NAMES,
  dayIndex,
  firstName,
  fmtDayNumber,
  fmtRange,
  fmtWeekOf,
  initials,
  tint,
} from "@/lib/format";

interface Props {
  team: Team;
  staff: Staff[];
  shifts: Shift[];
  selectedId: string;
  flash: string[];
  busyShift: string | null;
  onClaim: (shift: Shift) => void;
  onRelease: (shift: Shift) => void;
}

export function RotaGrid({ team, staff, shifts, selectedId, flash, busyShift, onClaim, onRelease }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const byId = new Map(staff.map((s) => [s.id, s]));
  const me = byId.get(selectedId);
  const covered = shifts.filter((s) => s.status === "assigned").length;
  const days = DAY_NAMES.map((_, i) =>
    shifts.filter((s) => dayIndex(s.starts_at, team.week_start) === i),
  );

  useEffect(() => {
    if (!openId) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-shift-card]")) setOpenId(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [openId]);

  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(20,21,26,0.04),0_8px_24px_-12px_rgba(20,21,26,0.12)] sm:p-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Week of {fmtWeekOf(team.week_start)}</h2>
          <p className="text-sm text-zinc-500">
            <span className="font-medium text-foreground">{covered} of {shifts.length}</span> shifts covered
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          <span className="live-dot h-2 w-2 rounded-full bg-emerald-500" />
          Live
        </span>
      </header>

      <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
        <div className="grid min-w-[880px] grid-cols-7 gap-2 lg:min-w-0">
          {DAY_NAMES.map((d, i) => (
            <div key={d} className="min-w-0">
              <div className="mb-2 flex items-baseline gap-1.5 px-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{d}</span>
                <span className="text-xs text-zinc-400">{fmtDayNumber(team.week_start, i)}</span>
              </div>
              <div className="flex flex-col gap-2">
                {days[i].length === 0 && (
                  <div className="rounded-xl border border-dashed border-line px-2 py-4 text-center text-xs text-zinc-400">
                    No shifts
                  </div>
                )}
                {days[i].map((s) => {
                  const person = s.staff_id ? byId.get(s.staff_id) : undefined;
                  const isFlash = flash.includes(s.id);
                  const mine = s.staff_id === selectedId;
                  if (s.status === "open" || !person) {
                    return (
                      <div
                        key={s.id}
                        className={`rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-2.5 ${isFlash ? "flash" : ""}`}
                      >
                        <div className="text-xs font-semibold tabular-nums text-amber-900">{fmtRange(s.starts_at, s.ends_at)}</div>
                        <div className="text-xs text-amber-800/80">{s.area}</div>
                        <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">Open</div>
                        <button
                          type="button"
                          disabled={!me || busyShift === s.id}
                          onClick={() => onClaim(s)}
                          className="mt-2 w-full rounded-lg bg-amber-500 px-2 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600 active:scale-[0.97] disabled:opacity-50"
                        >
                          {busyShift === s.id ? "Claiming..." : `Take it as ${me ? firstName(me.name) : "you"}`}
                        </button>
                      </div>
                    );
                  }
                  const open = openId === s.id;
                  return (
                    <div key={s.id} data-shift-card className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenId(open ? null : s.id)}
                        aria-expanded={open}
                        className={`w-full rounded-xl border border-l-4 p-2.5 text-left transition hover:shadow-md active:scale-[0.98] ${isFlash ? "flash" : ""} ${mine ? "ring-2 ring-offset-1" : ""}`}
                        style={{
                          background: tint(person.colour, mine ? 0.2 : 0.1),
                          borderColor: tint(person.colour, 0.35),
                          borderLeftColor: person.colour,
                          ["--tw-ring-color" as string]: person.colour,
                        }}
                      >
                        <div className="text-xs font-semibold tabular-nums">{fmtRange(s.starts_at, s.ends_at)}</div>
                        <div className="text-xs text-zinc-600">{s.area}</div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                            style={{ background: person.colour }}
                          >
                            {initials(person.name)}
                          </span>
                          <span className="truncate text-xs font-medium">{firstName(person.name)}</span>
                        </div>
                      </button>
                      {open && (
                        <div className="bubble-in absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-line bg-white p-2.5 shadow-xl">
                          <div className="mb-2 text-xs text-zinc-600">
                            <span className="font-semibold text-foreground">{person.name}</span>
                            <br />
                            {s.area}, {fmtRange(s.starts_at, s.ends_at)}
                          </div>
                          <button
                            type="button"
                            disabled={busyShift === s.id}
                            onClick={() => {
                              setOpenId(null);
                              onRelease(s);
                            }}
                            className="w-full rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 active:scale-[0.97] disabled:opacity-50"
                          >
                            Can&apos;t make it
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        Tap a shift to hand it back. Open shifts go straight to the group chat.
      </p>
    </section>
  );
}
