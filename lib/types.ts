// Mirrors supabase/migrations/0001_covered_schema.sql. Clients only SELECT these
// tables; every write goes through one of the RPCs listed at the bottom.

export type Channel = "whatsapp" | "imessage" | "email" | "sms";

export interface Team {
  id: string;
  owner_id: string | null;
  name: string;
  is_demo: boolean;
  week_start: string; // YYYY-MM-DD, a Monday (Europe/London)
}

export interface Staff {
  id: string;
  team_id: string;
  name: string;
  role: string; // matches Shift.area, e.g. "Bar" | "Floor"
  channel: Channel;
  colour: string; // hex
  calendar_token: string;
}

export interface Shift {
  id: string;
  team_id: string;
  area: string;
  starts_at: string; // ISO, UTC. Display in Europe/London.
  ends_at: string;
  staff_id: string | null;
  status: "open" | "assigned" | "offered";
  /** Set while status is "offered": the one person asked privately before the group. */
  offered_to: string | null;
  updated_at: string;
}

/** day: 0 = Monday. Minutes from local midnight; end_min may pass 1440. */
export interface AvailabilitySlot {
  day: number;
  start_min: number;
  end_min: number;
}

export interface Availability extends AvailabilitySlot {
  id: string;
  team_id: string;
  staff_id: string;
}

export type MessageKind =
  | "availability_request" // out, group: the weekly ask
  | "availability_reply" // in: free text from a member of staff
  | "ack" // out, to one person
  | "rota_published" // out, group
  | "open_shift" // out, group, has shift_id: a shift nobody is available for
  | "claim" // in, has shift_id: "I'll take it"
  | "change_notice" // out, to one person, has shift_id: your calendar changed
  | "drop" // in, has shift_id: can't make it
  | "question" // in, has shift_id: "when?"
  | "confirm_request" // out, private: "I'll put you down for ... Is that right?"
  | "offer" // out, private, has shift_id: offered to the person on the fewest hours first
  | "offer_reply" // in, private
  | "chat" // in, private: a plain yes or no
  | "system"; // out, group

export interface Message {
  id: string;
  team_id: string;
  staff_id: string | null; // null on an "out" message = sent to the whole group
  direction: "in" | "out";
  channel: string; // Channel or "group"
  kind: MessageKind;
  body: string;
  shift_id: string | null;
  /** true = one-to-one with Covered; false = the group chat. */
  private: boolean;
  created_at: string;
}

/** A parsed availability reply waiting for the person to confirm it. */
export interface Proposal {
  staff_id: string;
  team_id: string;
  slots: AvailabilitySlot[];
}

/*
Newer RPCs: propose_availability, confirm_availability, respond_offer, claim_half,
ask_shift, apply_rota_changes. See supabase/migrations/0002 and 0003.

RPCs (supabase.rpc):
  reset_demo() -> uuid                       put the public sample team back to its start
  create_my_team({ p_name }) -> uuid         signed-in only: a private team seeded from the sample
  submit_availability({ p_staff, p_slots: AvailabilitySlot[], p_body, p_channel }) -> number
        saves the reply, replaces that person's availability, fills open shifts,
        writes the ack message. Returns how many shifts they picked up.
  claim_shift({ p_shift, p_staff, p_channel }) -> boolean   first reply wins
  release_shift({ p_shift }) -> boolean      reopens the shift and broadcasts it
  build_rota({ p_team, p_rebuild }) -> number   re-run the engine
  calendar_feed({ p_token }) -> rows { shift_id, area, starts_at, ends_at, updated_at, staff_name, team_name }
        one row with null shift_id when the person exists but has no shifts; no rows = bad token
Realtime: postgres_changes on public.shifts, public.messages, public.availability.
*/
