"use client";

import { useState } from "react";
import type { Staff } from "@/lib/types";
import type { XShift } from "./stage-types";
import { DAY_NAMES, dayIndex, fmtDayNumber, fmtRange, firstName } from "@/lib/format";
import { supabase } from "@/lib/supabase";

export function Manager({ teamId, shifts, staff, weekStart, refetch }: { teamId: string; shifts: XShift[]; staff: Staff[]; weekStart: string; refetch: () => Promise<void> }) {
  const [staged, setStaged] = useState<Record<string, string | null>>({});
  const [menu, setMenu] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const byId = new Map(staff.map((s) => [s.id, s]));

  const changes = shifts.filter((s) => s.id in staged && staged[s.id] !== s.staff_id);
  const affected = new Set<string>();
  changes.forEach((s) => {
    if (s.staff_id) affected.add(s.staff_id);
    if (staged[s.id]) affected.add(staged[s.id]!);
  });

  function pick(s: XShift, to: string | null) {
    setStaged((p) => ({ ...p, [s.id]: to }));
    setMenu(null);
  }

  async function save() {
    setSaving(true);
    setErr(null);
    const p_changes = changes.map((s) => ({ shift_id: s.id, staff_id: staged[s.id] }));
    const { error } = await supabase.rpc("apply_rota_changes", { p_team: teamId, p_changes });
    if (error) setErr(error.message);
    else setStaged({});
    await refetch();
    setSaving(false);
  }

  return (
    <section id="manager" className="mx-auto flex h-full w-full max-w-[1100px] flex-col px-4 pb-4 pt-2 sm:px-6">
      <h2 className="text-xl font-bold tracking-tight">For the manager</h2>
      <p className="mt-1 text-sm text-muted">Tap a shift, pick a person, save. Only the people affected are told.</p>
      <p className="text-xs text-muted">Sign in for a private copy of this team.</p>
      {err && <p role="alert" className="mt-4 text-sm text-red-600">{err}</p>}
      <div className="mt-4 min-h-0 flex-1 overflow-auto">
        <div className="grid min-w-[860px] grid-cols-7 gap-2">
          {DAY_NAMES.map((d, i) => (
            <div key={d}>
              <p className="mb-2 border-b border-line pb-1.5 text-sm text-muted">{d} <span className="font-semibold text-foreground">{fmtDayNumber(weekStart, i)}</span></p>
              <div className="space-y-2">
                {shifts.filter((s) => dayIndex(s.starts_at, weekStart) === i).map((s) => {
                  const edited = s.id in staged && staged[s.id] !== s.staff_id;
                  const who = s.id in staged ? staged[s.id] : s.staff_id;
                  const person = who ? byId.get(who) : undefined;
                  const offered = !edited && s.status === "offered";
                  const open = !person && !offered;
                  return (
                    <div key={s.id} className="relative">
                      <button type="button" onClick={() => setMenu(menu === s.id ? null : s.id)} className={`block w-full rounded-lg bg-white p-2 text-left text-xs transition hover:bg-[#fafafa] ${open || offered ? "border border-dashed border-[#c9c9c9]" : "border border-line"}`}>
                        <span className="block font-semibold">{fmtRange(s.starts_at, s.ends_at)}</span>
                        <span className="block text-muted">{s.area}</span>
                        <span className={`mt-1 block text-[13px] ${edited ? "underline decoration-accent decoration-2 underline-offset-4" : ""}`}>
                          {person ? firstName(person.name) : offered ? `Offered to ${firstName(byId.get(s.offered_to ?? "")?.name ?? "someone")}` : "Open"}
                        </span>
                      </button>
                      {menu === s.id && (
                        <ul className="absolute left-0 top-full z-20 mt-1 max-h-60 w-44 overflow-y-auto rounded-lg border border-line bg-white py-1 text-sm shadow-xl">
                          <li><button type="button" onClick={() => pick(s, null)} className="w-full px-3 py-1.5 text-left text-muted hover:bg-[#f4f4f5]">Unassigned</button></li>
                          {staff.map((p) => (
                            <li key={p.id}><button type="button" onClick={() => pick(s, p.id)} className="w-full px-3 py-1.5 text-left hover:bg-[#f4f4f5]">{p.name}</button></li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {changes.length > 0 && (
        <div className="slide-up fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className="text-sm">{changes.length} change{changes.length === 1 ? "" : "s"} · {affected.size} {affected.size === 1 ? "person" : "people"} will be notified</p>
            <div className="flex items-center gap-4">
              <a role="button" tabIndex={0} onClick={() => { setStaged({}); setErr(null); }} onKeyDown={(e) => { if (e.key === "Enter") { setStaged({}); setErr(null); } }} className="cursor-pointer text-sm text-muted hover:underline">Discard</a>
              <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-black transition hover:brightness-95 disabled:opacity-50">
                {saving ? "Saving..." : "Save and notify"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
