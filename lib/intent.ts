// Works out what a chat reply means when there is an open shift on the table.
// Pure and dependency-free so it can be tested on its own.

export type ReplyIntent =
  | { type: "claim"; day?: number } // "yes", "yep", "sure", "I'll take it", "mine"
  | { type: "claim_half"; second: boolean } // "I can do half", "second half only"
  | { type: "question" } // "when?", "what time is it?"
  | { type: "availability" }; // anything else: treat as an availability reply

export interface IntentContext {
  /** Is at least one shift currently open? */
  hasOpenShift: boolean;
  /** Days (0 = Monday) the availability parser found in the same text. */
  days: number[];
}

const QUESTION =
  /^(?:when|what time|what day|which day|which shift|which one|what shift|what hours|how long|where|what(?:'s| is) (?:the|it))\b|\b(?:when is (?:it|that)|what time is (?:it|that)|how long is (?:it|that))\b/;

const HALF =
  /\b(?:half|halves|part of (?:it|that)|some of (?:it|that)|a few hours|couple of hours|first (?:bit|part|few hours|\d hours)|last (?:bit|part|few hours|\d hours)|not the whole|only (?:do )?(?:the )?(?:start|end|first|second|last))\b/;

const SECOND_HALF = /\b(?:second|2nd|later|latter|last|back|end)\b/;

// Unambiguous: counts as a claim even if a day is mentioned ("I'll take Sunday").
const STRONG_CLAIM =
  /\b(?:i'?ll take (?:it|that|this|the)|i will take|i'?ll take\b|take it|i'?ll do it|i'?ll cover|i can cover|i'?ll have it|put me (?:down|on|in)|count me in|sign me up|me please|mine|dibs|bagsy|i'?ve got it|i got it|i want it|i'?d like it|give it (?:to )?me)\b/;

// Only a claim when the message is not also describing availability.
const WEAK_CLAIM =
  /^(?:yes|yeah|yea|yep|yup|ya|aye|sure|ok|okay|k|kk|fine|alright|go on then|go on|happy to|can do|i can|i can do (?:it|that)|i'?m in|im in|i'?m up for it|up for it|absolutely|definitely|of course|no problem|sounds good|perfect|please|me|on it|will do|done)\b/;

export function classifyReply(text: string, ctx: IntentContext): ReplyIntent {
  const t = text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[!.,…]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || !ctx.hasOpenShift) return { type: "availability" };

  const hasDays = ctx.days.length > 0;

  if (QUESTION.test(t) || (t.endsWith("?") && /\b(?:when|what time|how long|which)\b/.test(t))) {
    return { type: "question" };
  }
  // "half 11" is a time, so only read "half" as a split when no day or clock time is involved.
  if (!hasDays && HALF.test(t) && !/\bhalf (?:past )?\d/.test(t)) {
    return { type: "claim_half", second: SECOND_HALF.test(t) };
  }
  if (STRONG_CLAIM.test(t)) {
    return hasDays ? { type: "claim", day: ctx.days[0] } : { type: "claim" };
  }
  if (!hasDays && WEAK_CLAIM.test(t)) return { type: "claim" };
  return { type: "availability" };
}
