"use client";

import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";

export const PHONE_W = 300;
export const PHONE_H = 620;

function subscribe(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
function snapshot() {
  if (window.innerWidth < 1024) return 100;
  return Math.round(Math.max(0.5, Math.min(1, (window.innerHeight - 310) / PHONE_H)) * 100);
}
export function usePhoneScale() {
  return useSyncExternalStore(subscribe, snapshot, () => 100) / 100;
}

export function Glyph({ d, size = 16, stroke = false, sw = 2 }: { d: string; size?: number; stroke?: boolean; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={stroke ? "none" : "currentColor"} stroke={stroke ? "currentColor" : "none"} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
export const ICON = {
  chevron: "M15 4l-8 8 8 8",
  plus: "M12 5v14M5 12h14",
  mic: "M12 15a3 3 0 003-3V6a3 3 0 10-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V22h2v-3.1A7 7 0 0019 12z",
  search: "M11 4a7 7 0 105 12l5 5M11 4a7 7 0 110 14 7 7 0 010-14z",
  up: "M12 19V5M5 12l7-7 7 7",
};

export function Phone({ caption, statusBg = "#fff", light = false, children, focus = "" }: { caption: string; statusBg?: string; light?: boolean; children: ReactNode; focus?: string }) {
  const s = usePhoneScale();
  const fg = light ? "#fff" : "#000";
  return (
    <div className={`flex flex-col items-center transition duration-500 ${focus}`}>
      <div style={{ width: PHONE_W * s, height: PHONE_H * s }} className="relative">
        <div style={{ width: PHONE_W, height: PHONE_H, transform: `scale(${s})`, transformOrigin: "top left" }} className="absolute left-0 top-0 flex flex-col overflow-hidden rounded-[44px] border-[6px] border-[#16161a] bg-white shadow-2xl">
          <div className="relative flex h-[44px] shrink-0 items-end justify-between px-7 pb-1.5 text-[13px] font-semibold" style={{ background: statusBg, color: fg }}>
            <span>9:41</span>
            <i className="absolute left-1/2 top-[8px] h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-black" />
            <span className="flex items-center gap-1">
              <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor" aria-hidden="true"><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="4.7" y="5" width="3" height="6" rx="1" /><rect x="9.4" y="2.5" width="3" height="8.5" rx="1" /><rect x="14" y="0" width="3" height="11" rx="1" /></svg>
              <svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x="0.5" y="0.5" width="21" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="18" height="8" rx="2" fill="currentColor" /><rect x="22.5" y="4" width="2" height="4" rx="1" fill="currentColor" opacity=".4" /></svg>
            </span>
          </div>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          <div className="flex h-[14px] shrink-0 items-center justify-center bg-inherit"><i className="h-1 w-24 rounded-full bg-black/80" /></div>
        </div>
      </div>
      {caption && <p className="mt-2 text-xs text-muted">{caption}</p>}
    </div>
  );
}
