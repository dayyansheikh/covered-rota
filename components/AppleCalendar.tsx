"use client";

import { useEffect, useMemo, useState } from "react";
import type { Staff } from "@/lib/types";
import type { XShift } from "./stage-types";
import type { CalLinks } from "./Mail";
import { DAY_NAMES, dayIndex, fmtDayNumber, fmtRange, fmtTime, firstName, weekDate } from "@/lib/format";

const START = 10 * 60;
const SPAN = 16 * 60;
const GREEN = "#34c759";
const BLUE = "#1badf8";
const GREY = "#8e8e93";

function mins(iso: string) {
  const [h, m] = fmtTime(iso).split(":").map(Number);
  return h * 60 + m;
}

interface Ev { id: string; title: string; time: string; color: string; dashed: boolean; top: number; bottom: number; col: number; cols: number; kind: "mine" | "team" }

function layout(evs: Omit<Ev, "col" | "cols">[]): Ev[] {
  const sorted = [...evs].sort((a, b) => a.top - b.top);
  const out: Ev[] = [];
  let cluster: Ev[] = [];
  let end = -1;
  const flush = () => {
    const n = Math.max(1, ...cluster.map((e) => e.col + 1));
    cluster.forEach((e) => (e.cols = n));
    out.push(...cluster);
    cluster = [];
  };
  for (const e of sorted) {
    if (cluster.length && e.top >= end) flush();
    const used = cluster.filter((c) => c.bottom > e.top).map((c) => c.col);
    let col = 0;
    while (used.includes(col)) col++;
    cluster.push({ ...e, col, cols: 1 });
    end = Math.max(end, e.bottom);
  }
  flush();
  return out;
}

export function AppleCalendar({ shifts, staff, personId, weekStart, links, httpsUrl }: { shifts: XShift[]; staff: Staff[]; personId: string; weekStart: string; links: CalLinks | null; httpsUrl: string }) {
  const [copied, setCopied] = useState(false);
  const [showMine, setShowMine] = useState(true);
  const [showTeam, setShowTeam] = useState(false);
  const mineKey = shifts.filter((s) => s.status === "assigned" && s.staff_id === personId).map((s) => s.id).sort().join(",");
  const [seen, setSeen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  if (seen !== mineKey) {
    setSeen(mineKey);
    if (seen !== null) {
      const old = new Set(seen.split(","));
      const added = mineKey.split(",").filter((id) => id && !old.has(id));
      if (added.length) setFresh(added);
    }
  }
  useEffect(() => {
    if (!fresh.length) return;
    const t = setTimeout(() => setFresh([]), 3000);
    return () => clearTimeout(t);
  }, [fresh]);
  const first = weekDate(weekStart, 0);
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" }).format(first);
  const year = first.getUTCFullYear();
  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);

  const cols = useMemo(() => {
    return DAY_NAMES.map((_, col) => {
      const evs = shifts
        .filter((s) => dayIndex(s.starts_at, weekStart) === col)
        .map((s) => {
          const assigned = s.status === "assigned" && !!s.staff_id;
          const mine = assigned && s.staff_id === personId;
          if (mine && !showMine) return null;
          if (!mine && !showTeam) return null;
          const top = Math.max(0, mins(s.starts_at) - START);
          const dur = (new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000;
          const bottom = Math.min(SPAN, top + dur);
          const title = mine ? `${s.area} shift` : assigned ? `${firstName(byId.get(s.staff_id!)?.name ?? "Someone")} · ${s.area}` : `Open · ${s.area}`;
          return { id: s.id, title, time: fmtRange(s.starts_at, s.ends_at), color: mine ? GREEN : assigned ? BLUE : GREY, dashed: !assigned, top, bottom, kind: mine ? "mine" : "team" } as Omit<Ev, "col" | "cols">;
        })
        .filter((e): e is Omit<Ev, "col" | "cols"> => !!e);
      return layout(evs);
    });
  }, [shifts, weekStart, personId, showMine, showTeam, byId]);

  // mini month
  const y = first.getUTCFullYear();
  const mo = first.getUTCMonth();
  const lead = (new Date(Date.UTC(y, mo, 1)).getUTCDay() + 6) % 7;
  const dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const wk0 = first.getUTCDate();
  const miniCells = [...Array(lead).fill(0), ...Array.from({ length: dim }, (_, i) => i + 1)];

  async function copy() {
    try {
      await navigator.clipboard.writeText(httpsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy your calendar link", httpsUrl);
    }
  }
  const lk = "underline-offset-4 hover:underline";
  const hours = Array.from({ length: 16 }, (_, i) => (10 + i) % 24);

  return (
    <div className="relative flex h-full w-full flex-col">
      {fresh.length > 0 && <p role="status" className="bubble-in absolute left-1/2 top-0 z-20 -translate-x-1/2 rounded-full bg-foreground px-4 py-1.5 text-[13px] text-white shadow-lg">Calendar updated</p>}
      <div className="mt-8 flex min-h-[460px] flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif" }}>
        <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center bg-[#f6f6f6] px-3 py-2">
          <span className="flex gap-2"><i className="h-3 w-3 rounded-full bg-[#ff5f57]" /><i className="h-3 w-3 rounded-full bg-[#febc2e]" /><i className="h-3 w-3 rounded-full bg-[#28c840]" /></span>
          <span className="flex overflow-hidden rounded-md border border-[#d1d1d6] text-[12px]">
            {["Day", "Week", "Month", "Year"].map((v) => (
              <span key={v} className={`px-3 py-0.5 ${v === "Week" ? "bg-[#d1d1d6] font-medium text-black" : "bg-white text-[#3c3c43]"}`}>{v}</span>
            ))}
          </span>
          <span className="flex justify-end text-[#8e8e93]"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="10" cy="10" r="6" /><path d="M15 15l6 6" /></svg></span>
        </div>
        <div className="flex shrink-0 items-center justify-between border-b border-[#e5e5e5] bg-white px-4 py-1.5">
          <span className="text-[24px] font-light text-[#1d1d1f]"><b className="font-semibold">{month}</b> {year}</span>
          <span className="flex items-center gap-3 text-[13px] text-[#3c3c43]"><span>‹</span><span className="rounded-md border border-[#d1d1d6] px-2.5 py-0.5">Today</span><span>›</span></span>
        </div>
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-[170px] shrink-0 flex-col border-r border-[#e5e5e5] bg-[#f5f5f5] p-3 text-[12px] text-[#1d1d1f] md:flex">
            <p className="mb-1 text-[11px] font-semibold text-[#8e8e93]">iCloud</p>
            {([["My shifts", GREEN, showMine, () => setShowMine((v) => !v)], ["Team rota", BLUE, showTeam, () => setShowTeam((v) => !v)], ["Home", "#ff9500", false, undefined]] as const).map(([n, c, on, fn]) => (
              <a key={n} role="button" tabIndex={0} onClick={fn} onKeyDown={(e) => e.key === "Enter" && fn?.()} className="flex cursor-pointer items-center gap-2 py-1">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border" style={{ borderColor: c, background: on ? c : "transparent" }}>
                  {on && <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="5"><path d="M5 12l5 5 9-10" /></svg>}
                </span>
                {n}
              </a>
            ))}
            <div className="mt-auto hidden pt-3 lg:block">
              <p className="mb-1 text-center text-[11px] font-semibold">{month} {year}</p>
              <div className="grid grid-cols-7 text-center text-[9.5px] leading-[18px] text-[#3c3c43]">
                {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-[#8e8e93]">{d}</span>)}
                {miniCells.map((d, i) => (
                  <span key={i} className={d >= wk0 && d < wk0 + 7 ? "bg-[#e0e0e3] first:rounded-l" : ""}>{d || ""}</span>
                ))}
              </div>
            </div>
          </aside>
          <div className="flex min-w-0 flex-1 flex-col overflow-x-auto">
            <div className="flex min-w-[560px] min-h-0 flex-1 flex-col">
              <div className="grid shrink-0 border-b border-[#e5e5e5]" style={{ gridTemplateColumns: "48px repeat(7, 1fr)" }}>
                <span />
                {DAY_NAMES.map((d, i) => (
                  <p key={d} className="border-l border-[#eee] py-1 text-center text-[11px] text-[#3c3c43]">{d} <span className="text-[18px] font-light text-[#1d1d1f]">{fmtDayNumber(weekStart, i)}</span></p>
                ))}
              </div>
              <div className="grid h-5 shrink-0 border-b border-[#e5e5e5]" style={{ gridTemplateColumns: "48px repeat(7, 1fr)" }}>
                <span className="pr-1.5 text-right text-[9.5px] leading-5 text-[#8e8e93]">all-day</span>
                {DAY_NAMES.map((d) => <span key={d} className="border-l border-[#eee]" />)}
              </div>
              <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: "48px repeat(7, 1fr)" }}>
                <div className="relative">
                  {hours.map((h, i) => (
                    <span key={i} className="absolute right-1.5 -translate-y-1/2 text-[9.5px] text-[#8e8e93]" style={{ top: `${(i / 16) * 100}%`, display: i === 0 ? "none" : undefined }}>{String(h).padStart(2, "0")}:00</span>
                  ))}
                </div>
                {cols.map((evs, col) => (
                  <div key={col} className="relative border-l border-[#eee]">
                    {hours.map((_, i) => <div key={i} className="absolute inset-x-0 border-t border-[#eee]" style={{ top: `${(i / 16) * 100}%` }} />)}
                    {evs.map((e) => (
                      <div
                        key={e.id}
                        className={`absolute overflow-hidden rounded-[5px] border-l-[3px] px-1 py-0.5 ${fresh.includes(e.id) ? "ev-pop" : ""}`}
                        style={{
                          top: `${(e.top / SPAN) * 100}%`,
                          height: `calc(${((e.bottom - e.top) / SPAN) * 100}% - 1px)`,
                          left: `calc(${(e.col / e.cols) * 100}% + 1px)`,
                          width: `calc(${100 / e.cols}% - 2px)`,
                          background: e.dashed ? "transparent" : `${e.color}2e`,
                          borderLeftColor: e.color,
                          outline: e.dashed ? `1px dashed ${GREY}` : undefined,
                          outlineOffset: -1,
                          color: e.dashed ? "#636366" : e.kind === "mine" ? "#1e7a34" : "#0a76a8",
                        }}
                      >
                        <p className="truncate text-[11px] font-bold leading-tight">{e.title}</p>
                        <p className="truncate text-[10px] leading-tight opacity-70">{e.time}</p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 shrink-0 text-center text-[14px] text-muted">
        {links ? (
          <span className="text-foreground">
            <a className={lk} href={links.apple}>Apple Calendar</a> · <a className={lk} href={links.google} target="_blank" rel="noreferrer">Google Calendar</a> · <a className={lk} href={links.outlook} target="_blank" rel="noreferrer">Outlook</a> · <a className={`${lk} cursor-pointer`} onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</a>
          </span>
        ) : null}
      </p>
    </div>
  );
}
