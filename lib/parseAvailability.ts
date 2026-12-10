import type { AvailabilitySlot } from "./types";

export interface ParsedAvailability {
  slots: AvailabilitySlot[];
  /** Human-readable, one per slot, e.g. "Sun 17:00–23:00". */
  summary: string[];
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ALL_DAY: [number, number] = [480, 1560];
const MAX_END = 2160;

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const NW = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";

function preprocess(input: string): string {
  let t = input.toLowerCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-");
  t = t.replace(
    /\b(?:any|every|each)\s*day\b|\beveryday\b|\ball\s+week\b|\bwhole\s+week\b|\b(?:7|seven)\s+days\b/g,
    " §alldays ",
  );
  t = t.replace(/\ball\s+day\b|\bany\s*time\b|\bwhenever\b|\bflexible\b/g, " §anytime ");
  const ruleB = new RegExp(`\\b(${NW})\\b(?=\\s*(?:-|to\\b|till\\b|until\\b|til\\b|am\\b|pm\\b|o'clock|onwards?\\b))`, "g");
  const ruleA = new RegExp(`\\b(from|at|after|till|until|til|to|half|past|between)\\s+(${NW})\\b`, "g");
  for (let i = 0; i < 2; i++) {
    t = t.replace(ruleB, (_m, w: string) => String(NUM_WORDS[w]));
    t = t.replace(ruleA, (_m, p: string, w: string) => `${p} ${NUM_WORDS[w]}`);
  }
  t = t.replace(/(\d{1,2})\s*o'clock/g, "$1");
  t = t.replace(/\bquarter\s+past\s+(\d{1,2})\b/g, "$1:15");
  t = t.replace(/\bquarter\s+to\s+(\d{1,2})\b/g, (_m, h: string) => `${(Number(h) + 11) % 12 || 12}:45`);
  t = t.replace(/\bhalf\s+(?:past\s+)?(\d{1,2})\b(?!\s*:)/g, "$1:30");
  t = t.replace(/\b(?:noon|midday)\b/g, "12:00");
  t = t.replace(/\bmidnight\b/g, "24:00");
  t = t.replace(/\b([01]?\d|2[0-3])(00|15|30|45)\b(?!\s*(?:am|pm))/g, "$1:$2");
  return t;
}

const DAY_RE =
  /\b(?:(mon)(?:day)?|(tue)(?:s(?:day)?)?|(wed)(?:nesday|s)?|(thu)(?:r(?:s(?:day)?)?)?|(fri)(?:day)?|(sat)(?:urday)?|(sun)(?:day)?)s?\b|\b(weekends?)\b|\b(weekdays?)\b|(§alldays)/g;

interface Unit {
  start: number;
  end: number;
  days: number[];
  single: boolean;
}

function scanUnits(t: string): Unit[] {
  const units: Unit[] = [];
  for (const m of t.matchAll(DAY_RE)) {
    const start = m.index!;
    const end = start + m[0].length;
    let days: number[];
    let single = false;
    if (m[8]) days = [5, 6];
    else if (m[9]) days = [0, 1, 2, 3, 4];
    else if (m[10]) days = [0, 1, 2, 3, 4, 5, 6];
    else {
      single = true;
      const i = [1, 2, 3, 4, 5, 6, 7].find((g) => m[g])!;
      days = [i - 1];
    }
    units.push({ start, end, days, single });
  }
  // merge ranges: "Mon to Wed", "Thu through Sat"
  const merged: Unit[] = [];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const n = units[i + 1];
    if (n && u.single && n.single && /^\s*(?:-|to|through|thru|till|until)\s*$/.test(t.slice(u.end, n.start))) {
      const days: number[] = [];
      let d = u.days[0];
      for (let k = 0; k < 7; k++) {
        days.push(d);
        if (d === n.days[0]) break;
        d = (d + 1) % 7;
      }
      merged.push({ start: u.start, end: n.end, days, single: false });
      i++;
    } else merged.push(u);
  }
  return merged;
}

const JOINER = /^(?:[\s,+&/]|and|or|plus)*$/;
const EXCL =
  /(?:\bnot\b|n't\b|\bcannot\b|\bcant\b|\bwont\b|\bexcept\b|\bexcluding\b|\bunavailable\b|\bno\b|\bapart from\b|\bnever\b)(?:\s+\w+){0,3}\s*$/;

interface Group {
  start: number;
  end: number;
  days: number[];
  excluded: boolean;
}

function buildGroups(t: string, units: Unit[]): Group[] {
  const groups: Group[] = [];
  let prevEnd = 0;
  for (let i = 0; i < units.length; ) {
    let j = i;
    const days = [...units[i].days];
    while (j + 1 < units.length && JOINER.test(t.slice(units[j].end, units[j + 1].start))) {
      j++;
      days.push(...units[j].days);
    }
    const start = units[i].start;
    const lead = t.slice(prevEnd, start).slice(-30);
    const sentence = lead.split(/[.!?;\n]/).pop()!;
    groups.push({ start, end: units[j].end, days, excluded: EXCL.test(sentence) });
    prevEnd = units[j].end;
    i = j + 1;
  }
  return groups;
}

// ---- time parsing ----

const T = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|a\\.m\\.?|p\\.m\\.?)?";
const RANGE_RE = new RegExp(
  `${T}\\s*(?:-|to\\b|till\\b|until\\b|til\\b|'til\\b|through\\b)\\s*(?:${T}|(close|closing|late|lates)\\b)`,
  "g",
);
const OPEN_RE = new RegExp(`(?:\\b(from|after|starting|start|at|between)\\s+)?${T}\\s*(onwards?\\b|\\+|plus\\b|or later\\b|and later\\b)?`, "g");

function ampmOf(s: string | undefined): "am" | "pm" | null {
  if (!s) return null;
  return s[0] === "p" ? "pm" : "am";
}

function endCandidates(h: number, m: number, ap: "am" | "pm" | null): number[] {
  if (ap) return [((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m, ((h % 12) + (ap === "pm" ? 12 : 0)) * 60 + m + 1440];
  if (h > 12 || h === 0) return [h * 60 + m, h * 60 + m + 1440];
  const b = (h % 12) * 60 + m;
  return [b, b + 720, b + 1440, b + 2160];
}

function defaultStart(h: number, m: number): number {
  if (h > 12 || h === 0) return h * 60 + m;
  if (h === 12) return 720 + m;
  if (h <= 7) return (h + 12) * 60 + m;
  return h * 60 + m;
}

function resolveRange(
  h1: number, m1: number, a1: "am" | "pm" | null,
  h2: number, m2: number, a2: "am" | "pm" | null,
): [number, number] | null {
  if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) return null;
  let s: number;
  if (a1) s = (h1 % 12) * 60 + (a1 === "pm" ? 720 : 0) + m1;
  else if (a2) {
    const inherit = (h1 % 12) * 60 + (a2 === "pm" ? 720 : 0) + m1;
    const e0 = endCandidates(h2, m2, a2)[0];
    s = h1 <= 12 && h1 !== 0 && inherit < e0 ? inherit : defaultStart(h1, m1);
  } else s = defaultStart(h1, m1);
  const e = endCandidates(h2, m2, a2).find((c) => c > s);
  if (e === undefined) return null;
  return [s, Math.min(e, MAX_END)];
}

const CLOSE_RE = /\b(?:close|closing|late|lates|night|nights|midnight)\b/;

function keywordRanges(seg: string): [number, number][] {
  const out: [number, number][] = [];
  if (seg.includes("§anytime")) out.push(ALL_DAY);
  if (/\bmornings?\b/.test(seg)) out.push([480, 720]);
  if (/\bafternoons?\b/.test(seg)) out.push([720, 1020]);
  if (/\blunch(?:es|time)?\b/.test(seg)) out.push([660, 900]);
  if (/\bevenings?\b/.test(seg)) out.push([1020, 1380]);
  if (/\b(?:nights?|lates?)\b/.test(seg)) out.push([1080, 1560]);
  if (/\bday(?:time)?s?\b/.test(seg)) out.push([540, 1020]);
  return out;
}

function findTimes(seg: string): [number, number][] | null {
  const out: [number, number][] = [];
  let rest = seg;
  for (const m of seg.matchAll(RANGE_RE)) {
    const h1 = Number(m[1]), m1 = Number(m[2] ?? 0), a1 = ampmOf(m[3]);
    let r: [number, number] | null;
    if (m[7]) {
      const s = a1 ? (h1 % 12) * 60 + (a1 === "pm" ? 720 : 0) + m1 : defaultStart(h1, m1);
      r = [s, 1560];
    } else r = resolveRange(h1, m1, a1, Number(m[4]), Number(m[5] ?? 0), ampmOf(m[6]));
    if (r) out.push(r);
    rest = rest.replace(m[0], " ");
  }
  if (out.length) return out;
  for (const m of rest.matchAll(OPEN_RE)) {
    const hasCue = !!m[1] || !!m[5] || !!m[4] || m[2] !== undefined;
    if (!hasCue) continue;
    const h = Number(m[2]), mm = Number(m[3] ?? 0);
    if (h > 24 || mm > 59) continue;
    const ap = ampmOf(m[4]);
    const s = ap ? (h % 12) * 60 + (ap === "pm" ? 720 : 0) + mm : defaultStart(h, mm);
    let e = CLOSE_RE.test(seg) ? 1560 : 1380;
    if (e <= s) e = Math.min(s + 180, MAX_END);
    out.push([s, e]);
    break;
  }
  if (out.length) return out;
  const kw = keywordRanges(seg);
  return kw.length ? kw : null;
}

function fmt(min: number): string {
  const m = min % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function parseAvailability(text: string): ParsedAvailability {
  try {
    if (typeof text !== "string" || !text.trim()) return { slots: [], summary: [] };
    const t = preprocess(text);
    const groups = buildGroups(t, scanUnits(t));
    if (!groups.length) return { slots: [], summary: [] };

    const perDay = new Map<number, [number, number][]>();
    const excluded = new Set<number>();
    let included = 0;
    groups.forEach((g, i) => {
      if (g.excluded) {
        g.days.forEach((d) => excluded.add(d));
        return;
      }
      included++;
      const next = groups[i + 1];
      let after = t.slice(g.end, next ? next.start : t.length);
      if (!next) after = after.split(/[.!?](?:\s|$)|\n/)[0];
      const prevEnd = i > 0 ? groups[i - 1].end : 0;
      const lead = t.slice(prevEnd, g.start);
      const before = lead.split(/[.!?;\n]/).pop()!;
      const ranges =
        findTimes(after) ??
        findTimes(before) ??
        (next ? null : findTimes(t.slice(g.end))) ??
        [ALL_DAY];
      for (const d of g.days) {
        const arr = perDay.get(d) ?? [];
        arr.push(...ranges);
        perDay.set(d, arr);
      }
    });
    if (!included) {
      for (let d = 0; d < 7; d++) if (!excluded.has(d)) perDay.set(d, [ALL_DAY]);
    }

    const slots: AvailabilitySlot[] = [];
    for (let d = 0; d < 7; d++) {
      if (excluded.has(d)) continue;
      const arr = perDay.get(d);
      if (!arr) continue;
      const sorted = [...arr].sort((a, b) => a[0] - b[0]);
      const merged: [number, number][] = [];
      for (const [s, e] of sorted) {
        const last = merged[merged.length - 1];
        if (last && s <= last[1]) last[1] = Math.max(last[1], e);
        else merged.push([s, e]);
      }
      for (const [s, e] of merged) slots.push({ day: d, start_min: s, end_min: Math.min(e, MAX_END) });
    }
    const summary = slots.map((s) => `${DAY_NAMES[s.day]} ${fmt(s.start_min)}–${fmt(s.end_min)}`);
    return { slots, summary };
  } catch {
    return { slots: [], summary: [] };
  }
}
