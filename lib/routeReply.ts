import { classifyReply } from "./intent";
import { parseAvailability } from "./parseAvailability";
import type { AvailabilitySlot } from "./types";

export type Action = { name: string; args: Record<string, unknown> } | { hint: string };

interface ShiftLike {
  id: string;
  status: string;
  offered_to?: string | null;
}
interface MsgLike {
  kind: string;
  shift_id: string | null;
  private?: boolean;
}
interface ProposalLike {
  staff_id: string;
}

const YES = /^(yes|yeah|yep|yup|ya|sure|ok|okay|correct|right|perfect|sounds good|that'?s (right|fine|great)|all good|go on then|please|fine|do it)\b/i;
const NO = /^(no|nope|nah|not (really|quite)|wrong|can'?t|sorry)\b/i;

export const PRIVATE_HINT = "Covered didn't catch any days in that. Try: Mon to Wed evenings.";
export const GROUP_HINT = "Reply yes, when? or half to a shift, or message Covered privately with your availability.";

export function routePrivate(
  text: string,
  meId: string,
  shifts: ShiftLike[],
  proposals: ProposalLike[],
): Action {
  const t = text.trim();
  const parsed = parseAvailability(t);
  const noDays = parsed.slots.length === 0;
  const base = { p_staff: meId, p_body: t, p_channel: "imessage" };
  const offer = shifts.find((s) => s.status === "offered" && s.offered_to === meId);
  // The confirmation is what the person has just been asked, so it wins over an older offer.
  if (proposals.some((p) => p.staff_id === meId) && noDays) {
    if (YES.test(t)) return { name: "confirm_availability", args: { ...base, p_yes: true } };
    if (NO.test(t)) return { name: "confirm_availability", args: { ...base, p_yes: false } };
  }
  if (offer && noDays) {
    if (YES.test(t)) return { name: "respond_offer", args: { ...base, p_shift: offer.id, p_yes: true } };
    if (NO.test(t)) return { name: "respond_offer", args: { ...base, p_shift: offer.id, p_yes: false } };
  }
  if (parsed.slots.length > 0) {
    return { name: "propose_availability", args: { ...base, p_slots: parsed.slots as AvailabilitySlot[] } };
  }
  return { hint: PRIVATE_HINT };
}

export function routeGroup(
  text: string,
  meId: string,
  shifts: ShiftLike[],
  messages: MsgLike[],
  replyShiftId: string | null,
): Action {
  const t = text.trim();
  const days = [...new Set(parseAvailability(t).slots.map((s) => s.day))];
  const open = (id: string | null) => (id ? shifts.find((s) => s.id === id && s.status === "open") : undefined);
  // A reply to a specific broadcast always means that shift, even if it has gone:
  // the database then answers "that one has just gone" instead of claiming another.
  let target = replyShiftId ? shifts.find((s) => s.id === replyShiftId) : undefined;
  if (!replyShiftId) {
    const latest = [...messages].reverse().find((m) => m.kind === "open_shift" && !m.private && open(m.shift_id));
    target = open(latest?.shift_id ?? null);
  }
  if (!target) return { hint: GROUP_HINT };
  const intent = classifyReply(t, { hasOpenShift: true, days });
  const base = { p_shift: target.id, p_staff: meId, p_body: t, p_channel: "whatsapp" };
  if (intent.type === "claim") return { name: "claim_shift", args: base };
  if (intent.type === "claim_half") return { name: "claim_half", args: { ...base, p_second: intent.second } };
  if (intent.type === "question") return { name: "ask_shift", args: base };
  return { hint: GROUP_HINT };
}
