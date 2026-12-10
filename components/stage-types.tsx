import type { Message, Shift } from "@/lib/types";

export type XShift = Omit<Shift, "status"> & { status: string; offered_to?: string | null };
export type XMessage = Omit<Message, "kind"> & { kind: string; private?: boolean };

export interface Bubble {
  id: string;
  mine: boolean;
  sender: string;
  body: string;
  at: string;
  note?: string;
  dim?: boolean;
  shiftId?: string | null;
}

export interface MailRow {
  day: string;
  time: string;
  area: string;
}
export interface MailItem {
  id: string;
  subject: string;
  at: string;
  intro: string;
  rows?: MailRow[];
  links: boolean;
  fresh?: boolean;
}

export interface Replay {
  focus: "mail" | "wa" | "im" | null;
  caption: string;
  wa: Bubble[];
  im: Bubble[];
  mail: MailItem[];
  imDraft: string;
  typing: boolean;
}

export const CovTick = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="12" cy="12" r="12" fill="#3ECF8E" />
    <path d="M7 12.5l3.4 3.4L17 9" fill="none" stroke="#0a0a0a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
