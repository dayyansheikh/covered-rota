// RFC 5545 calendar feed builder for the rows returned by the calendar_feed RPC.

export interface CalendarFeedRow {
  shift_id: string | null;
  area: string | null;
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string | null;
  staff_name: string;
  team_name: string;
}

export interface IcsOptions {
  /** Fallback for DTSTAMP when a row has no updated_at. */
  now?: Date;
}

function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Fold a content line at 75 octets without splitting a UTF-8 character. */
function fold(line: string): string[] {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return [line];
  const out: string[] = [];
  let cur = "";
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) {
      out.push(out.length ? " " + cur : cur);
      cur = "";
      curBytes = 0;
      limit = 74; // continuation lines start with a space
    }
    cur += ch;
    curBytes += b;
  }
  out.push(out.length ? " " + cur : cur);
  return out;
}

function utc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function buildIcs(rows: CalendarFeedRow[], opts: IcsOptions = {}): string {
  const now = opts.now ?? new Date();
  const first = rows[0];
  const firstName = (first?.staff_name ?? "My").split(/\s+/)[0];
  const calName = `${firstName}'s shifts · ${first?.team_name ?? "Covered"}`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Covered//Rota feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(calName)}`,
    "X-WR-TIMEZONE:Europe/London",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
  ];

  for (const r of rows) {
    if (!r.shift_id || !r.starts_at || !r.ends_at) continue;
    const start = new Date(r.starts_at);
    const end = new Date(r.ends_at);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;
    let updated = r.updated_at ? new Date(r.updated_at) : now;
    if (isNaN(updated.getTime())) updated = now;
    const seq = Math.max(0, Math.floor(updated.getTime() / 1000) - 1.7e9);
    const area = r.area || "Rota";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${r.shift_id}@covered`,
      `DTSTAMP:${utc(updated)}`,
      `LAST-MODIFIED:${utc(updated)}`,
      `SEQUENCE:${seq}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${escapeText(`${area} shift`)}`,
      `DESCRIPTION:${escapeText(`${area} shift at ${r.team_name}. This calendar is kept up to date by Covered, so changes appear here automatically.`)}`,
      "STATUS:CONFIRMED",
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.flatMap(fold).join("\r\n") + "\r\n";
}
