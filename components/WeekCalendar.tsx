"use client";

import { useState } from "react";
import type { Shift, Staff, Team } from "@/lib/types";
import { DAY_NAMES, dayIndex, firstName, fmtDayNumber, fmtRange, fmtTime, hoursBetween, tint } from "@/lib/format";

const START_H = 8;
const HOURS = 18; // 08:00 to 02:00
const ROW = 36; // px per hour

function minsOf(iso: string): number {
  const [h, m] = fmtTime(iso).split(":").map(Number);
  let t = h * 60 + m;
  if (t < START_H * 60) t += 1440;
  return t;
}

export function WeekCalendar({ team, staff, shifts, person }: { team: Team; staff: Staff[]; shifts: Shift[]; person: Staff }) {
  const [mode, setMode] = useState<"mine" | "team">("mine");
  const [hot, setHot] = useState<string | null>(null);
  const byId = new Map(staff.map((s) => [s.id, s]));
  const visible = shifts.filter((s) =>
    mode === "mine" ? s.staff_id === person.id : s.status === "assigned" || s.status === "open",
  );

  const lanesByDay: Record<string, { lane: number; lanes: number }> = {};
  for (let d = 0; d < 7; d++) {
    const list = visible.filter((s) => dayIndex(s.starts_at, team.week_start) === d).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const ends: number[] = [];
    const laneOf: [string, number][] = [];
    for (const s of list) {
      const st = new Date(s.starts_at).getTime();
      let l = ends.findIndex((e) => e <= st);
      if (l === -1) l = ends.length;
      ends[l] = new Date(s.ends_at).getTime();
      laneOf.push([s.id, l]);
    }
    for (const [id, l] of laneOf) lanesByDay[id] = { lane: l, lanes: Math.max(1, ends.length) };
  }

  return (
    <div>
      <div className="mb-4 inline-flex rounded-xl border border-line bg-wash p-1" role="tablist" aria-label="Calendar view">
        {(["mine", "team"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition active:scale-95 ${mode === m ? "bg-white text-foreground shadow-sm" : "text-muted hover:text-foreground"}`}
          >
            {m === "mine" ? "My shifts" : "Whole team"}
          </button>
        ))}
      </div>
      <div className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-white">
        <div className="min-w-[640px]">
          <div className="grid grid-cols-[44px_repeat(7,1fr)] border-b border-line">
            <div />
            {DAY_NAMES.map((d, i) => (
              <div key={d} className="border-l border-line px-2 py-2 text-center">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{d}</div>
                <div className="text-sm font-semibold">{fmtDayNumber(team.week_start, i)}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[44px_repeat(7,1fr)]" style={{ height: HOURS * ROW }}>
            <div className="relative">
              {Array.from({ length: HOURS }).map((_, i) => (
                <div key={i} className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-muted" style={{ top: i * ROW, display: i === 0 ? "none" : undefined }}>
                  {String((START_H + i) % 24).padStart(2, "0")}:00
                </div>
              ))}
            </div>
            {DAY_NAMES.map((d, di) => (
              <div key={d} className="relative border-l border-line">
                {Array.from({ length: HOURS }).map((_, i) => (
                  <div key={i} className="absolute inset-x-0 border-t border-line" style={{ top: i * ROW }} />
                ))}
                {visible
                  .filter((s) => dayIndex(s.starts_at, team.week_start) === di)
                  .map((s) => {
                    const startM = minsOf(s.starts_at);
                    const top = ((startM - START_H * 60) / 60) * ROW;
                    const h = Math.max(20, Math.min(hoursBetween(s.starts_at, s.ends_at) * ROW, HOURS * ROW - top));
                    const { lane, lanes } = lanesByDay[s.id] ?? { lane: 0, lanes: 1 };
                    const owner = s.staff_id ? byId.get(s.staff_id) : undefined;
                    const open = s.status === "open" || !owner;
                    const colour = owner?.colour ?? "#3ecf8e";
                    const showTip = hot === s.id;
                    const style = open
                      ? { background: "#fffbeb", borderColor: "#fbbf24" }
                      : mode === "mine"
                        ? { background: "rgba(62,207,142,0.22)", borderColor: "#3ecf8e", borderLeftColor: "#0f7a52" }
                        : { background: tint(colour, 0.18), borderColor: tint(colour, 0.5), borderLeftColor: colour };
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onMouseEnter={() => setHot(s.id)}
                        onMouseLeave={() => setHot(null)}
                        onFocus={() => setHot(s.id)}
                        onBlur={() => setHot(null)}
                        onClick={() => setHot(showTip ? null : s.id)}
                        className={`block-in absolute overflow-visible rounded-lg border p-1 text-left text-[10px] leading-tight transition hover:shadow-md ${open ? "border-dashed" : "border-l-[3px]"} ${showTip ? "z-20" : "z-10"}`}
                        style={{ top, height: h - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, ...style }}
                      >
                        <div className="truncate font-semibold text-[#0b1f17]">{open ? "Open" : mode === "team" && owner ? firstName(owner.name) : s.area}</div>
                        <div className="truncate tabular-nums text-muted">{mode === "team" && !open ? s.area : fmtRange(s.starts_at, s.ends_at)}</div>
                        {showTip && (
                          <span className="absolute left-1/2 top-full z-30 mt-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#0b1f17] px-2.5 py-1.5 text-xs font-medium text-white shadow-lg">
                            {owner ? `${firstName(owner.name)}, ` : "Open, "}{s.area}, {fmtRange(s.starts_at, s.ends_at)}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
