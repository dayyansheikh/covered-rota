"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { Workspace } from "@/components/Workspace";
import { AuthModal } from "@/components/AuthModal";
import { Logo } from "@/components/Logo";
import { IntroFilm } from "@/components/IntroFilm";

export default function Home() {
  const { user, ready } = useAuth();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [teamErr, setTeamErr] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [tab, setTab] = useState<"demo" | "calendar" | "manager">("demo");
  const refetchRef = useRef<() => Promise<void>>(async () => {});
  const userId = user?.id ?? null;
  const registerRefetch = useCallback((fn: () => Promise<void>) => {
    refetchRef.current = fn;
  }, []);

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

  const link = "cursor-pointer text-sm text-muted underline-offset-4 hover:text-foreground hover:underline";

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip lg:h-dvh lg:overflow-hidden">
      <div className="absolute right-5 top-4 z-10 flex gap-3">
        {user ? (
          <>
            <span className="max-w-[200px] truncate text-sm text-muted">{user.email}</span>
            <a role="button" tabIndex={0} className={link} onClick={() => void supabase.auth.signOut()}>Sign out</a>
          </>
        ) : (
          <a role="button" tabIndex={0} className={link} onClick={() => setShowAuth(true)}>Manager sign in</a>
        )}
      </div>

      <header className="flex shrink-0 flex-col items-center px-4 pb-2 pt-[clamp(1rem,4dvh,2.5rem)] text-center">
        <h1><Logo size="xl" /></h1>
        <p className="mt-2 text-base text-muted sm:text-lg">Ask for availability once. The rota builds itself.</p>
        <nav className="mt-3 flex gap-6 text-[15px]">
          {([["demo", "Demo"], ["calendar", "Calendar"], ["manager", "Manager"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={`border-b-2 pb-1 ${tab === k ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground"}`}>{l}</button>
          ))}
        </nav>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        {teamErr ? (
          <p className="py-24 text-center text-sm text-red-600">Could not reach the sample team. {teamErr}</p>
        ) : teamId ? (
          <Workspace key={teamId} teamId={teamId} isPrivate={isPrivate} registerRefetch={registerRefetch} tab={tab} />
        ) : (
          <p className="py-24 text-center text-sm text-muted">Loading...</p>
        )}
      </main>

      <footer className="shrink-0 px-4 py-2 text-center text-[10.5px] leading-snug text-muted">
        Sample team, invented names. The three phones are simulations inside this page; the rota engine, database, live updates and calendar feed are real, on Supabase.{" "}
        <a href="https://github.com/dayyansheikh/covered-rota" target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">GitHub</a>
      </footer>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
      <IntroFilm />
    </div>
  );
}
