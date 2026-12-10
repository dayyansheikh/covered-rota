"use client";

import { useState } from "react";
import type { MailItem } from "./stage-types";
import { Glyph, ICON } from "./Phone";
import { fmtTime } from "@/lib/format";

export interface CalLinks {
  apple: string;
  google: string;
  outlook: string;
  ics: string;
}

export function Mail({ items, links, initial }: { items: MailItem[]; links: CalLinks | null; initial: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [other, setOther] = useState(false);
  const current = sel ? items.find((i) => i.id === sel) : undefined;
  const link = "text-[#0f6cbd] underline";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white" style={{ fontFamily: "'Segoe UI', -apple-system, system-ui, sans-serif" }}>
      {current ? (
        <>
          <div className="flex shrink-0 items-center gap-2 bg-[#0f6cbd] px-3 pb-2 pt-1 text-white">
            <a role="button" tabIndex={0} aria-label="Back" className="cursor-pointer" onClick={() => setSel(null)} onKeyDown={(e) => e.key === "Enter" && setSel(null)}><Glyph d="M19 12H5M12 5l-7 7 7 7" size={20} stroke sw={2.2} /></a>
            <span className="text-[15px] font-semibold">Inbox</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 text-[12.5px] text-[#242424]">
            <h3 className="text-[16px] font-semibold leading-snug">{current.subject}</h3>
            <div className="mb-3 mt-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0f6cbd] text-[13px] font-semibold text-white">C</span>
              <p className="text-[11.5px] leading-tight"><b>Covered</b><br /><span className="text-[#616161]">to me, {fmtTime(current.at)}</span></p>
            </div>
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
          </div>
        </>
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-2.5 bg-[#0f6cbd] px-3 pb-2.5 pt-1 text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-[12px] font-semibold">{initial}</span>
            <span className="text-[18px] font-semibold">Inbox</span>
            <span className="ml-auto"><Glyph d={ICON.search} size={18} stroke sw={2.2} /></span>
          </div>
          <div className="flex shrink-0 items-center gap-4 border-b border-[#e1e1e1] px-3 pt-2 text-[12.5px]">
            {([["Focused", false], ["Other", true]] as const).map(([l, o]) => (
              <a key={l} role="button" tabIndex={0} onClick={() => setOther(o)} className={`cursor-pointer pb-1.5 ${other === o ? "border-b-2 border-[#0f6cbd] font-semibold text-[#242424]" : "text-[#616161]"}`}>{l}</a>
            ))}
            <span className="ml-auto pb-1.5 text-[11.5px] text-[#0f6cbd]">Filter</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {other || items.length === 0 ? <p className="px-3 py-3 text-[12px] text-[#616161]">Nothing here.</p> : items.map((i) => {
              const unread = i.fresh && !seen.has(i.id);
              return (
                <button type="button" key={i.id} onClick={() => { setSel(i.id); setSeen((s) => new Set(s).add(i.id)); }} className="flex w-full gap-2.5 border-b border-[#eee] px-3 py-2.5 text-left hover:bg-[#f5f5f5]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0f6cbd]/15 text-[13px] font-semibold text-[#0f6cbd]">C</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[12.5px] font-bold text-[#242424]">Covered<span className="ml-auto text-[10.5px] font-normal text-[#616161]">{fmtTime(i.at)}</span></span>
                    <span className="flex items-center gap-1 text-[12px] font-semibold text-[#242424]"><span className="min-w-0 flex-1 truncate">{i.subject}</span>{unread && <i className="h-2 w-2 shrink-0 rounded-full bg-[#0f6cbd]" />}</span>
                    <span className="block truncate text-[11.5px] text-[#616161]">{i.intro}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="flex shrink-0 items-center justify-around border-t border-[#e1e1e1] bg-[#faf9f8] py-1.5 text-[9.5px]">
        {([["Mail", "M4 6h16v12H4zM4 7l8 6 8-6", true], ["Search", ICON.search, false], ["Calendar", "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4", false]] as const).map(([l, d, on]) => (
          <span key={l} className={`flex flex-col items-center gap-0.5 ${on ? "text-[#0f6cbd]" : "text-[#616161]"}`}><Glyph d={d} size={18} stroke sw={1.8} />{l}</span>
        ))}
      </div>
    </div>
  );
}
