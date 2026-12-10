"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Staff } from "@/lib/types";
import type { Proposal } from "@/lib/useTeamData";
import { supabase } from "@/lib/supabase";
import { routePrivate } from "@/lib/routeReply";
import { parseAvailability } from "@/lib/parseAvailability";
import { dayIndex, fmtLongDay, fmtRange, fmtWeekOf, firstName } from "@/lib/format";
import type { Bubble, MailItem, XMessage, XShift } from "./stage-types";
import { WhatsApp } from "./WhatsApp";
import { Phone } from "./Phone";
import { Messages } from "./Messages";
import { Mail, type CalLinks } from "./Mail";
import { AppleCalendar } from "./AppleCalendar";

export type Mode = "example" | "live";
const noop = () => {};

export function Stage({
  teamId, weekStart, staff, shifts, messages, proposals, personId, links, httpsUrl, refetch, mode, setMode,
}: {
  teamId: string;
  weekStart: string;
  staff: Staff[];
  shifts: XShift[];
  messages: XMessage[];
  proposals: Proposal[];
  personId: string;
  links: CalLinks | null;
  httpsUrl: string;
  refetch: () => Promise<void>;
  mode: Mode;
  setMode: (m: Mode) => void;
}) {
  const me = staff.find((s) => s.id === personId)!;
  const byId = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const [sheet, setSheet] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const waInput = useRef<HTMLInputElement>(null);
  const liveInput = useRef<HTMLInputElement>(null);
  const imInput = useRef<HTMLInputElement>(null);
  const live = mode === "live";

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
        return { id: m.id, mine: !covered && m.staff_id === personId, sender, body: m.body, at: m.created_at, note, dim };
      });
  }, [messages, shifts, byId, personId]);

  const privateMsgs = useMemo(
    () => messages.filter((m) => m.private === true && m.staff_id === personId).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [messages, personId],
  );
  const chat: Bubble[] = useMemo(
    () => privateMsgs.map((m) => ({ id: m.id, mine: m.direction === "in", sender: "Covered", body: m.body, at: m.created_at })),
    [privateMsgs],
  );
  const im: Bubble[] = useMemo(() => {
    if (chat.length) return chat;
    return [{ id: "seed-im", mine: false, sender: "Covered", body: `Hi ${firstName(me.name)}, what is your availability for the week of ${fmtWeekOf(weekStart)}? Reply with days and times.`, at: new Date().toISOString() }];
  }, [chat, me.name, weekStart]);

  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const offered = useMemo(() => {
    const wk = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long" });
    return shifts
      .filter((s) => s.status === "offered" && s.offered_to === personId)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((s) => {
        const name = wk.format(new Date(s.starts_at));
        return { id: s.id, name, day: Math.max(0, dayNames.indexOf(name)) };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shifts, personId]);
  const offer = useMemo(() => {
    if (!offered.length) return null;
    const offers = privateMsgs.filter((m) => m.kind === "offer");
    const m = offers[offers.length - 1];
    if (!m) return null;
    const options = offered.length === 1
      ? [{ label: "Yes", days: [offered[0].day] }, { label: "No", days: [] as number[] }]
      : [...offered.map((o) => ({ label: o.name, days: [o.day] })), { label: offered.length === 2 ? "Both" : "All", days: offered.map((o) => o.day) }];
    return { id: m.id, single: offered.length === 1 ? offered[0].id : null, options };
  }, [offered, privateMsgs]);
  const subscribeMsgId = useMemo(() => {
    const m = [...privateMsgs].reverse().find((x) => x.direction === "out" && x.kind === "change_notice" && /subscribed/i.test(x.body));
    return m?.id ?? null;
  }, [privateMsgs]);

  const mail: MailItem[] = useMemo(() => {
    const mineRows = shifts
      .filter((s) => s.staff_id === personId)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((s) => ({ day: fmtLongDay(s.starts_at), time: fmtRange(s.starts_at, s.ends_at), area: s.area }));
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
  void dayIndex;

  // ---------- live flow ----------
  async function startLive() {
    setMode("live");
    setHint(null);
    await supabase.rpc("start_demo_offer", { p_team: teamId });
    await refetch();
  }
  function backToExample() {
    setMode("example");
    setSheet(false);
    setHint(null);
  }
  const startRef = useRef(startLive);
  useEffect(() => {
    startRef.current = startLive;
  });
  useEffect(() => {
    if (mode !== "example") return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 30) void startRef.current();
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [mode]);

  async function answerDays(days: number[], body: string) {
    setHint(null);
    setBusy(true);
    const { error } = await supabase.rpc("answer_offers", { p_staff: personId, p_days: days, p_body: body, p_channel: "whatsapp" });
    if (error) setHint(error.message);
    await refetch();
    setBusy(false);
  }
  async function answerSingle(yes: boolean) {
    if (!offer?.single) return;
    setHint(null);
    setBusy(true);
    const { error } = await supabase.rpc("respond_offer", { p_shift: offer.single, p_staff: personId, p_yes: yes, p_body: yes ? "Yes" : "No", p_channel: "whatsapp" });
    if (error) setHint(error.message);
    await refetch();
    setBusy(false);
  }
  async function sendChat(text: string) {
    setHint(null);
    if (offered.length) {
      let days: number[] = [];
      if (/\b(both|all|either|yes|yeah|yep|sure|ok|okay)\b/i.test(text)) days = offered.map((o) => o.day);
      else if (/^\s*(no|nope|nah|neither|none|can'?t)\b/i.test(text)) days = [];
      else {
        const set = new Set<number>(parseAvailability(text).slots.map((x) => x.day));
        dayNames.forEach((n, i) => { if (new RegExp(`\\b${n.slice(0, 3)}(${n.slice(3)})?\\b`, "i").test(text)) set.add(i); });
        days = [...set];
        if (!days.length) return setHint("Reply Monday, Tuesday or both.");
      }
      return void answerDays(days, text);
    }
    const action = routePrivate(text, personId, shifts, proposals);
    if ("hint" in action) return setHint(action.hint);
    setBusy(true);
    const { error } = await supabase.rpc(action.name, action.args);
    if (error) setHint(error.message);
    await refetch();
    setBusy(false);
  }
  function choose(url?: string) {
    if (url) window.open(url, "_blank", "noopener");
    setSheet(false);
  }

  const memberNames = ["Covered", ...staff.slice(0, 4).map((s) => firstName(s.name))].join(", ") + ", ...";
  const slot = "shrink-0 transition-all duration-500 ease-in-out";
  const hideSide = (dir: string) => (live ? `max-w-0 overflow-hidden px-0 opacity-0 pointer-events-none ${dir}` : "max-w-[420px] px-9 opacity-100");
  const ro = "pointer-events-none";

  return (
    <section id="demo" className="relative mx-auto flex h-full w-full max-w-[1500px] flex-col px-4 pt-2 sm:px-6">
      {live && (
        <a role="button" tabIndex={0} onClick={backToExample} onKeyDown={(e) => e.key === "Enter" && backToExample()} className="absolute left-4 top-1 z-10 cursor-pointer text-sm text-muted underline-offset-4 hover:text-foreground hover:underline sm:left-6">Back</a>
      )}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center lg:flex-row">
        <div className={`${slot} hidden lg:flex ${hideSide("-translate-x-[120px]")}`} aria-hidden={live}>
          <div className={ro}><Phone caption="Email" statusBg="#0f6cbd" light><Mail items={mail} links={links} initial={me.name[0]} /></Phone></div>
        </div>

        <div className={`${slot} relative z-[5] flex ${live ? "order-last " : ""}${live ? "px-4 lg:px-8" : "px-0 lg:px-9"}`}>
          {live ? (
            <Phone caption="" statusBg="#f6f6f6">
              <WhatsApp contact title="Covered" subtitle="online" msgs={chat} draft="" setDraft={noop} onSend={(t) => void sendChat(t)} hint={hint} inputRef={liveInput} quote={null} setQuote={noop} readOnly={false} busy={busy} typing={busy} focusReq={0} actions={offer ? { id: offer.id, options: offer.options.map((o) => o.label), onPick: (i) => (offer.single ? void answerSingle(i === 0) : void answerDays(offer.options[i].days, offer.options[i].label)) } : null} link={subscribeMsgId ? { id: subscribeMsgId, label: "Subscribe to my calendar", onClick: () => setSheet(true) } : null} />
            </Phone>
          ) : (
            <div className={ro}>
              <Phone caption="WhatsApp" statusBg="#f6f6f6">
                <WhatsApp title="The Anchor staff" subtitle={memberNames} msgs={wa} draft="" setDraft={noop} onSend={noop} hint={null} inputRef={waInput} quote={null} setQuote={noop} readOnly busy={false} focusReq={0} />
              </Phone>
            </div>
          )}
        </div>

        <div className={`${slot} relative z-[5] flex ${live ? "px-4 lg:px-8" : "px-0 lg:px-9"}`}>
          {live ? (
            <Phone caption="" statusBg="#f6f6f6">
              <WhatsApp contact title="Covered" subtitle="online" msgs={chat} draft="" setDraft={noop} onSend={(t) => void sendChat(t)} hint={hint} inputRef={liveInput} quote={null} setQuote={noop} readOnly={false} busy={busy} typing={busy} focusReq={0} actions={offer ? { id: offer.id, options: offer.options.map((o) => o.label), onPick: (i) => (offer.single ? void answerSingle(i === 0) : void answerDays(offer.options[i].days, offer.options[i].label)) } : null} link={subscribeMsgId ? { id: subscribeMsgId, label: "Subscribe to my calendar", onClick: () => setSheet(true) } : null} />
            </Phone>
          ) : (
            <div className={ro}>
              <Phone caption="WhatsApp" statusBg="#f6f6f6">
                <WhatsApp title="The Anchor staff" subtitle={memberNames} msgs={wa} draft="" setDraft={noop} onSend={noop} hint={null} inputRef={waInput} quote={null} setQuote={noop} readOnly busy={false} focusReq={0} />
              </Phone>
            </div>
          )}
        </div>

        <div className={`${slot} hidden lg:flex ${hideSide("translate-x-[120px]")}`} aria-hidden={live}>
          <div className={ro}><Phone caption="Text" statusBg="#f6f6f6"><Messages msgs={im} draft="" setDraft={noop} onSend={noop} hint={null} inputRef={imInput} typing={false} readOnly /></Phone></div>
        </div>

        <div className={`relative min-w-0 grow transition-all duration-500 ease-in-out ${live ? "max-h-[1400px] max-w-[1100px] opacity-100 lg:self-stretch" : "pointer-events-none max-h-0 max-w-0 translate-x-10 overflow-hidden opacity-0"}`}>
          {live && (
            <>
              <div className="h-full overflow-x-auto lg:overflow-visible lg:pr-0">
                <AppleCalendar shifts={shifts} staff={staff} personId={personId} weekStart={weekStart} links={links} httpsUrl={httpsUrl} />
              </div>
              {sheet && (
                <div className="fixed inset-0 z-30 flex items-center justify-center bg-white/70 backdrop-blur-[2px] lg:absolute">
                  <div role="dialog" aria-label="Subscribe to this calendar" className="bubble-in w-[min(340px,90vw)] rounded-2xl bg-white p-6 text-center shadow-[0_12px_40px_rgba(0,0,0,.16)] ring-1 ring-black/5">
                    <h2 className="text-xl font-semibold text-foreground">Subscribe to this calendar</h2>
                    <p className="mt-1 text-sm text-muted">It updates itself whenever the rota changes. Tip: set your calendar&apos;s auto-refresh to every 5 minutes to see changes quickly.</p>
                    <div className="mt-5 flex flex-col gap-2.5">
                      {([["Apple Calendar", links?.apple], ["Google Calendar", links?.google], ["Outlook", links?.outlook]] as const).map(([n, u]) => (
                        <button key={n} type="button" onClick={() => choose(u)} className="cursor-pointer rounded-xl border border-black/10 py-3 text-[16px] font-medium text-foreground transition hover:bg-black/[0.04]">{n}</button>
                      ))}
                    </div>
                    <a role="button" tabIndex={0} onClick={() => choose()} onKeyDown={(e) => e.key === "Enter" && choose()} className="mt-4 inline-block cursor-pointer text-sm text-muted underline-offset-4 hover:text-foreground hover:underline">Close</a>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className={`${slot} hidden lg:flex ${hideSide("translate-x-[120px]")}`} aria-hidden={live}>
          <div className={ro}><Phone caption="Text" statusBg="#f6f6f6"><Messages msgs={im} draft="" setDraft={noop} onSend={noop} hint={null} inputRef={imInput} typing={false} readOnly /></Phone></div>
        </div>

      </div>

      <div className={`flex shrink-0 items-center justify-center overflow-hidden transition-all duration-500 ${live ? "h-0 opacity-0" : "h-[72px] opacity-100"}`}>
        <button type="button" tabIndex={live ? -1 : 0} onClick={() => void startLive()} className="cursor-pointer rounded-full bg-accent px-7 py-2.5 text-[15px] font-semibold text-black transition hover:brightness-95">Try it live</button>
      </div>
    </section>
  );
}
