"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import type { Availability, Message, Shift, Staff, Team } from "./types";

export interface Proposal {
  staff_id: string;
  team_id: string;
  slots: unknown;
}

export interface TeamData {
  proposals: Proposal[];
  team: Team;
  staff: Staff[];
  shifts: Shift[];
  messages: Message[];
  availability: Availability[];
}

export function useTeamData(teamId: string | null) {
  const [data, setData] = useState<TeamData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string[]>([]);
  const prev = useRef<Map<string, string> | null>(null);
  const resetTried = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const loadRef = useRef<() => Promise<void>>(async () => {});
  const seq = useRef(0);

  const load = useCallback(async (): Promise<void> => {
    if (!teamId) return;
    const my = ++seq.current;
    try {
      const [t, s, sh, m, a, pr] = await Promise.all([
        supabase.from("teams").select("*").eq("id", teamId).single(),
        supabase.from("staff").select("*").eq("team_id", teamId).order("name"),
        supabase.from("shifts").select("*").eq("team_id", teamId).order("starts_at"),
        supabase.from("messages").select("*").eq("team_id", teamId).order("created_at", { ascending: false }).limit(500),
        supabase.from("availability").select("*").eq("team_id", teamId),
        supabase.from("proposals").select("*").eq("team_id", teamId),
      ]);
      const failure = t.error || s.error || sh.error || m.error || a.error;
      if (failure) throw new Error(failure.message);
      const team = t.data as Team;
      const staff = (s.data ?? []) as Staff[];
      if (team.is_demo && staff.length === 0 && !resetTried.current) {
        resetTried.current = true;
        await supabase.rpc("reset_demo");
        setTimeout(() => void loadRef.current(), 0);
        return;
      }
      const shifts = (sh.data ?? []) as Shift[];
      // A slower, older request must never overwrite newer data.
      if (!alive.current || my !== seq.current) return;

      const sig = new Map(
        shifts.map((x) => [x.id, `${x.staff_id}|${x.status}|${x.updated_at}`]),
      );
      if (prev.current) {
        const changed = shifts
          .filter((x) => prev.current!.get(x.id) !== sig.get(x.id))
          .map((x) => x.id);
        if (changed.length) {
          setFlash(changed);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setFlash([]), 1600);
        }
      }
      prev.current = sig;

      setData({
        team,
        staff,
        shifts,
        messages: ((m.data ?? []) as Message[]).slice().reverse(),
        availability: (a.data ?? []) as Availability[],
        proposals: (pr.error ? [] : (pr.data ?? [])) as Proposal[],
      });
      setError(null);
    } catch (e) {
      if (alive.current) {
        setError(e instanceof Error ? e.message : "Something went wrong loading the rota.");
      }
    }
  }, [teamId]);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    alive.current = true;
    if (!teamId) return;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void load(), 150);
    };
    void load();
    const channel = supabase
      .channel(`covered-${teamId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shifts", filter: `team_id=eq.${teamId}` },
        schedule,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `team_id=eq.${teamId}` },
        schedule,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "proposals", filter: `team_id=eq.${teamId}` },
        schedule,
      )
      .subscribe();
    const poll = setInterval(() => void load(), 8000);
    return () => {
      alive.current = false;
      if (debounce) clearTimeout(debounce);
      if (timer.current) clearTimeout(timer.current);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [teamId, load]);

  return { data, error, flash, refetch: load };
}
