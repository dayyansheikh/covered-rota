"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Staff } from "@/lib/types";
import type { Proposal } from "@/lib/useTeamData";
import { supabase } from "@/lib/supabase";
import { routeGroup, routePrivate } from "@/lib/routeReply";
import { dayIndex, fmtLongDay, fmtRange, fmtWeekOf, firstName, DAY_NAMES } from "@/lib/format";
import type { Bubble, MailItem, Replay, XMessage, XShift } from "./stage-types";
import { WhatsApp } from "./WhatsApp";
import { Messages } from "./Messages";
import { Mail, type CalLinks } from "./Mail";

type Tab = "mail" | "wa" | "im";
const EMPTY: Replay = { focus: null, caption: "", wa: [], im: [], mail: [], imDraft: "", typing: false };

const SUGGEST: { text: string; to: "im" | "wa" }[] = [
  { text: "Mon to Wed evenings", to: "im" },
  { text: "yes", to: "wa" },
  { text: "when?", to: "wa" },
  { text: "I can do half", to: "wa" },
];

export function Stage({
  teamId, weekStart, staff, shifts, messages, proposals, personId, setPersonId, links, refetch, isPrivate, onReset, resetting,
}: {
  teamId: string;
  weekStart: string;
  staff: Staff[];
  shifts: XShift[];
  messages: XMessage[];
  proposals: Proposal[];
  personId: string;
  setPersonId: (id: string) => void;
  links: CalLinks | null;
  refetch: () => Promise<void>;
  isPrivate: boolean;
  onReset: () => void;
  resetting: boolean;
}) {
  void teamId;
  const me = staff.find((s) => s.id === personId)!;
  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const [tab, setTab] = useState<Tab>("wa");
  const [waDraft, setWaDraft] = useState("");
  const [imDraft, setImDraft] = useState("");
  const [waHint, setWaHint] = useState<string | null>(null);
  const [imHint, setImHint] = useState<string | null>(null);
  const [busy, setBusy] = useState<"wa" | "im" | null>(null);
  const [quote, setQuote] = useState<Bubble | null>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const started = useRef(false);
  const waInput = useRef<HTMLInputElement>(null);
  const imInput = useRef<HTMLInputElement>(null);

  // ---------- live data -> display ----------
  const wa: Bubble[] = useMemo(() => {
    return messages
      .filter((m) => !m.private)
      .map((m) => {
        const covered = m.direction === "out";
        const sender = covered ? "Covered" : byId.get(m.staff_id ?? "")?.name ?? "Someone";
        const sh = m.shift_id ? shifts.find((s) => s.id === m.shift_id) : undefined;
        let note: string | undefined;
        let dim = false;
        if (m.kind === "open_shift" && sh && sh.status !== "open") {
          dim = true;
          note = sh.status === "offered" ? "Offered privately first" : sh.staff_id ? `Taken by ${firstName(byId.get(sh.staff_id)?.name ?? "someone")}` : undefined;
        }
        return { id: m.id, mine: !covered && m.staff_id === personId, sender, body: m.body, at: m.created_at, note, dim, shiftId: m.kind === "open_shift" ? m.shift_id : null };
      });
  }, [messages, shifts, byId, personId]);

  const im: Bubble[] = useMemo(
    () => messages.filter((m) => m.private && m.staff_id === personId).map((m) => ({ id: m.id, mine: m.direction === "in", sender: "Covered", body: m.body, at: m.created_at })),
    [messages, personId],
  );

  const mail: MailItem[] = useMemo(() => {
    const mineRows = shifts
      .filter((s) => s.staff_id === personId)
      .map((s) => ({ s, d: dayIndex(s.starts_at, weekStart) }))
      .sort((a, b) => a.s.starts_at.localeCompare(b.s.starts_at))
      .map(({ s }) => ({ day: fmtLongDay(s.starts_at), time: fmtRange(s.starts_at, s.ends_at), area: s.area }));
    const items: MailItem[] = [];
    messages.forEach((m) => {
      if (m.kind === "rota_published") {
        items.push({ id: m.id, subject: `Your rota for the week of ${fmtWeekOf(weekStart)}`, at: m.created_at, intro: `Hi ${firstName(me.name)}, here are your shifts for the week.`, rows: mineRows, links: true, fresh: true });
      } else if (m.kind === "change_notice" && m.private && m.staff_id === personId) {
        items.push({ id: m.id, subject: "Your shifts have changed", at: m.created_at, intro: `${m.body}\n\nYour calendar has already updated.`, links: false, fresh: true });
      }
    });
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [messages, shifts, personId, weekStart, me.name]);

  // ---------- replay ----------
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setReplay(null);
  }, []);

  const play = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const now = () => new Date().toISOString();
    const first = firstName(me.name);
    const other = staff.find((s) => s.id !== personId)?.name ?? "Maya Brooks";
    const mk = (id: string, mine: boolean, sender: string, body: string): Bubble => ({ id, mine, sender, body, at: now() });
    const patch = (f: (r: Replay) => Replay) => setReplay((r) => (r ? f(r) : r));
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    const typed = "Mon to Wed evenings, Friday from 5";
    setReplay({ ...EMPTY });
    setTab("wa");
    at(100, () => patch((r) => ({ ...r, focus: "wa", caption: "Covered asks the group for availability.", wa: [mk("a1", false, "Covered", "Hi all, what is your availability for the week of 14 Dec? Reply with days and times.")] })));
    at(3200, () => { setTab("im"); patch((r) => ({ ...r, focus: "im", caption: "You reply once, in your own words. Covered checks it back." })); });
    for (let i = 1; i <= 8; i++) at(3400 + i * 130, () => patch((r) => ({ ...r, imDraft: typed.slice(0, Math.ceil((typed.length * i) / 8)) })));
    at(4700, () => patch((r) => ({ ...r, imDraft: "", typing: true, im: [mk("i1", true, first, typed)] })));
    at(5700, () => patch((r) => ({ ...r, typing: false, im: [...r.im, mk("i2", false, "Covered", "I'll put you down for Mon, Tue, Wed 17:00–23:00 and Fri 17:00–23:00. Is that right?")] })));
    at(7200, () => patch((r) => ({ ...r, imDraft: "yes" })));
    at(7800, () => patch((r) => ({ ...r, imDraft: "", im: [...r.im, mk("i3", true, first, "yes")] })));
    at(8600, () => patch((r) => ({ ...r, im: [...r.im, mk("i4", false, "Covered", "Saved. You are down for four shifts.")] })));
    at(9300, () => { setTab("wa"); patch((r) => ({ ...r, focus: "wa", caption: "The rota goes out. Gaps are shared with the group." })); });
    at(9600, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a2", false, "Covered", "Rota is out. 17 of 19 covered.")] })));
    at(10600, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a3", false, "Covered", "Shift going: Floor, Fri 11:00–17:00")] })));
    at(12000, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a4", false, other, "I can do half")] })));
    at(12900, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a5", false, "Covered", "Done. Relisted the other half.")] })));
    at(14200, () => { setTab("mail"); patch((r) => ({ ...r, focus: "mail", caption: "Everyone gets their rota by email, calendar link included.", mail: [{ id: "m1", subject: `Your rota for the week of ${fmtWeekOf(weekStart)}`, at: now(), intro: `Hi ${first}, here are your shifts for the week.`, rows: [{ day: "Mon 14 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Tue 15 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Wed 16 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Fri 18 Dec", time: "17:00–23:00", area: "Bar" }], links: true, fresh: true }] })); });
    at(17000, () => { setTab("wa"); patch((r) => ({ ...r, focus: null, caption: `Now you try. You are ${first}.` })); });
    at(18200, () => setReplay(null));
  }, [me.name, staff, personId, weekStart]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timers.current.push(setTimeout(play, 0));
  }, [play]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const playing = replay !== null;
  const showWa = playing ? replay.wa : wa;
  const showIm = playing ? replay.im : im;
  const showMail = playing ? replay.mail : mail;

  // ---------- sending ----------
  async function run(which: "wa" | "im", action: ReturnType<typeof routePrivate>) {
    const setHint = which === "wa" ? setWaHint : setImHint;
    setHint(null);
    if ("hint" in action) return setHint(action.hint);
    setBusy(which);
    const { error } = await supabase.rpc(action.name, action.args);
    if (error) setHint(error.message);
    await refetch();
    setBusy(null);
  }
  function sendIm(text: string) {
    setImDraft("");
    void run("im", routePrivate(text, personId, shifts, proposals));
  }
  function sendWa(text: string) {
    const target = quote?.shiftId ?? null;
    setWaDraft("");
    setQuote(null);
    void run("wa", routeGroup(text, personId, shifts, messages, target));
  }

  function suggest(s: { text: string; to: "im" | "wa" }) {
    stop();
    setTab(s.to);
    if (s.to === "im") {
      setImDraft(s.text);
      setTimeout(() => imInput.current?.focus(), 30);
    } else {
      setWaDraft(s.text);
      setTimeout(() => waInput.current?.focus(), 30);
    }
  }

  const scale = (k: Tab) => (replay?.focus ? (replay.focus === k ? "scale-[1.06] opacity-100 z-10" : "scale-100 opacity-60") : "");
  const show = (k: Tab) => (tab === k ? "block" : "hidden") + " lg:block";
  const memberNames = ["Covered", ...staff.slice(0, 4).map((s) => firstName(s.name))].join(", ") + ", ...";
  void DAY_NAMES;

  return (
    <section id="demo" className="relative mx-auto max-w-[1280px] px-4 pt-6 sm:px-6" onClickCapture={() => playing && stop()}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-10 -z-10 mx-auto h-[420px] max-w-[900px] rounded-full bg-[#3ECF8E]/15 blur-3xl" />
      <div className="mx-auto mb-4 flex max-w-[1100px] items-center justify-between text-sm text-muted">
        <label>
          You are{" "}
          <select value={personId} onChange={(e) => setPersonId(e.target.value)} className="cursor-pointer appearance-none bg-transparent font-semibold text-foreground underline decoration-line underline-offset-4 outline-none">
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>{" "}
          <span aria-hidden>▾</span>
        </label>
        <span className="flex gap-4">
          <a role="button" tabIndex={0} className="cursor-pointer hover:text-foreground hover:underline" onClick={(e) => { e.stopPropagation(); play(); }}>Replay</a>
          {!isPrivate && <a role="button" tabIndex={0} className="cursor-pointer hover:text-foreground hover:underline" onClick={(e) => { e.stopPropagation(); stop(); onReset(); }}>{resetting ? "Resetting..." : "Reset"}</a>}
        </span>
      </div>

      <div className="mb-4 flex justify-center gap-4 text-sm lg:hidden">
        {([["mail", "Mail"], ["wa", "WhatsApp"], ["im", "Messages"]] as const).map(([k, l]) => (
          <a key={k} role="button" tabIndex={0} onClick={() => setTab(k)} className={`cursor-pointer ${tab === k ? "font-semibold text-foreground underline underline-offset-4" : "text-muted"}`}>{l}</a>
        ))}
      </div>

      <div className="flex items-center justify-center gap-4 lg:gap-0">
        <div className={`${show("mail")} max-w-full origin-center transition duration-500 lg:-mr-6 ${scale("mail")}`}>
          <div className="overflow-x-auto"><Mail items={showMail} links={links} /></div>
        </div>
        <div className={`${show("wa")} relative z-[5] max-w-full origin-center transition duration-500 ${scale("wa")}`}>
          <WhatsApp title="The Anchor staff" subtitle={memberNames} msgs={showWa} draft={waDraft} setDraft={setWaDraft} onSend={sendWa} hint={waHint} inputRef={waInput} quote={quote} setQuote={setQuote} readOnly={playing} busy={busy === "wa"} />
        </div>
        <div className={`${show("im")} max-w-full origin-center transition duration-500 lg:-ml-6 ${scale("im")}`}>
          <div className="overflow-x-auto"><Messages msgs={showIm} draft={playing ? replay.imDraft : imDraft} setDraft={setImDraft} onSend={sendIm} hint={imHint} inputRef={imInput} typing={playing ? replay.typing : busy === "im"} readOnly={playing} /></div>
        </div>
      </div>

      <p className="mx-auto mt-8 min-h-6 max-w-[900px] text-center text-[15px] text-muted">
        {playing ? (
          <>
            <span className="text-foreground">{replay.caption}</span>{" "}
            <a role="button" tabIndex={0} className="ml-3 cursor-pointer underline-offset-4 hover:underline" onClick={(e) => { e.stopPropagation(); stop(); }}>Skip</a>
          </>
        ) : (
          <>
            Try:{" "}
            {SUGGEST.map((s, i) => (
              <span key={s.text}>
                {i > 0 && " · "}
                <a role="button" tabIndex={0} className="cursor-pointer underline-offset-4 hover:text-foreground hover:underline" onClick={() => suggest(s)} onKeyDown={(e) => e.key === "Enter" && suggest(s)}>&ldquo;{s.text}&rdquo;</a>
              </span>
            ))}
          </>
        )}
      </p>
    </section>
  );
}
