"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { Workspace } from "@/components/Workspace";
import { AuthModal } from "@/components/AuthModal";
import { GithubIcon } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { Hero, HowItWorks } from "@/components/Landing";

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
        let { data, error } = await supabase.rpc("create_my_team", { p_name: "My team" });
        if (error && active) ({ data, error } = await supabase.rpc("create_my_team", { p_name: "My team" }));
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
    const { error } = await supabase.rpc("reset_demo");
    if (error) setTeamErr(error.message);
    await refetchRef.current();
    setResetting(false);
  }

  function tryIt() {
    document.getElementById("demo")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => document.getElementById("composer-input")?.focus({ preventScroll: true }), 500);
  }

  const pill = "rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold transition hover:bg-wash active:scale-[0.97] disabled:opacity-50";
  const dark = "rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark active:scale-[0.97] disabled:opacity-50";

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-line bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <span className={`hidden rounded-full border px-3 py-1 text-xs font-semibold sm:inline ${isPrivate ? "border-brand bg-brand-soft text-brand-dark" : "border-accent text-brand-dark"}`}>
              {isPrivate ? "Private team" : "Sample data"}
            </span>
            {!isPrivate && (
              <button type="button" onClick={() => void reset()} disabled={resetting || !teamId} className={pill}>
                {resetting ? "Resetting..." : "Reset demo"}
              </button>
            )}
            {user ? (
              <>
                <span className="hidden max-w-[160px] truncate text-sm text-muted md:inline">{user.email}</span>
                <button type="button" onClick={() => void supabase.auth.signOut()} className={dark}>Sign out</button>
              </>
            ) : (
              <button type="button" onClick={() => setShowAuth(true)} className={dark}>Sign in</button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Hero onTry={tryIt} />
        <HowItWorks />
        {teamErr ? (
          <div className="mx-auto my-16 max-w-[1200px] px-4 sm:px-6">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
              <p className="font-semibold">Couldn&apos;t reach the sample team.</p>
              <p className="mt-1">{teamErr}</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-3 rounded-xl bg-red-600 px-3.5 py-2 font-semibold text-white transition hover:bg-red-700 active:scale-[0.97]">Reload</button>
            </div>
          </div>
        ) : teamId ? (
          <Workspace key={teamId} teamId={teamId} registerRefetch={(fn) => { refetchRef.current = fn; }} />
        ) : (
          <section id="demo" className="mx-auto grid max-w-[1200px] gap-6 px-4 py-16 sm:px-6 lg:grid-cols-[3fr_2fr]">
            <div className="skeleton h-[520px] rounded-3xl" />
            <div className="skeleton h-[520px] rounded-3xl" />
          </section>
        )}
      </main>

      <footer className="border-t border-line bg-wash">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-10 text-sm leading-relaxed text-muted sm:px-6">
          <Logo />
          <p className="max-w-3xl">
            Sample team, invented names. In this demo the WhatsApp, iMessage, email and text channels are simulated in the page. The rota engine, database, live updates and calendar feed are real, running on Supabase (Auth, Postgres with row level security, Realtime, Storage).
          </p>
          <a href="https://github.com/dayyansheikh/covered-rota" target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1.5 font-semibold text-foreground transition hover:text-brand">
            <GithubIcon /> GitHub
          </a>
        </div>
      </footer>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}
