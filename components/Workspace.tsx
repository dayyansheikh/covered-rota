"use client";

import { useState } from "react";
import type { Channel, Shift } from "@/lib/types";
import { useTeamData } from "@/lib/useTeamData";
import { supabase } from "@/lib/supabase";
import { RotaGrid } from "./RotaGrid";
import { PhoneChat } from "./PhoneChat";
import { Activity, SubscribeCard, WeekTotal } from "./CalendarPanel";
import { WeekCalendar } from "./WeekCalendar";
import { Reveal } from "./Reveal";
import { firstName } from "@/lib/format";
import { RefreshIcon } from "./icons";

export interface ResetHandle {
  reset: () => Promise<void>;
}

function Skeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <div className="skeleton h-[520px] rounded-2xl" />
      <div className="skeleton h-[520px] rounded-2xl" />
    </div>
  );
}

export function Workspace({ teamId, registerRefetch }: { teamId: string; registerRefetch: (fn: () => Promise<void>) => void }) {
  const { data, error, flash, refetch } = useTeamData(teamId);
  const [picked, setPicked] = useState<string | null>(null);
  const [chan, setChan] = useState<{ staffId: string; channel: Channel } | null>(null);
  const [busyShift, setBusyShift] = useState<string | null>(null);
  const [rpcErr, setRpcErr] = useState<string | null>(null);

  registerRefetch(refetch);

  if (!data) {
    if (error) {
      return (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p className="font-semibold">Couldn&apos;t load the rota.</p>
          <p className="mt-1 text-red-700">{error}</p>
          <button type="button" onClick={() => void refetch()} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-red-600 px-3.5 py-2 font-semibold text-white transition hover:bg-red-700 active:scale-[0.97]">
            <RefreshIcon /> Try again
          </button>
        </div>
      );
    }
    return <Skeleton />;
  }

  const { team, staff, shifts, messages } = data;
  const defaultId = staff.find((s) => s.name === "Noah Fischer")?.id ?? staff[0]?.id;
  const selectedId = picked && staff.some((s) => s.id === picked) ? picked : defaultId;
  const person = staff.find((s) => s.id === selectedId);

  if (!person || !selectedId) {
    return <div className="rounded-2xl border border-line bg-white p-6 text-sm text-zinc-600">No staff in this team yet.</div>;
  }
  const channel: Channel = chan && chan.staffId === selectedId ? chan.channel : person.channel;

  async function claim(s: Shift) {
    setBusyShift(s.id);
    setRpcErr(null);
    const { error: e } = await supabase.rpc("claim_shift", { p_shift: s.id, p_staff: selectedId, p_channel: channel });
    if (e) setRpcErr(e.message);
    await refetch();
    setBusyShift(null);
  }
  async function release(s: Shift) {
    setBusyShift(s.id);
    setRpcErr(null);
    const { error: e } = await supabase.rpc("release_shift", { p_shift: s.id });
    if (e) setRpcErr(e.message);
    await refetch();
    setBusyShift(null);
  }

  return (
    <>
      <section id="demo" className="scroll-mt-16 py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <Reveal>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Try it. You are Noah.</h2>
            <p className="mt-3 text-lg text-muted">Reply in the chat. Watch the rota change.</p>
          </Reveal>
          <div className="mt-10 space-y-6">
            {(error || rpcErr) && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                <span>{rpcErr ?? error}</span>
                <button type="button" onClick={() => { setRpcErr(null); void refetch(); }} className="font-semibold underline">Retry</button>
              </div>
            )}
            <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr]">
              <RotaGrid team={team} staff={staff} shifts={shifts} selectedId={selectedId} flash={flash} busyShift={busyShift} onClaim={claim} onRelease={release} />
              <PhoneChat
                team={team}
                staff={staff}
                shifts={shifts}
                messages={messages}
                selectedId={selectedId}
                onSelect={setPicked}
                channel={channel}
                onChannel={(c) => setChan({ staffId: selectedId, channel: c })}
                onAfterRpc={refetch}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-wash py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <Reveal>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{firstName(person.name)}&apos;s calendar, always current</h2>
            <WeekTotal person={person} shifts={shifts} />
          </Reveal>
          <div className="mt-10 grid items-start gap-8 lg:grid-cols-[2fr_1fr]">
            <WeekCalendar team={team} staff={staff} shifts={shifts} person={person} />
            <SubscribeCard person={person} />
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <Reveal>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">What Covered sent</h2>
            <p className="mt-3 mb-8 text-lg text-muted">Every change goes out automatically.</p>
          </Reveal>
          <div className="max-w-2xl pl-4">
            <Activity messages={messages} staff={staff} />
          </div>
        </div>
      </section>
    </>
  );
}
