"use client";

import { useState } from "react";
import type { XShift } from "./stage-types";
import type { CalLinks } from "./Mail";
import { DAY_NAMES, dayIndex, fmtDayNumber, fmtRange, fmtTime } from "@/lib/format";
import { weekDate } from "@/lib/format";

const START_H = 9;
const END_H = 24;
const HOUR = 38;

function mins(iso: string) {
  const [h, m] = fmtTime(iso).split(":").map(Number);
  return h * 60 + m;
}

export function AppleCalendar({ shifts, weekStart, links, httpsUrl }: { shifts: XShift[]; weekStart: string; links: CalLinks | null; httpsUrl: string }) {
  const [copied, setCopied] = useState(false);
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(weekDate(weekStart, 0));
  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);
  const todayCol = -1;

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

  return (
    <div className="mx-auto w-full max-w-[920px]">
      <div className="overflow-hidden rounded-[14px] bg-white shadow-2xl ring-1 ring-black/10" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif" }}>
        <div className="flex items-center gap-4 border-b border-[#e5e5e5] bg-[#f6f6f6] px-4 py-2.5">
          <span className="flex gap-2"><i className="h-3 w-3 rounded-full bg-[#ff5f57]" /><i className="h-3 w-3 rounded-full bg-[#febc2e]" /><i className="h-3 w-3 rounded-full bg-[#28c840]" /></span>
          <span className="ml-3 hidden text-[22px] font-light text-[#1d1d1f] sm:inline"><b className="font-semibold">{month.split(" ")[0]}</b> {month.split(" ")[1]}</span>
          <span className="ml-auto flex overflow-hidden rounded-md border border-[#d1d1d6] text-[12px]">
            {["Day", "Week", "Month"].map((v) => (
              <span key={v} className={`px-3 py-0.5 ${v === "Week" ? "bg-[#d1d1d6] font-medium text-black" : "bg-white text-[#3c3c43]"}`}>{v}</span>
            ))}
          </span>
        </div>
        <div className="flex">
          <aside className="hidden w-[170px] shrink-0 border-r border-[#e5e5e5] bg-[#f6f6f6] p-3 text-[12px] text-[#1d1d1f] sm:block">
            <p className="mb-1 text-[11px] font-semibold text-[#8e8e93]">On My Mac</p>
            {[["Covered shifts", "#3ECF8E", true], ["Home", "#ff9500", false], ["Birthdays", "#8e8e93", false]].map(([n, c, on]) => (
              <p key={n as string} className="flex items-center gap-2 py-1">
                <span className="flex h-3 w-3 items-center justify-center rounded-[3px] border" style={{ borderColor: c as string, background: on ? (c as string) : "transparent" }}>
                  {on && <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="5"><path d="M5 12l5 5 9-10" /></svg>}
                </span>
                {n}
              </p>
            ))}
          </aside>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div className="min-w-[520px]">
              <div className="grid border-b border-[#e5e5e5]" style={{ gridTemplateColumns: "44px repeat(7, 1fr)" }}>
                <span />
                {DAY_NAMES.map((d, i) => (
                  <p key={d} className="border-l border-[#eee] py-1.5 text-center text-[12px] text-[#3c3c43]">
                    {d} <span className={i === todayCol ? "font-semibold text-[#ff3b30]" : "font-medium"}>{fmtDayNumber(weekStart, i)}</span>
                  </p>
                ))}
              </div>
              <div className="relative grid" style={{ gridTemplateColumns: "44px repeat(7, 1fr)", height: hours.length * HOUR }}>
                <div className="relative">
                  {hours.map((h) => (
                    <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-[#8e8e93]" style={{ top: (h - START_H) * HOUR + 2 }}>
                      {h === START_H ? "" : `${String(h).padStart(2, "0")}:00`}
                    </span>
                  ))}
                </div>
                {DAY_NAMES.map((d, col) => (
                  <div key={d} className="relative border-l border-[#eee]">
                    {hours.map((h) => (
                      <div key={h} className="absolute inset-x-0 border-t border-[#eee]" style={{ top: (h - START_H) * HOUR }} />
                    ))}
                    {shifts
                      .filter((s) => dayIndex(s.starts_at, weekStart) === col)
                      .map((s) => {
                        const top = Math.max(0, (mins(s.starts_at) - START_H * 60) / 60) * HOUR;
                        const bottom = Math.min(hours.length * HOUR, top + ((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3600000) * HOUR);
                        return (
                          <div key={s.id} className="absolute inset-x-0.5 overflow-hidden rounded-[5px] border-l-[3px] border-[#1f9d63] bg-[#3ECF8E]/25 px-1.5 py-1 text-[#0b4f33]" style={{ top, height: bottom - top - 1 }}>
                            <p className="text-[11px] font-semibold leading-tight">{s.area}</p>
                            <p className="text-[10px] leading-tight">{fmtRange(s.starts_at, s.ends_at)}</p>
                          </div>
                        );
                      })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-5 text-center text-[15px] text-muted">
        Subscribe once. It updates itself.{" "}
        {links ? (
          <span className="text-foreground">
            <a className={lk} href={links.apple}>Apple Calendar</a> · <a className={lk} href={links.google} target="_blank" rel="noreferrer">Google Calendar</a> · <a className={lk} href={links.outlook} target="_blank" rel="noreferrer">Outlook</a> · <a className={`${lk} cursor-pointer`} onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</a>
          </span>
        ) : null}
      </p>
    </div>
  );
}
