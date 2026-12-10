"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Staff } from "@/lib/types";
import type { Proposal } from "@/lib/useTeamData";
import { supabase } from "@/lib/supabase";
import { routeGroup, routePrivate } from "@/lib/routeReply";
import { dayIndex, fmtLongDay, fmtRange, fmtWeekOf, firstName, DAY_NAMES } from "@/lib/format";
import type { Bubble, MailItem, Replay, XMessage, XShift } from "./stage-types";
import { WhatsApp } from "./WhatsApp";
import { Phone } from "./Phone";
import { Messages } from "./Messages";
import { Mail, type CalLinks } from "./Mail";

type Tab = "mail" | "wa" | "im";
const EMPTY: Replay = { focus: null, caption: "", wa: [], im: [], mail: [], imDraft: "", typing: false };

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
  onReset: () => Promise<void>;
  resetting: boolean;
}) {
  void teamId;
  const me = staff.find((s) => s.id === personId)!;
  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const [tab, setTab] = useState<Tab>("wa");
  const [waDraft, setWaDraft] = useState("");
  const [imDraft, setImDraft] = useState("");
  const [waHint, setWaHint] = useState<string | null>(null);
  const [waOk, setWaOk] = useState(false);
  const [demoReq, setDemoReq] = useState(0);
  const [helper, setHelper] = useState(false);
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
  const target = useMemo(() => [...wa].reverse().find((b) => b.shiftId && !b.dim), [wa]);

  const im: Bubble[] = useMemo(() => {
    const live = messages.filter((m) => m.private && m.staff_id === personId).map((m) => ({ id: m.id, mine: m.direction === "in", sender: "Covered", body: m.body, at: m.created_at }));
    if (live.length) return live;
    return [{ id: "seed-im", mine: false, sender: "Covered", body: `Hi ${firstName(me.name)}, what is your availability for the week of ${fmtWeekOf(weekStart)}? Reply with days and times.`, at: new Date().toISOString() }];
  }, [messages, personId, me.name, weekStart]);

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
    if (!items.length) items.push({ id: "seed-mail", subject: `Your rota for the week of ${fmtWeekOf(weekStart)}`, at: new Date().toISOString(), intro: `Hi ${firstName(me.name)}, here are your shifts for the week.`, rows: mineRows, links: true, fresh: true });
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
    at(66, () => patch((r) => ({ ...r, focus: "wa", caption: "Covered asks the group for availability.", wa: [mk("a1", false, "Covered", "Hi all, what is your availability for the week of 14 Dec? Reply with days and times.")] })));
    at(2112, () => { setTab("im"); patch((r) => ({ ...r, focus: "im", caption: "You reply once, in your own words. Covered checks it back." })); });
    for (let i = 1; i <= 8; i++) at(2250 + i * 85, () => patch((r) => ({ ...r, imDraft: typed.slice(0, Math.ceil((typed.length * i) / 8)) })));
    at(3102, () => patch((r) => ({ ...r, imDraft: "", typing: true, im: [mk("i1", true, first, typed)] })));
    at(3762, () => patch((r) => ({ ...r, typing: false, im: [...r.im, mk("i2", false, "Covered", "I'll put you down for Mon, Tue, Wed 17:00–23:00 and Fri 17:00–23:00. Is that right?")] })));
    at(4752, () => patch((r) => ({ ...r, imDraft: "yes" })));
    at(5148, () => patch((r) => ({ ...r, imDraft: "", im: [...r.im, mk("i3", true, first, "yes")] })));
    at(5676, () => patch((r) => ({ ...r, im: [...r.im, mk("i4", false, "Covered", "Saved. You are down for four shifts.")] })));
    at(6138, () => { setTab("wa"); patch((r) => ({ ...r, focus: "wa", caption: "The rota goes out. Gaps are shared with the group." })); });
    at(6336, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a2", false, "Covered", "Rota is out. 17 of 19 covered.")] })));
    at(6996, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a3", false, "Covered", "Shift going: Floor, Fri 11:00–17:00")] })));
    at(7920, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a4", false, other, "I can do half")] })));
    at(8514, () => patch((r) => ({ ...r, wa: [...r.wa, mk("a5", false, "Covered", "Done. Relisted the other half.")] })));
    at(9372, () => { setTab("mail"); patch((r) => ({ ...r, focus: "mail", caption: "Everyone gets their rota by email, calendar link included.", mail: [{ id: "m1", subject: `Your rota for the week of ${fmtWeekOf(weekStart)}`, at: now(), intro: `Hi ${first}, here are your shifts for the week.`, rows: [{ day: "Mon 14 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Tue 15 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Wed 16 Dec", time: "17:00–23:00", area: "Bar" }, { day: "Fri 18 Dec", time: "17:00–23:00", area: "Bar" }], links: true, fresh: true }] })); });
    at(11220, () => { setTab("wa"); patch((r) => ({ ...r, focus: null, caption: `Now you try. You are ${first}.` })); });
    at(12012, () => setReplay(null));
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
    if (which === "wa") setWaOk(false);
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
    const tgt = quote?.shiftId ?? null;
    setWaDraft("");
    setQuote(null);
    if (/^\s*(no|no thanks|nah)\s*[.!]?\s*$/i.test(text)) {
      setWaOk(true);
      setWaHint("No problem. It stays open for someone else.");
      return;
    }
    setWaOk(false);
    void run("wa", routeGroup(text, personId, shifts, messages, tgt));
  }

  async function tryDemo() {
    stop();
    setHelper(true);
    setTab("wa");
    if (!shifts.some((x) => x.status === "open")) await onReset();
    setDemoReq((n) => n + 1);
  }
  function clearUi() {
    setWaHint(null);
    setImHint(null);
    setQuote(null);
  }

  const scale = (k: Tab) => (replay?.focus ? (replay.focus === k ? "scale-[1.04] opacity-100 z-10" : "scale-100 opacity-60") : "");
  const show = (k: Tab) => (tab === k ? "flex" : "hidden") + " lg:flex";
  const memberNames = ["Covered", ...staff.slice(0, 4).map((s) => firstName(s.name))].join(", ") + ", ...";
  void DAY_NAMES;

  const lk = "cursor-pointer underline-offset-4 hover:text-foreground hover:underline";
  return (
    <section id="demo" className="relative mx-auto flex h-full w-full max-w-[1100px] flex-col px-4 pt-2 sm:px-6" onClickCapture={() => playing && stop()}>
      <div className="mb-3 flex justify-center gap-4 text-sm lg:hidden">
        {([["mail", "Email"], ["wa", "WhatsApp"], ["im", "Text"]] as const).map(([k, l]) => (
          <a key={k} role="button" tabIndex={0} onClick={() => setTab(k)} className={`cursor-pointer ${tab === k ? "font-semibold text-foreground underline underline-offset-4" : "text-muted"}`}>{l}</a>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center gap-6">
        <div className={`${show("mail")} justify-center ${scale("mail")}`}>
          <Phone caption="Email" statusBg="#0f6cbd" light><Mail items={showMail} links={links} initial={me.name[0]} /></Phone>
        </div>
        <div className={`${show("wa")} relative z-[5] justify-center ${scale("wa")}`}>
          <Phone caption="WhatsApp" statusBg="#f6f6f6">
            <WhatsApp title="The Anchor staff" subtitle={memberNames} msgs={showWa} draft={waDraft} setDraft={setWaDraft} onSend={sendWa} hint={waHint} hintOk={waOk} inputRef={waInput} quote={quote} setQuote={setQuote} readOnly={playing} busy={busy === "wa"} focusId={target?.id} focusReq={demoReq} />
          </Phone>
        </div>
        <div className={`${show("im")} justify-center ${scale("im")}`}>
          <Phone caption="Text" statusBg="#f6f6f6">
            <Messages msgs={showIm} draft={playing ? replay.imDraft : imDraft} setDraft={setImDraft} onSend={sendIm} hint={imHint} inputRef={imInput} typing={playing ? replay.typing : busy === "im"} readOnly={playing} />
          </Phone>
        </div>
      </div>

      <div className="flex min-h-[84px] shrink-0 flex-col items-center justify-center gap-1.5 pb-1 pt-1 text-sm text-muted">
        {playing ? (
          <p className="text-[15px]">
            <span className="text-foreground">{replay.caption}</span>
            <a role="button" tabIndex={0} className={`ml-3 ${lk}`} onClick={(e) => { e.stopPropagation(); stop(); }}>Skip</a>
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <label className="text-[13px]">
                You are{" "}
                <select value={personId} onChange={(e) => { setPersonId(e.target.value); clearUi(); }} className="cursor-pointer appearance-none bg-transparent text-foreground outline-none">
                  {staff.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>{" "}
                <span aria-hidden>▾</span>
              </label>
              <button type="button" onClick={() => void tryDemo()} className="rounded-full bg-accent px-6 py-2.5 text-[15px] font-semibold text-black transition hover:brightness-95">Try the live demo</button>
              <span className="flex gap-3 text-[13px]">
                <a role="button" tabIndex={0} className={lk} onClick={(e) => { e.stopPropagation(); setHelper(false); play(); }}>Replay</a>
                {!isPrivate && <a role="button" tabIndex={0} className={lk} onClick={(e) => { e.stopPropagation(); stop(); clearUi(); void onReset(); }}>{resetting ? "Resetting..." : "Reset"}</a>}
              </span>
            </div>
            {helper && <p className="text-[12px]">Reply &quot;yes&quot;, &quot;no thanks&quot;, &quot;when?&quot; or &quot;I can do half&quot;.</p>}
          </>
        )}
      </div>
    </section>
  );
}
