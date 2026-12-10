-- Covered: availability in, rota out.
-- Written at Supabase Builder Day London, 10 Dec 2026.
-- Clients only SELECT directly. Every write goes through a security definer
-- function below, so the rota engine runs inside Postgres and stays atomic.

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  is_demo boolean not null default false,
  week_start date not null default current_date,
  created_at timestamptz not null default now()
);
create unique index teams_single_demo on public.teams ((true)) where is_demo;
create unique index teams_one_per_owner on public.teams (owner_id) where owner_id is not null;

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null,
  role text not null default 'Bar',
  channel text not null default 'whatsapp' check (channel in ('whatsapp','imessage','email','sms')),
  colour text not null default '#6366f1',
  calendar_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create index staff_team on public.staff (team_id);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  area text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  staff_id uuid references public.staff(id) on delete set null,
  status text not null default 'open' check (status in ('open','assigned')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index shifts_team on public.shifts (team_id, starts_at);
create index shifts_staff on public.shifts (staff_id);

-- day: 0 = Monday. Minutes are from local midnight (Europe/London); end_min may
-- pass 1440 for a window that runs after midnight.
create table public.availability (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  staff_id uuid not null references public.staff(id) on delete cascade,
  day smallint not null check (day between 0 and 6),
  start_min integer not null check (start_min >= 0),
  end_min integer not null,
  created_at timestamptz not null default now(),
  check (end_min > start_min)
);
create index availability_staff on public.availability (staff_id);
create index availability_team on public.availability (team_id);

-- direction: 'in' = from a member of staff, 'out' = from Covered.
-- staff_id null on an 'out' message means it went to the whole group.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  staff_id uuid references public.staff(id) on delete set null,
  direction text not null check (direction in ('in','out')),
  channel text not null default 'whatsapp',
  kind text not null default 'chat',
  body text not null,
  shift_id uuid references public.shifts(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index messages_team on public.messages (team_id, created_at);
create index messages_shift on public.messages (shift_id);
create index messages_staff on public.messages (staff_id);

-- ---------------------------------------------------------------- access

create or replace function public.can_access_team(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.teams t
    where t.id = p_team and (t.is_demo or t.owner_id = (select auth.uid()))
  );
$$;

alter table public.teams enable row level security;
alter table public.staff enable row level security;
alter table public.shifts enable row level security;
alter table public.availability enable row level security;
alter table public.messages enable row level security;

create policy "read demo or own team" on public.teams for select to anon, authenticated
  using (is_demo or owner_id = (select auth.uid()));
create policy "read staff of accessible team" on public.staff for select to anon, authenticated
  using (public.can_access_team(team_id));
create policy "read shifts of accessible team" on public.shifts for select to anon, authenticated
  using (public.can_access_team(team_id));
create policy "read availability of accessible team" on public.availability for select to anon, authenticated
  using (public.can_access_team(team_id));
create policy "read messages of accessible team" on public.messages for select to anon, authenticated
  using (public.can_access_team(team_id));

revoke all on public.teams, public.staff, public.shifts, public.availability, public.messages from anon, authenticated;
grant select on public.teams, public.staff, public.shifts, public.availability, public.messages to anon, authenticated;

-- ---------------------------------------------------------------- engine

create or replace function public.shift_label(p_area text, p_start timestamptz, p_end timestamptz) returns text
language sql stable set search_path = '' as $$
  select p_area || ', ' || to_char(p_start at time zone 'Europe/London', 'Dy DD Mon HH24:MI')
    || '–' || to_char(p_end at time zone 'Europe/London', 'HH24:MI');
$$;

-- Greedy, fair fill: each open shift goes to the available person in the right
-- role with the fewest hours so far and no clash. Anything left is broadcast.
create or replace function public.build_rota(p_team uuid, p_rebuild boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_week date;
  s record;
  v_staff uuid;
  v_smin integer;
  v_filled integer := 0;
begin
  if not public.can_access_team(p_team) then raise exception 'not allowed'; end if;
  select week_start into v_week from public.teams where id = p_team;
  if p_rebuild then
    update public.shifts set staff_id = null, status = 'open', updated_at = now() where team_id = p_team;
    delete from public.messages where team_id = p_team and kind = 'open_shift';
  end if;
  for s in select * from public.shifts where team_id = p_team and status = 'open' order by starts_at, id loop
    v_staff := null;
    v_smin := extract(hour from s.starts_at at time zone 'Europe/London')::int * 60
            + extract(minute from s.starts_at at time zone 'Europe/London')::int;
    select st.id into v_staff
    from public.staff st
    where st.team_id = p_team and st.role = s.area
      and exists (
        select 1 from public.availability a
        where a.staff_id = st.id
          and a.day = ((s.starts_at at time zone 'Europe/London')::date - v_week)
          and a.start_min <= v_smin
          and a.end_min >= v_smin + (extract(epoch from (s.ends_at - s.starts_at)) / 60)::int
      )
      and not exists (
        select 1 from public.shifts o
        where o.staff_id = st.id and o.starts_at < s.ends_at and o.ends_at > s.starts_at
      )
    order by (
      select coalesce(sum(extract(epoch from (o.ends_at - o.starts_at))), 0)
      from public.shifts o where o.staff_id = st.id
    ), st.name
    limit 1;
    if v_staff is not null then
      update public.shifts set staff_id = v_staff, status = 'assigned', updated_at = now() where id = s.id;
      insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
      select p_team, v_staff, 'out', st.channel, 'change_notice',
        'You''re on ' || public.shift_label(s.area, s.starts_at, s.ends_at) || '. Your calendar has updated.', s.id
      from public.staff st where st.id = v_staff;
      v_filled := v_filled + 1;
    elsif not exists (select 1 from public.messages m where m.shift_id = s.id and m.kind = 'open_shift') then
      insert into public.messages (team_id, direction, channel, kind, body, shift_id)
      values (p_team, 'out', 'group', 'open_shift',
        'Shift going: ' || public.shift_label(s.area, s.starts_at, s.ends_at) || '. Reply "I''ll take it" and it''s yours.', s.id);
    end if;
  end loop;
  return v_filled;
end $$;

-- A reply to the weekly availability message. p_slots is a JSON array of
-- {day, start_min, end_min}; the free text is parsed in the app first.
create or replace function public.submit_availability(p_staff uuid, p_slots jsonb, p_body text, p_channel text default 'whatsapp') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_name text;
  v_n integer;
  v_filled integer;
begin
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if v_team is null or not public.can_access_team(v_team) then raise exception 'not allowed'; end if;
  insert into public.messages (team_id, staff_id, direction, channel, kind, body)
  values (v_team, p_staff, 'in', left(p_channel, 20), 'availability_reply', left(coalesce(p_body, ''), 1000));
  delete from public.availability where staff_id = p_staff;
  insert into public.availability (team_id, staff_id, day, start_min, end_min)
  select v_team, p_staff, (e->>'day')::smallint, (e->>'start_min')::int, (e->>'end_min')::int
  from jsonb_array_elements(case when jsonb_typeof(p_slots) = 'array' then p_slots else '[]'::jsonb end) e
  where (e->>'day')::int between 0 and 6
    and (e->>'start_min')::int >= 0
    and (e->>'end_min')::int > (e->>'start_min')::int
    and (e->>'end_min')::int <= 2160
  limit 30;
  get diagnostics v_n = row_count;
  v_filled := public.build_rota(v_team, false);
  insert into public.messages (team_id, staff_id, direction, channel, kind, body)
  values (v_team, p_staff, 'out', left(p_channel, 20), 'ack',
    case
      when v_n = 0 then 'Thanks ' || v_name || ', I couldn''t find any days in that. Try something like "Mon and Tue evenings, Friday from 5".'
      when v_filled > 0 then 'Got it, ' || v_name || '. ' || v_n || ' availability window' || case when v_n = 1 then '' else 's' end
        || ' saved and you''ve picked up ' || v_filled || ' shift' || case when v_filled = 1 then '' else 's' end || '.'
      else 'Got it, ' || v_name || '. ' || v_n || ' availability window' || case when v_n = 1 then '' else 's' end
        || ' saved. Nothing open matches right now, I''ll message you if that changes.'
    end);
  return v_filled;
end $$;

-- "I'll take it". First reply wins; the row lock makes that exact.
create or replace function public.claim_shift(p_shift uuid, p_staff uuid, p_channel text default 'whatsapp') returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
  v_team uuid;
  v_name text;
  v_label text;
begin
  select * into s from public.shifts where id = p_shift for update;
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if s.id is null or v_team is null or s.team_id <> v_team or not public.can_access_team(v_team) then
    raise exception 'not allowed';
  end if;
  v_label := public.shift_label(s.area, s.starts_at, s.ends_at);
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'in', left(p_channel, 20), 'claim', 'I''ll take it', p_shift);
  if s.status <> 'open' then
    insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
    values (v_team, p_staff, 'out', left(p_channel, 20), 'ack', 'Sorry ' || v_name || ', that one has just gone.', p_shift);
    return false;
  end if;
  if exists (select 1 from public.shifts o where o.staff_id = p_staff and o.starts_at < s.ends_at and o.ends_at > s.starts_at) then
    insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
    values (v_team, p_staff, 'out', left(p_channel, 20), 'ack', 'You''re already on a shift that overlaps ' || v_label || ', so I''ve left it open.', p_shift);
    return false;
  end if;
  update public.shifts set staff_id = p_staff, status = 'assigned', updated_at = now() where id = p_shift;
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'out', left(p_channel, 20), 'change_notice', 'Done. You''re on ' || v_label || '. Your calendar has updated.', p_shift);
  insert into public.messages (team_id, direction, channel, kind, body, shift_id)
  values (v_team, 'out', 'group', 'system', v_name || ' has taken ' || v_label || '. Thanks ' || v_name || '.', p_shift);
  return true;
end $$;

-- Someone can't make a shift: it reopens and goes out to the group.
create or replace function public.release_shift(p_shift uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
  v_label text;
begin
  select * into s from public.shifts where id = p_shift for update;
  if s.id is null or not public.can_access_team(s.team_id) then raise exception 'not allowed'; end if;
  if s.status <> 'assigned' or s.staff_id is null then return false; end if;
  v_label := public.shift_label(s.area, s.starts_at, s.ends_at);
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  select s.team_id, st.id, 'in', st.channel, 'drop', 'Sorry, I can''t make ' || v_label || ' any more.', s.id
  from public.staff st where st.id = s.staff_id;
  update public.shifts set staff_id = null, status = 'open', updated_at = now() where id = p_shift;
  delete from public.messages where shift_id = p_shift and kind = 'open_shift';
  insert into public.messages (team_id, direction, channel, kind, body, shift_id)
  values (s.team_id, 'out', 'group', 'open_shift', 'Shift going: ' || v_label || '. Reply "I''ll take it" and it''s yours.', s.id);
  return true;
end $$;

-- The subscribe link. The token is the only credential, so this is callable
-- without signing in and returns one person's shifts and nothing else.
create or replace function public.calendar_feed(p_token text)
returns table (shift_id uuid, area text, starts_at timestamptz, ends_at timestamptz, updated_at timestamptz, staff_name text, team_name text)
language sql stable security definer set search_path = '' as $$
  select sh.id, sh.area, sh.starts_at, sh.ends_at, sh.updated_at, st.name, t.name
  from public.staff st
  join public.teams t on t.id = st.team_id
  left join public.shifts sh on sh.staff_id = st.id
  where st.calendar_token = p_token
  order by sh.starts_at;
$$;

-- ---------------------------------------------------------------- sample data
-- Every name below is invented.

create or replace function public.seed_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_week date := (date_trunc('week', now() at time zone 'Europe/London'))::date + 7;
  d integer;
  v_total integer;
  v_covered integer;
begin
  delete from public.messages where team_id = p_team;
  delete from public.shifts where team_id = p_team;
  delete from public.staff where team_id = p_team;
  update public.teams set week_start = v_week where id = p_team;

  insert into public.staff (team_id, name, role, channel, colour) values
    (p_team, 'Maya Okafor',  'Bar',   'whatsapp', '#f97316'),
    (p_team, 'Tom Brennan',  'Bar',   'imessage', '#0ea5e9'),
    (p_team, 'Callum Reid',  'Bar',   'whatsapp', '#22c55e'),
    (p_team, 'Jamal Idris',  'Bar',   'sms',      '#a855f7'),
    (p_team, 'Noah Fischer', 'Bar',   'email',    '#ef4444'),
    (p_team, 'Priya Nair',   'Floor', 'email',    '#eab308'),
    (p_team, 'Ellie Watts',  'Floor', 'imessage', '#ec4899'),
    (p_team, 'Sofia Marin',  'Floor', 'whatsapp', '#14b8a6');

  insert into public.availability (team_id, staff_id, day, start_min, end_min)
  select p_team, st.id, v.day, v.s, v.e
  from (values
    ('Maya Okafor', 0, 1020, 1380), ('Maya Okafor', 1, 1020, 1380), ('Maya Okafor', 2, 1020, 1380), ('Maya Okafor', 4, 1020, 1560),
    ('Tom Brennan', 3, 1020, 1560), ('Tom Brennan', 4, 1020, 1560), ('Tom Brennan', 5, 1020, 1560),
    ('Callum Reid', 1, 960, 1410), ('Callum Reid', 3, 960, 1410), ('Callum Reid', 5, 960, 1410),
    ('Jamal Idris', 4, 1080, 1560), ('Jamal Idris', 5, 1080, 1560),
    ('Priya Nair', 0, 660, 1020), ('Priya Nair', 1, 660, 1020), ('Priya Nair', 2, 660, 1020),
    ('Ellie Watts', 2, 660, 1020), ('Ellie Watts', 3, 660, 1020),
    ('Sofia Marin', 5, 600, 1080), ('Sofia Marin', 6, 600, 1080)
  ) as v(name, day, s, e)
  join public.staff st on st.team_id = p_team and st.name = v.name;

  for d in 0..6 loop
    insert into public.shifts (team_id, area, starts_at, ends_at) values
      (p_team, 'Floor', ((v_week + d)::timestamp + interval '11 hours') at time zone 'Europe/London',
                        ((v_week + d)::timestamp + interval '17 hours') at time zone 'Europe/London'),
      (p_team, 'Bar',   ((v_week + d)::timestamp + interval '17 hours') at time zone 'Europe/London',
                        ((v_week + d)::timestamp + interval '23 hours') at time zone 'Europe/London');
    if d in (3, 4, 5) then
      insert into public.shifts (team_id, area, starts_at, ends_at) values
        (p_team, 'Bar', ((v_week + d)::timestamp + interval '17 hours') at time zone 'Europe/London',
                        ((v_week + d)::timestamp + interval '23 hours') at time zone 'Europe/London');
    end if;
    if d in (4, 5) then
      insert into public.shifts (team_id, area, starts_at, ends_at) values
        (p_team, 'Bar', ((v_week + d)::timestamp + interval '20 hours') at time zone 'Europe/London',
                        ((v_week + d)::timestamp + interval '26 hours') at time zone 'Europe/London');
    end if;
  end loop;

  insert into public.messages (team_id, direction, channel, kind, body)
  values (p_team, 'out', 'group', 'availability_request',
    'Hi team, availability for the week of ' || to_char(v_week, 'FMDD Mon') || ' please. Reply here, by text, email or voice note, whatever suits.');

  insert into public.messages (team_id, staff_id, direction, channel, kind, body)
  select p_team, st.id, 'in', st.channel, 'availability_reply', v.body
  from (values
    (1, 'Maya Okafor', 'Mon to Wed evenings, and Friday from 5 till close'),
    (2, 'Priya Nair',  'Hi, I can do daytimes Monday, Tuesday and Wednesday this week. Thanks, Priya'),
    (3, 'Tom Brennan', 'thurs fri sat, 5pm onwards, can close'),
    (4, 'Callum Reid', 'Tue, Thu and Sat from 4 until half 11'),
    (5, 'Sofia Marin', 'Weekend days only please, 10 to 6'),
    (6, 'Jamal Idris', 'Fri + Sat nights from 6, happy to do lates'),
    (7, 'Ellie Watts', 'Voice note: "Wednesday and Thursday daytime, eleven till five."')
  ) as v(ord, name, body)
  join public.staff st on st.team_id = p_team and st.name = v.name
  order by v.ord;

  perform public.build_rota(p_team, false);
  delete from public.messages where team_id = p_team and kind = 'change_notice';

  select count(*), count(*) filter (where status = 'assigned') into v_total, v_covered
  from public.shifts where team_id = p_team;
  insert into public.messages (team_id, direction, channel, kind, body)
  values (p_team, 'out', 'group', 'rota_published',
    'Rota for the week of ' || to_char(v_week, 'FMDD Mon') || ' is out: ' || v_covered || ' of ' || v_total
    || ' shifts covered. Subscribe to your calendar and it stays up to date.');
  update public.messages set created_at = clock_timestamp() where team_id = p_team and kind = 'open_shift';
end $$;

-- Anyone can put the public demo back to its starting state.
create or replace function public.reset_demo() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  select id into v_team from public.teams where is_demo;
  if v_team is null then
    insert into public.teams (name, is_demo) values ('The Anchor (sample team)', true) returning id into v_team;
  end if;
  perform public.seed_team(v_team);
  return v_team;
end $$;

-- A signed-in manager gets a private team of their own, starting from the sample.
create or replace function public.create_my_team(p_name text default 'My team') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_team uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'sign in first'; end if;
  select id into v_team from public.teams where owner_id = v_uid;
  if v_team is null then
    insert into public.teams (owner_id, name) values (v_uid, left(coalesce(nullif(trim(p_name), ''), 'My team'), 60)) returning id into v_team;
    perform public.seed_team(v_team);
  end if;
  return v_team;
end $$;

revoke execute on function public.seed_team(uuid) from public, anon, authenticated;
revoke execute on function public.create_my_team(text) from public, anon;
grant execute on function public.create_my_team(text) to authenticated;
grant execute on function
  public.can_access_team(uuid), public.build_rota(uuid, boolean), public.submit_availability(uuid, jsonb, text, text),
  public.claim_shift(uuid, uuid, text), public.release_shift(uuid), public.calendar_feed(text), public.reset_demo()
  to anon, authenticated;

-- ---------------------------------------------------------------- realtime + storage

alter publication supabase_realtime add table public.shifts, public.messages, public.availability;

insert into storage.buckets (id, name, public) values ('voice-notes', 'voice-notes', false) on conflict (id) do nothing;
create policy "voice notes: read own folder" on storage.objects for select to authenticated
  using (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "voice notes: write own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'voice-notes' and (storage.foldername(name))[1] = (select auth.uid())::text);

select public.reset_demo();
