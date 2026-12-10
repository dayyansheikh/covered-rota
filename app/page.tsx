"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { Workspace } from "@/components/Workspace";
import { AuthModal } from "@/components/AuthModal";
import { ArrowIcon, GithubIcon } from "@/components/icons";

const STEPS = [
  "Staff reply in their own words",
  "Covered builds the rota and fills gaps",
  "Everyone's calendar stays live",
];

export default function Home() {
  const { user, ready } = useAuth();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [teamErr, setTeamErr] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [resetting, setResetting] = useState(false);
  const refetchRef = useRef<() => Promise<void>>(async () => {});
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    (async () => {
      setTeamErr(null);
      if (userId) {
        const { data, error } = await supabase.rpc("create_my_team", { p_name: "My team" });
        if (!active) return;
        if (!error && data) {
          setTeamId(data as string);
          setIsPrivate(true);
          setShowAuth(false);
          return;
        }
      }
      const { data, error } = await supabase.from("teams").select("id").eq("is_demo", true).limit(1).maybeSingle();
      if (!active) return;
      if (error || !data) {
        setTeamErr(error?.message ?? "The sample team is missing.");
        return;
      }
      setTeamId(data.id as string);
      setIsPrivate(false);
    })();
    return () => {
      active = false;
    };
  }, [ready, userId]);

  async function reset() {
    setResetting(true);
    await supabase.rpc("reset_demo");
    await refetchRef.current();
    setResetting(false);
  }

  function tryIt() {
    document.getElementById("demo")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => document.getElementById("composer-input")?.focus({ preventScroll: true }), 500);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h13" /><path d="m17 11 2 2 3-4" /></svg>
              </span>
              <span className="text-lg font-semibold tracking-tight">Covered</span>
            </div>
            <span className={`hidden rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline ${isPrivate ? "bg-brand-soft text-brand" : "bg-amber-100 text-amber-800"}`}>
              {isPrivate ? "Private team" : "Sample data"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!isPrivate && (
              <button type="button" onClick={() => void reset()} disabled={resetting || !teamId} className="rounded-xl border border-line bg-white px-3 py-1.5 text-sm font-semibold transition hover:bg-zinc-50 active:scale-[0.97] disabled:opacity-50">
                {resetting ? "Resetting..." : "Reset demo"}
              </button>
            )}
            {user ? (
              <>
                <span className="hidden max-w-[160px] truncate text-sm text-zinc-600 md:inline">{user.email}</span>
                <button type="button" onClick={() => void supabase.auth.signOut()} className="rounded-xl bg-foreground px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-700 active:scale-[0.97]">
                  Sign out
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setShowAuth(true)} className="rounded-xl bg-foreground px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-700 active:scale-[0.97]">
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-12 sm:px-6">
        <section className="py-6 sm:py-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="max-w-3xl text-3xl font-semibold leading-[1.08] tracking-tight sm:text-[2.6rem]">
                Ask for availability once. The rota builds itself.
              </h1>
              <p className="mt-3 max-w-2xl text-base text-zinc-600">
                For zero-hours teams. Staff reply on WhatsApp, iMessage, email, text or voice note, in their own words. Covered builds the rota, fills the gaps and keeps everyone&apos;s calendar up to date.
              </p>
            </div>
            <button type="button" onClick={tryIt} className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-dark active:scale-[0.97] lg:self-end">
              Try it: reply as Noah <ArrowIcon />
            </button>
          </div>
          <ol className="mt-5 grid gap-2.5 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 text-sm font-medium shadow-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </section>

        {teamErr ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            <p className="font-semibold">Couldn&apos;t reach the sample team.</p>
            <p className="mt-1">{teamErr}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-xl bg-red-600 px-3.5 py-2 font-semibold text-white transition hover:bg-red-700 active:scale-[0.97]">Reload</button>
          </div>
        ) : teamId ? (
          <Workspace key={teamId} teamId={teamId} registerRefetch={(fn) => { refetchRef.current = fn; }} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <div className="skeleton h-[520px] rounded-2xl" />
            <div className="skeleton h-[520px] rounded-2xl" />
          </div>
        )}
      </main>

      <footer className="border-t border-line bg-white/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs leading-relaxed text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="max-w-3xl">
            Sample team, invented names. In this demo the WhatsApp, iMessage, email and text channels are simulated in the page. The rota engine, database, live updates and calendar feed are real, running on Supabase (Auth, Postgres with row level security, Realtime, Storage).
          </p>
          <a href="https://github.com/dayyansheikh/covered-rota" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-foreground transition hover:text-brand">
            <GithubIcon /> GitHub
          </a>
        </div>
      </footer>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}
