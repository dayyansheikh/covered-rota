"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTeamData } from "@/lib/useTeamData";
import type { XMessage, XShift } from "./stage-types";
import { Stage, type Mode } from "./Stage";
import type { CalLinks } from "./Mail";

const noopSub = () => () => {};
function useOrigin() {
  return useSyncExternalStore(noopSub, () => window.location.origin, () => "");
}

export function Workspace({ teamId, registerRefetch, mode, setMode }: { teamId: string; registerRefetch: (fn: () => Promise<void>) => void; mode: Mode; setMode: (m: Mode) => void }) {
  const { data, error, refetch } = useTeamData(teamId);
  const origin = useOrigin();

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
  const person = staff.find((s) => s.name === "Noah Fischer") ?? staff[0];
  if (!person) return <p className="py-24 text-center text-sm text-muted">No staff in this team yet.</p>;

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

  return <Stage teamId={teamId} weekStart={team.week_start} staff={staff} shifts={shifts} messages={messages} proposals={proposals} personId={person.id} links={links} httpsUrl={https} refetch={refetch} mode={mode} setMode={setMode} />;
}
