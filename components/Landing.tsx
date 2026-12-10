import type { ReactNode } from "react";
import { Reveal } from "./Reveal";
import { ArrowIcon, CalendarIcon, CheckIcon } from "./icons";

const BTN_PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-accent/30 transition hover:bg-brand-dark active:scale-[0.97] disabled:opacity-50";
const BTN_SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-white px-6 py-3.5 text-base font-semibold text-foreground transition hover:bg-wash active:scale-[0.97] disabled:opacity-50";

function Vignette() {
  const bars = [0.3, 0.8, 0.5, 1, 0.6, 0.9, 0.4, 0.7, 0.35, 0.85, 0.55];
  const chips = ["Mon", "Tue", "Wed", "Fri", "Sat"];
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      <div className="absolute -inset-10 -z-10 rounded-full bg-[radial-gradient(circle,rgba(62,207,142,0.35),transparent_65%)]" />
      <div className="flex flex-col items-stretch gap-0">
        <div className="space-y-2.5">
          <div className="vg-pop ml-0 w-fit max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-white px-4 py-2.5 text-sm font-medium shadow-sm" style={{ animationDelay: "0s" }}>
            Fri + Sat nights from 6
          </div>
          <div className="vg-pop ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm font-medium text-[#0b1f17] shadow-sm" style={{ animationDelay: "0.8s" }}>
            Mon to Wed evenings
          </div>
          <div className="vg-pop flex w-fit items-center gap-2.5 rounded-full border border-line bg-white px-4 py-2.5 shadow-sm" style={{ animationDelay: "1.6s" }}>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-white">
              <svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z" fill="currentColor" /></svg>
            </span>
            <span className="flex h-5 items-center gap-[3px]">
              {bars.map((h, i) => (
                <span key={i} className="vg-bar block w-[3px] rounded-full bg-brand" style={{ height: `${h * 100}%`, animationDelay: `${i * 0.09}s` }} />
              ))}
            </span>
            <span className="text-xs text-muted">0:07</span>
          </div>
        </div>
        <div className="vg-flow mx-auto h-12 w-[2px]" />
        <div className="rounded-3xl border border-line bg-white p-4 shadow-[0_20px_50px_-20px_rgba(15,122,82,0.35)]">
          <div className="mb-3 flex items-center justify-between text-xs font-semibold text-muted">
            <span>This week</span>
            <span className="flex items-center gap-1.5 text-brand"><span className="live-dot h-2 w-2 rounded-full bg-accent" /> Live</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {chips.map((c, i) => (
              <span key={c} className="vg-tick inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-semibold" style={{ animationDelay: `${i * 0.5}s` }}>
                <CheckIcon /> {c}
              </span>
            ))}
          </div>
        </div>
        <div className="vg-flow mx-auto h-8 w-[2px]" />
        <div className="mx-auto flex w-44 items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><CalendarIcon /></span>
          <span className="vg-event rounded-lg bg-accent/30 px-2 py-1 text-xs font-semibold text-[#065f46]">Bar 18:00</span>
        </div>
      </div>
    </div>
  );
}

export function Hero({ onTry }: { onTry: () => void }) {
  return (
    <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top_right,#f3fbf7,transparent_60%)]">
      <div className="mx-auto grid min-h-[min(88vh,820px)] max-w-[1200px] items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:py-24">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-foreground shadow-sm">
            <span className="live-dot h-2 w-2 rounded-full bg-accent" />
            Built on Supabase · live demo below
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.75rem]">
            Ask for availability once. The rota builds itself.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Your team replies in their own words, on any channel. Covered fills the rota, hands out the gaps and keeps every calendar current.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={onTry} className={BTN_PRIMARY}>
              Try the live demo <ArrowIcon />
            </button>
            <a href="#how" className={BTN_SECONDARY}>See how it works</a>
          </div>
        </div>
        <Vignette />
      </div>
    </section>
  );
}

function Card({ n, title, copy, children, delay }: { n: number; title: string; copy: string; children: ReactNode; delay: number }) {
  return (
    <Reveal delay={delay} className="h-full">
      <div className="flex h-full flex-col rounded-3xl border border-line bg-white p-6 shadow-[0_20px_40px_-24px_rgba(15,122,82,0.3)] sm:p-8">
        <div className="mb-6 flex min-h-[132px] items-center justify-center rounded-2xl bg-wash p-4">{children}</div>
        <h3 className="text-xl font-semibold tracking-tight">{n}. {title}</h3>
        <p className="mt-2 leading-relaxed text-muted">{copy}</p>
      </div>
    </Reveal>
  );
}

const pillCls = "inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm";

export function HowItWorks() {
  const channels = ["WhatsApp", "iMessage", "Email", "Text", "Voice note"];
  return (
    <section id="how" className="scroll-mt-20 bg-wash py-16 sm:py-24">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <Reveal>
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Three steps. No spreadsheets.</h2>
        </Reveal>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <Card n={1} title="Everyone replies their way" copy="Staff answer in their own words, on the channel they already use. Voice notes work too." delay={0}>
            <div className="flex flex-wrap justify-center gap-2">
              {channels.map((c) => (
                <span key={c} className={pillCls}>
                  <span className="h-2 w-2 rounded-full bg-accent" /> {c}
                </span>
              ))}
            </div>
          </Card>
          <Card n={2} title="Covered builds the rota" copy="Fair shares, no clashes. Gaps are broadcast, the first yes wins, and a shift can be split in half." delay={100}>
            <div className="grid w-full max-w-[220px] grid-cols-4 gap-1.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <span key={i} className={`h-6 rounded-md ${[0, 2, 3, 5, 6, 9, 10].includes(i) ? "bg-accent" : i === 7 ? "border-2 border-dashed border-amber-400 bg-amber-50" : "bg-white border border-line"}`} />
              ))}
            </div>
          </Card>
          <Card n={3} title="Calendars stay live" copy="One subscription link for Apple, Google and Outlook. It updates itself whenever the rota changes." delay={200}>
            <div className="flex flex-col items-center gap-3">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand shadow-sm"><CalendarIcon /></span>
              <div className="flex gap-2">
                {["Apple", "Google", "Outlook"].map((c) => <span key={c} className={pillCls}>{c}</span>)}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
