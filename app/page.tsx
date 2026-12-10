"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/useAuth";
import { Workspace } from "@/components/Workspace";
import { AuthModal } from "@/components/AuthModal";
import { Logo } from "@/components/Logo";

export default function Home() {
  const { user, ready } = useAuth();
  const [teamId, setTeamId] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [teamErr, setTeamErr] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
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
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <div className="flex justify-end gap-3 px-5 pt-4">
        {user ? (
          <>
            <span className="max-w-[200px] truncate text-sm text-muted">{user.email}</span>
            <a role="button" tabIndex={0} className={link} onClick={() => void supabase.auth.signOut()}>Sign out</a>
          </>
        ) : (
          <a role="button" tabIndex={0} className={link} onClick={() => setShowAuth(true)}>Manager sign in</a>
        )}
      </div>

      <header className="flex h-[150px] flex-col items-center justify-center px-4 text-center">
        <h1><Logo size="xl" /></h1>
        <p className="mt-3 text-base text-muted sm:text-lg">Ask for availability once. The rota builds itself.</p>
      </header>

      <main className="flex-1">
        {teamErr ? (
          <p className="py-24 text-center text-sm text-red-600">Could not reach the sample team. {teamErr}</p>
        ) : teamId ? (
          <Workspace key={teamId} teamId={teamId} isPrivate={isPrivate} registerRefetch={registerRefetch} />
        ) : (
          <p className="py-24 text-center text-sm text-muted">Loading...</p>
        )}
      </main>

      <footer className="mx-auto max-w-2xl px-4 pb-10 pt-6 text-center text-xs leading-relaxed text-muted">
        <p>Sample team with invented names. The WhatsApp, Messages and Mail screens are simulations inside this page; nothing is sent to real phones yet. The rota engine, database, live updates and calendar feed are real and run on Supabase (Auth, Postgres with row level security, Realtime, Storage).</p>
        <a href="https://github.com/dayyansheikh/covered-rota" target="_blank" rel="noreferrer" className="mt-2 inline-block underline-offset-4 hover:text-foreground hover:underline">GitHub</a>
      </footer>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}
