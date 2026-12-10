"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { Workspace } from "@/components/Workspace";
import { AuthModal } from "@/components/AuthModal";
import { Logo } from "@/components/Logo";
import type { Mode } from "@/components/Stage";

let anonAttempt: Promise<boolean> | null = null;
function ensureAnonymous(): Promise<boolean> {
  if (!anonAttempt) {
    anonAttempt = (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        if (sess.session) return true;
        const { data, error } = await supabase.auth.signInAnonymously();
        return !error && !!data?.session;
      } catch {
        return false;
      }
    })();
  }
  return anonAttempt;
}

export default function Home() {
  const { user, ready } = useAuth();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [teamErr, setTeamErr] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [mode, setMode] = useState<Mode>("example");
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
      if (!userId) {
        const signedIn = await ensureAnonymous();
        if (!active) return;
        if (signedIn) return; // auth state change re-runs this effect with the new user
      }
      if (userId) {
        let { data, error } = await supabase.rpc("create_my_team", { p_name: "My team" });
        if (error && active) ({ data, error } = await supabase.rpc("create_my_team", { p_name: "My team" }));
        if (!active) return;
        if (!error && data) {
          setTeamId(data as string);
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
    })();
    return () => {
      active = false;
    };
  }, [ready, userId]);

  const link = "cursor-pointer text-sm text-muted underline-offset-4 hover:text-foreground hover:underline";

  return (
    <div className="relative overflow-x-clip lg:h-[200dvh]">
    <div className="relative flex min-h-dvh flex-col lg:sticky lg:top-0 lg:h-dvh lg:overflow-hidden">
      <div className="absolute right-5 top-4 z-10 flex gap-3">
        {user && !user.is_anonymous ? (
          <>
            <span className="max-w-[200px] truncate text-sm text-muted">{user.email}</span>
            <a role="button" tabIndex={0} className={link} onClick={() => void supabase.auth.signOut()}>Sign out</a>
          </>
        ) : (
          <a role="button" tabIndex={0} className={link} onClick={() => setShowAuth(true)}>Sign in</a>
        )}
      </div>

      <header className="flex shrink-0 flex-col items-center px-4 pb-2 pt-[clamp(1rem,4dvh,2.5rem)] text-center">
        <h1><Logo size="xl" small={mode === "live"} /></h1>
        <p className={`overflow-hidden text-base text-muted transition-all duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-lg ${mode === "live" ? "mt-0 max-h-0 opacity-0" : "mt-2 max-h-16 opacity-100"}`}>Ask for availability once. The rota builds itself and updates everyone&apos;s calendar.</p>
        <p className={`overflow-hidden text-[13px] leading-snug text-muted transition-all duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${mode === "live" ? "mt-1 max-h-6 opacity-100" : "mt-0 max-h-0 opacity-0"}`}>Covered messages you a shift. You reply. Your calendar updates itself.</p>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        {teamErr ? (
          <p className="py-24 text-center text-sm text-red-600">Could not reach the sample team. {teamErr}</p>
        ) : teamId ? (
          <Workspace key={teamId} teamId={teamId} registerRefetch={registerRefetch} mode={mode} setMode={setMode} />
        ) : (
          <p className="py-24 text-center text-sm text-muted">Loading...</p>
        )}
      </main>

      <footer className="shrink-0 px-4 py-2 text-center text-[10.5px] leading-snug text-muted">
        Built at <a href="https://supabase.com" target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">Supabase</a> × <a href="https://devin.ai" target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">Devin</a> Builder Day London · Sample data, simulated phones, real rota and calendar feed · <a href="https://github.com/dayyansheikh/covered-rota" target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">GitHub</a>
      </footer>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
    </div>
  );
}
