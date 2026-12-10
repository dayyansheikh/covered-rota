# Covered

Ask for availability once. The rota builds itself.

Live at https://covered-rota.vercel.app

Built from scratch on 10 December 2026 at Supabase x Devin Builder Day London.

## What it is

Covered is for zero-hours teams. The manager's weekly availability ask goes out once. After that:

- Staff reply in their own words.
- Covered checks the reply back with them ("I'll put you down for Mon, Tue 17:00-23:00. Is that right?") before saving it.
- It builds the rota fairly: fewest hours first, no clashes.
- An uncovered shift is offered privately to the person on the fewest hours, then to the group if they say no.
- Someone can take half a shift, and the rest is relisted.
- Every person has a calendar subscription feed that stays up to date.

## The page

The first screen shows three example phones: an Outlook-style email, a WhatsApp group and a text thread. Scroll, or press "Try it live", and it becomes one phone next to an Apple Calendar-style week.

Covered messages "I have Monday and Tuesday going on the bar. Which can you take? Or both?". You reply Monday, Tuesday or Both, and the shifts appear in the calendar. A box at the bottom gives the subscribe links for Apple Calendar, Google Calendar and Outlook.

## Supabase features used

- **Postgres**: tables `teams`, `staff`, `shifts`, `availability`, `messages` and `proposals`, all with row level security. Clients can only SELECT. Every write goes through a security definer function: `build_rota`, `propose_availability`, `confirm_availability`, `claim_shift`, `claim_half`, `respond_offer`, `answer_offers`, `apply_rota_changes` and others. First reply wins, using row locks.
- **Auth**: email magic link gives a manager a private team. Anonymous sign-in gives each visitor a private copy of the sample team when it is enabled in the project. Otherwise the page falls back to one shared sample team.
- **Realtime**: `postgres_changes` on `shifts`, `messages`, `availability` and `proposals`, with polling as a fallback.
- **Storage**: a private `voice-notes` bucket with per-user folder policies. It is created and secured but not used by the page yet.

## The calendar feed

`GET /api/cal/<token>.ics` is a Next.js route. It calls the `calendar_feed` function with the publishable key and returns a standard ICS feed.

Calendar apps re-read subscribed feeds on their own schedule: about every 5 minutes for Apple if auto-refresh is set to that, hours for Google. So the calendar in the page updates instantly, and a phone's calendar follows later.

## What is real and what is simulated

Real:

- the database, row level security and the rota engine
- all the reply logic
- live updates
- the calendar feed
- the availability parser (`lib/parseAvailability.ts`, tests in `scripts/test-parser.ts`)

Simulated:

- the phones. WhatsApp, text and email are drawn inside the page. Nothing is sent to real phones or inboxes yet.
- all names are invented sample data.

## Not built yet

- Real inbound and outbound channels (one forwarding address and provider webhooks).
- Voice notes end to end.
- A manager editing screen. The database function `apply_rota_changes` exists and notifies only the people affected, but the page no longer exposes it.
- Pay and hours.

## Stack

Next.js (App Router), TypeScript, Tailwind, supabase-js, deployed on Vercel.

## Local setup

1. Create `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

2. Apply the SQL files in `supabase/migrations/` in order.
3. Install and run:

```
npm install
npm run dev
```

Parser tests: `npx tsx scripts/test-parser.ts`
