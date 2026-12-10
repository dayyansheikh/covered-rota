import { supabase } from "@/lib/supabase";
import { buildIcs, type CalendarFeedRow } from "@/lib/ics";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token: raw } = await ctx.params;
  const token = raw.replace(/\.ics$/i, "");
  if (!/^[a-z0-9]{16,64}$/.test(token)) {
    return new Response("Calendar not found", { status: 404 });
  }
  const { data, error } = await supabase.rpc("calendar_feed", { p_token: token });
  if (error) return new Response("Calendar unavailable", { status: 502 });
  const rows = (data ?? []) as CalendarFeedRow[];
  if (!rows.length) return new Response("Calendar not found", { status: 404 });

  return new Response(buildIcs(rows), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="covered-shifts.ics"',
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
