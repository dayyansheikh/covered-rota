"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTeamData } from "@/lib/useTeamData";
import { supabase } from "@/lib/supabase";
import type { XMessage, XShift } from "./stage-types";
import { Stage } from "./Stage";
import { AppleCalendar } from "./AppleCalendar";
import { Manager } from "./Manager";
import type { CalLinks } from "./Mail";

const noopSub = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noopSub, () => window.location.origin, () => "");
}

export function Workspace({ teamId, isPrivate, registerRefetch, tab }: { teamId: string; isPrivate: boolean; registerRefetch: (fn: () => Promise<void>) => void; tab: "demo" | "calendar" | "manager" }) {
  const { data, error, refetch } = useTeamData(teamId);
  const origin = useOrigin();
  const [picked, setPicked] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetErr, setResetErr] = useState<string | null>(null);

  useEffect(() => registerRefetch(refetch), [registerRefetch, refetch]);

  if (!data) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-24 text-center text-sm text-muted">
        {error ? (
          <>
            <p className="text-red-600">Could not load the rota. {error}</p>
            <a role="button" tabIndex={0} className="mt-2 inline-block cursor-pointer underline" onClick={() => void refetch()}>Try again</a>
          </>
        ) : "Loading..."}
      </div>
    );
  }

  const { team, staff, proposals } = data;
  const shifts = data.shifts as unknown as XShift[];
  const messages = data.messages as unknown as XMessage[];
  const defaultId = staff.find((s) => s.name === "Noah Fischer")?.id ?? staff[0]?.id;
  const personId = picked && staff.some((s) => s.id === picked) ? picked : defaultId;
  const person = staff.find((s) => s.id === personId);
  if (!person || !personId) return <p className="py-24 text-center text-sm text-muted">No staff in this team yet.</p>;

  const https = origin ? `${origin}/api/cal/${person.calendar_token}.ics` : "";
  const webcal = https.replace(/^https?:/, "webcal:");
  const links: CalLinks | null = origin
    ? {
        apple: webcal,
        google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
        outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=Covered%20shifts`,
        ics: https,
      }
    : null;

  async function reset() {
    setResetting(true);
    setResetErr(null);
    const { error: e } = await supabase.rpc("reset_demo");
    if (e) setResetErr(e.message);
    await refetch();
    setResetting(false);
  }

  const pane = (k: string) => (tab === k ? "min-h-0 flex-1" : "hidden");
  return (
    <>
      {resetErr && <p role="alert" className="text-center text-sm text-red-600">{resetErr}</p>}
      <div className={pane("demo")}>
        <Stage teamId={team.id} weekStart={team.week_start} staff={staff} shifts={shifts} messages={messages} proposals={proposals} personId={personId} setPersonId={setPicked} links={links} refetch={refetch} isPrivate={isPrivate} onReset={reset} resetting={resetting} />
      </div>
      <div className={pane("calendar")}>
        <AppleCalendar shifts={shifts} staff={staff} personId={personId} weekStart={team.week_start} links={links} httpsUrl={https} />
      </div>
      <div className={pane("manager")}>
        <Manager key={team.id} teamId={team.id} shifts={shifts} staff={staff} weekStart={team.week_start} refetch={refetch} />
      </div>
    </>
  );
}
