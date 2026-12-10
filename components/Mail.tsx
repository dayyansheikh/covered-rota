"use client";

import { useState } from "react";
import type { MailItem } from "./stage-types";
import { fmtTime } from "@/lib/format";

export interface CalLinks {
  apple: string;
  google: string;
  outlook: string;
  ics: string;
}

export function Mail({ items, links }: { items: MailItem[]; links: CalLinks | null }) {
  const [sel, setSel] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const current = items.find((i) => i.id === sel) ?? items[0];
  const link = "text-[#0f6cbd] underline";

  return (
    <div className="flex h-[520px] w-[400px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-black/10" style={{ fontFamily: "'Segoe UI', system-ui, sans-serif" }}>
      <div className="flex h-8 shrink-0 items-center gap-3 bg-[#0f6cbd] px-3 text-[12px] text-white">
        <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-white/40" /><i className="h-2.5 w-2.5 rounded-full bg-white/40" /><i className="h-2.5 w-2.5 rounded-full bg-white/40" /></span>
        <span className="font-semibold">Outlook</span>
        <span className="ml-auto rounded bg-white/20 px-2 py-0.5 text-[11px] text-white/90">Search</span>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-[150px] shrink-0 overflow-y-auto border-r border-[#e1e1e1] bg-[#faf9f8]">
          <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#242424]">Inbox</p>
          {items.length === 0 && <p className="px-2.5 text-[11px] text-[#616161]">Nothing yet.</p>}
          {items.map((i) => {
            const unread = i.fresh && current?.id !== i.id && !seen.has(i.id);
            return (
              <button type="button" key={i.id} onClick={() => { setSel(i.id); setSeen((s) => new Set(s).add(i.id)); }} className={`block w-full border-l-2 px-2.5 py-2 text-left ${current?.id === i.id ? "border-[#0f6cbd] bg-[#e6eefb]" : "border-transparent hover:bg-[#f0f0f0]"}`}>
                <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[#242424]">
                  {unread && <i className="h-1.5 w-1.5 rounded-full bg-[#0f6cbd]" />}Covered
                  <span className="ml-auto text-[10px] font-normal text-[#616161]">{fmtTime(i.at)}</span>
                </span>
                <span className="block truncate text-[11.5px] text-[#242424]">{i.subject}</span>
                <span className="block truncate text-[10.5px] text-[#616161]">{i.intro}</span>
              </button>
            );
          })}
        </div>
        <div className="min-w-0 flex-1 overflow-y-auto p-4 text-[12.5px] text-[#242424]">
          {current ? (
            <>
              <h3 className="text-[15px] font-semibold">{current.subject}</h3>
              <p className="mb-3 mt-1 text-[11px] text-[#616161]">Covered, to me</p>
              <p className="mb-3 whitespace-pre-wrap">{current.intro}</p>
              {current.rows && (
                current.rows.length ? (
                  <table className="mb-3 w-full border-collapse text-left text-[12px]">
                    <tbody>
                      {current.rows.map((r, n) => (
                        <tr key={n} className="border-b border-[#e1e1e1]">
                          <td className="py-1 pr-2 font-semibold">{r.day}</td><td className="py-1 pr-2">{r.time}</td><td className="py-1 text-[#616161]">{r.area}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="mb-3 text-[#616161]">No shifts this week.</p>
              )}
              {current.links && links && (
                <p className="leading-6">
                  <a className={link} href={links.apple}>Add to Apple Calendar</a><br />
                  <a className={link} href={links.google} target="_blank" rel="noreferrer">Add to Google Calendar</a><br />
                  <a className={link} href={links.outlook} target="_blank" rel="noreferrer">Add to Outlook</a><br />
                  <a className={link} href={links.ics} download>.ics file</a>
                </p>
              )}
              <p className="mt-3 text-[#616161]">Covered</p>
            </>
          ) : <p className="text-[#616161]">Select an item to read.</p>}
        </div>
      </div>
    </div>
  );
}
