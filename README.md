# Covered

Ask for availability once. Covered builds the rota, fills the gaps and keeps everyone's calendar up to date.

## How the demo works

1. The manager's weekly "send me your availability" message goes to the team.
2. Staff reply in plain English ("Mon to Wed evenings, and Friday from 5 till close"). The parser turns each reply into availability slots.
3. The rota engine, a Postgres function, builds the week and picks up any gaps.
4. Shifts nobody can cover are broadcast as open shifts. The first person to say "I'll take it" gets the shift.
5. Every person has a calendar subscribe link (`/api/cal/<token>`) that always shows their current shifts, so a swap or a claim shows up on their phone within minutes.

## Supabase features used

- **Auth**: email magic link. A signed-in manager gets a private team, seeded from the sample one.
- **Postgres**: five tables with row level security. Clients can only SELECT; every write goes through security definer functions. The rota engine (`build_rota`) and first-reply-wins claiming (`claim_shift`) run inside Postgres.
- **Realtime**: `postgres_changes` on `shifts`, `messages` and `availability` drives the live rota.
- **Storage**: a private `voice-notes` bucket with per-user folder policies.

## What is real vs simulated

Real: the database, row level security, the rota engine, live updates, the calendar subscribe feed at `/api/cal/<token>`, and the availability parser.

Simulated: the WhatsApp, iMessage, email and SMS channels are a chat inside the page. Nothing is sent to anyone's phone yet. All names are invented sample data.

## What is next

- Real inbound channels through one forwarding address and webhooks.
- An LLM for messy replies the parser cannot read.
- Pay and hours.

## Local setup

Create `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Then:

```
npm install
npm run dev
```

Parser tests: `npx tsx scripts/test-parser.ts`

Built from scratch on 10 Dec 2026 at Supabase Builder Day London.
