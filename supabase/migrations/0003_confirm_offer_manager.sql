-- Confirmation before saving availability, a private offer to the person on the
-- fewest hours before a shift goes to the group, and manager edits that notify
-- only the people affected.

alter table public.messages add column private boolean not null default false;
alter table public.shifts add column offered_to uuid references public.staff(id) on delete set null;
alter table public.shifts drop constraint shifts_status_check;
alter table public.shifts add constraint shifts_status_check check (status in ('open','assigned','offered'));
create index shifts_offered_to on public.shifts (offered_to);

create table public.proposals (
  staff_id uuid primary key references public.staff(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  slots jsonb not null,
  created_at timestamptz not null default now()
);
create index proposals_team on public.proposals (team_id);
alter table public.proposals enable row level security;
create policy "read proposals of accessible team" on public.proposals for select to anon, authenticated
  using (public.can_access_team(team_id));
revoke all on public.proposals from anon, authenticated;
grant select on public.proposals to anon, authenticated;
alter publication supabase_realtime add table public.proposals;

-- One-to-one kinds are always private; group kinds stay in the group chat.
create or replace function public.messages_privacy() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind in ('availability_reply', 'confirm_request', 'offer', 'offer_reply', 'change_notice') then
    new.private := true;
  end if;
  return new;
end $$;
create trigger messages_privacy before insert on public.messages
  for each row execute function public.messages_privacy();
update public.messages set private = true where kind in ('availability_reply', 'confirm_request', 'offer', 'offer_reply', 'change_notice');

-- ---------------------------------------------------------------- helpers (internal)

create or replace function public.say(p_team uuid, p_staff uuid, p_dir text, p_channel text, p_kind text, p_body text, p_shift uuid default null, p_private boolean default false) returns void
language sql set search_path = '' as $$
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id, private)
  values (p_team, p_staff, p_dir,
    left(coalesce(p_channel, (select channel from public.staff where id = p_staff), 'group'), 20),
    p_kind, left(p_body, 1000), p_shift, p_private);
$$;

create or replace function public.mins_label(m integer) returns text
language sql immutable set search_path = '' as $$
  select lpad(((m / 60) % 24)::text, 2, '0') || ':' || lpad((m % 60)::text, 2, '0');
$$;

create or replace function public.hours_label(h numeric) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(round(h, 1)::text, '\\.0$', '');
$$;

create or replace function public.clean_slots(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', (x->>'day')::int, 'start_min', (x->>'start_min')::int, 'end_min', (x->>'end_min')::int)), '[]'::jsonb)
  from (
    select x from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x
    where (x->>'day')::int between 0 and 6
      and (x->>'start_min')::int >= 0
      and (x->>'end_min')::int > (x->>'start_min')::int
      and (x->>'end_min')::int <= 2160
    limit 30
  ) q;
$$;

-- "Mon, Tue, Wed 17:00–23:00, Fri 17:00–02:00"
create or replace function public.slots_label(p_slots jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(g.days || ' ' || public.mins_label(g.smin) || '–' || public.mins_label(g.emin), ', ' order by g.first_day), '')
  from (
    select (x->>'start_min')::int as smin, (x->>'end_min')::int as emin, min((x->>'day')::int) as first_day,
      string_agg((array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[(x->>'day')::int + 1], ', ' order by (x->>'day')::int) as days
    from jsonb_array_elements(p_slots) x
    group by 1, 2
  ) g;
$$;

create or replace function public.broadcast_shift(p_shift uuid) returns void
language plpgsql set search_path = '' as $$
declare s public.shifts;
begin
  update public.shifts set status = 'open', offered_to = null, staff_id = null, updated_at = now() where id = p_shift returning * into s;
  delete from public.messages where shift_id = p_shift and kind = 'open_shift';
  perform public.say(s.team_id, null, 'out', 'group', 'open_shift',
    'Shift going: ' || public.shift_label(s.area, s.starts_at, s.ends_at) || '. Reply yes and it''s yours, or "half" if you can only do part.', s.id, false);
end $$;

-- Offer privately to the one person well under everyone else's hours, if there
-- is one. Otherwise it goes to the group. Never more than one private offer.
create or replace function public.offer_or_broadcast(p_shift uuid, p_exclude uuid default null) returns void
language plpgsql set search_path = '' as $$
declare
  s public.shifts;
  v_avg numeric;
  v_cand uuid;
  v_name text;
  v_hours numeric;
begin
  select * into s from public.shifts where id = p_shift;
  select coalesce(avg(q.h), 0) into v_avg from (
    select coalesce((select sum(extract(epoch from (o.ends_at - o.starts_at))) / 3600 from public.shifts o where o.staff_id = st.id), 0) as h
    from public.staff st where st.team_id = s.team_id
  ) q;
  select st.id, split_part(st.name, ' ', 1), hrs.h into v_cand, v_name, v_hours
  from public.staff st
  cross join lateral (
    select coalesce(sum(extract(epoch from (o.ends_at - o.starts_at))) / 3600, 0) as h from public.shifts o where o.staff_id = st.id
  ) hrs
  where st.team_id = s.team_id and st.role = s.area and st.id is distinct from p_exclude
    and hrs.h <= v_avg - 6
    and not exists (select 1 from public.shifts o where o.staff_id = st.id and o.starts_at < s.ends_at and o.ends_at > s.starts_at)
    and not exists (select 1 from public.shifts o where o.offered_to = st.id and o.status = 'offered')
    and not exists (select 1 from public.messages m where m.shift_id = s.id and m.kind = 'offer')
  order by hrs.h, st.name
  limit 1;
  if v_cand is not null then
    update public.shifts set status = 'offered', offered_to = v_cand, staff_id = null, updated_at = now() where id = p_shift;
    delete from public.messages where shift_id = p_shift and kind = 'open_shift';
    perform public.say(s.team_id, v_cand, 'out', null, 'offer',
      v_name || ', you''re on the fewest hours this week (' || public.hours_label(v_hours) || 'h). Want '
      || public.shift_label(s.area, s.starts_at, s.ends_at) || '? Reply yes or no. If it''s a no, I''ll offer it to the group.', s.id, true);
  else
    perform public.broadcast_shift(p_shift);
  end if;
end $$;

-- ---------------------------------------------------------------- engine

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
    update public.shifts set staff_id = null, offered_to = null, status = 'open', updated_at = now() where team_id = p_team;
    delete from public.messages where team_id = p_team and kind in ('open_shift', 'offer');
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
      perform public.say(p_team, v_staff, 'out', null, 'change_notice',
        'You''re on ' || public.shift_label(s.area, s.starts_at, s.ends_at) || '. Your calendar has updated.', s.id, true);
      v_filled := v_filled + 1;
    end if;
  end loop;
  -- Second pass, once hours are final: anything still uncovered and not yet
  -- offered to anyone goes to one person privately or to the group.
  for s in
    select sh.id from public.shifts sh
    where sh.team_id = p_team and sh.status = 'open'
      and not exists (select 1 from public.messages m where m.shift_id = sh.id and m.kind in ('open_shift', 'offer'))
    order by sh.starts_at, sh.id
  loop
    perform public.offer_or_broadcast(s.id);
  end loop;
  return v_filled;
end $$;

-- ---------------------------------------------------------------- availability with a confirmation step

create or replace function public.propose_availability(p_staff uuid, p_slots jsonb, p_body text, p_channel text default 'imessage') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_name text;
  v_slots jsonb;
begin
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if v_team is null or not public.can_access_team(v_team) then raise exception 'not allowed'; end if;
  perform public.say(v_team, p_staff, 'in', p_channel, 'availability_reply', coalesce(p_body, ''), null, true);
  v_slots := public.clean_slots(p_slots);
  if jsonb_array_length(v_slots) = 0 then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack',
      'I couldn''t find any days in that, ' || v_name || '. Try something like "Mon and Tue evenings, Friday from 5".', null, true);
    return 0;
  end if;
  insert into public.proposals (staff_id, team_id, slots) values (p_staff, v_team, v_slots)
  on conflict (staff_id) do update set slots = excluded.slots, created_at = now();
  perform public.say(v_team, p_staff, 'out', p_channel, 'confirm_request',
    'Thanks ' || v_name || '. I''ll put you down for ' || public.slots_label(v_slots) || '. Is that right? Reply yes, or tell me what to change.', null, true);
  return jsonb_array_length(v_slots);
end $$;

create or replace function public.confirm_availability(p_staff uuid, p_yes boolean, p_body text default null, p_channel text default 'imessage') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_name text;
  v_slots jsonb;
  v_filled integer;
begin
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if v_team is null or not public.can_access_team(v_team) then raise exception 'not allowed'; end if;
  perform public.say(v_team, p_staff, 'in', p_channel, 'chat', coalesce(nullif(trim(p_body), ''), case when p_yes then 'Yes' else 'No' end), null, true);
  select slots into v_slots from public.proposals where staff_id = p_staff;
  if v_slots is null then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'Nothing is waiting to be confirmed. Send me your availability whenever you''re ready.', null, true);
    return 0;
  end if;
  delete from public.proposals where staff_id = p_staff;
  if not p_yes then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'No problem. Tell me again in your own words and I''ll check it back with you.', null, true);
    return 0;
  end if;
  delete from public.availability where staff_id = p_staff;
  insert into public.availability (team_id, staff_id, day, start_min, end_min)
  select v_team, p_staff, (x->>'day')::smallint, (x->>'start_min')::int, (x->>'end_min')::int from jsonb_array_elements(v_slots) x;
  v_filled := public.build_rota(v_team, false);
  perform public.say(v_team, p_staff, 'out', p_channel, 'ack',
    case when v_filled > 0
      then 'Saved, ' || v_name || '. You''ve picked up ' || v_filled || ' shift' || case when v_filled = 1 then '' else 's' end || '.'
      else 'Saved, ' || v_name || '. Nothing open matches right now. I''ll message you if that changes.'
    end, null, true);
  return v_filled;
end $$;

-- ---------------------------------------------------------------- private offers

create or replace function public.respond_offer(p_shift uuid, p_staff uuid, p_yes boolean, p_body text default null, p_channel text default 'imessage') returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
  v_team uuid;
  v_label text;
begin
  select * into s from public.shifts where id = p_shift for update;
  select team_id into v_team from public.staff where id = p_staff;
  if s.id is null or v_team is null or s.team_id <> v_team or not public.can_access_team(v_team) then
    raise exception 'not allowed';
  end if;
  v_label := public.shift_label(s.area, s.starts_at, s.ends_at);
  perform public.say(v_team, p_staff, 'in', p_channel, 'offer_reply', coalesce(nullif(trim(p_body), ''), case when p_yes then 'Yes' else 'No' end), p_shift, true);
  if s.status <> 'offered' or s.offered_to is distinct from p_staff then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'That offer has already gone, sorry.', p_shift, true);
    return false;
  end if;
  if p_yes and exists (select 1 from public.shifts o where o.staff_id = p_staff and o.starts_at < s.ends_at and o.ends_at > s.starts_at) then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'You''re already on a shift that overlaps, so I''ll offer it to the group.', p_shift, true);
    perform public.broadcast_shift(p_shift);
    return false;
  end if;
  if p_yes then
    update public.shifts set staff_id = p_staff, status = 'assigned', offered_to = null, updated_at = now() where id = p_shift;
    perform public.say(v_team, p_staff, 'out', p_channel, 'change_notice', 'Done. You''re on ' || v_label || '. Your calendar has updated.', p_shift, true);
    return true;
  end if;
  perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'No problem. I''ll offer it to the group.', p_shift, true);
  perform public.broadcast_shift(p_shift);
  return false;
end $$;

-- ---------------------------------------------------------------- group replies

drop function public.claim_shift(uuid, uuid, text);
create or replace function public.claim_shift(p_shift uuid, p_staff uuid, p_channel text default 'whatsapp', p_body text default null) returns boolean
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
  perform public.say(v_team, p_staff, 'in', p_channel, 'claim', coalesce(nullif(trim(p_body), ''), 'I''ll take it'), p_shift, false);
  if s.status <> 'open' then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'Sorry ' || v_name || ', that one has just gone.', p_shift, false);
    return false;
  end if;
  if exists (select 1 from public.shifts o where o.staff_id = p_staff and o.starts_at < s.ends_at and o.ends_at > s.starts_at) then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', v_name || ', you''re already on a shift that overlaps ' || v_label || ', so I''ve left it open.', p_shift, false);
    return false;
  end if;
  update public.shifts set staff_id = p_staff, status = 'assigned', offered_to = null, updated_at = now() where id = p_shift;
  perform public.say(v_team, p_staff, 'out', null, 'change_notice', 'Done. You''re on ' || v_label || '. Your calendar has updated.', p_shift, true);
  perform public.say(v_team, null, 'out', 'group', 'system', v_name || ' has taken ' || v_label || '. Thanks ' || v_name || '.', p_shift, false);
  return true;
end $$;

create or replace function public.release_shift(p_shift uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
begin
  select * into s from public.shifts where id = p_shift for update;
  if s.id is null or not public.can_access_team(s.team_id) then raise exception 'not allowed'; end if;
  if s.status <> 'assigned' or s.staff_id is null then return false; end if;
  perform public.say(s.team_id, s.staff_id, 'in', null, 'drop',
    'Sorry, I can''t make ' || public.shift_label(s.area, s.starts_at, s.ends_at) || ' any more.', s.id, true);
  update public.shifts set staff_id = null, status = 'open', updated_at = now() where id = p_shift;
  delete from public.messages where shift_id = p_shift and kind in ('open_shift', 'offer');
  perform public.offer_or_broadcast(p_shift, s.staff_id);
  return true;
end $$;

-- ---------------------------------------------------------------- manager edits

-- p_changes: [{ "shift_id": uuid, "staff_id": uuid | null }]. Applied in one
-- transaction; only the people whose shifts actually changed are told.
create or replace function public.apply_rota_changes(p_team uuid, p_changes jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  c jsonb;
  s public.shifts;
  v_new uuid;
  v_new_name text;
  v_label text;
  v_n integer := 0;
begin
  if not public.can_access_team(p_team) then raise exception 'not allowed'; end if;
  for c in select x from jsonb_array_elements(case when jsonb_typeof(p_changes) = 'array' then p_changes else '[]'::jsonb end) x loop
    select * into s from public.shifts where id = (c->>'shift_id')::uuid and team_id = p_team for update;
    if s.id is null then continue; end if;
    v_new := nullif(c->>'staff_id', '')::uuid;
    if v_new is not distinct from s.staff_id then continue; end if;
    v_label := public.shift_label(s.area, s.starts_at, s.ends_at);
    if v_new is not null then
      select name into v_new_name from public.staff where id = v_new and team_id = p_team;
      if v_new_name is null then raise exception 'That person is not on this team.'; end if;
      if exists (select 1 from public.shifts o where o.staff_id = v_new and o.id <> s.id and o.starts_at < s.ends_at and o.ends_at > s.starts_at) then
        raise exception '% is already working at that time (%). Nothing was saved.', v_new_name, v_label;
      end if;
    end if;
    if s.staff_id is not null then
      perform public.say(p_team, s.staff_id, 'out', null, 'change_notice',
        'Change from your manager: you''re no longer on ' || v_label || '. Your calendar has updated.', s.id, true);
    end if;
    if v_new is not null then
      update public.shifts set staff_id = v_new, status = 'assigned', offered_to = null, updated_at = now() where id = s.id;
      delete from public.messages where shift_id = s.id and kind = 'open_shift';
      perform public.say(p_team, v_new, 'out', null, 'change_notice',
        'Change from your manager: you''re now on ' || v_label || '. Your calendar has updated.', s.id, true);
    else
      perform public.broadcast_shift(s.id);
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.reset_demo() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  select id into v_team from public.teams where is_demo;
  if v_team is null then
    insert into public.teams (name, is_demo) values ('The Anchor (sample team)', true) returning id into v_team;
  end if;
  delete from public.proposals where team_id = v_team;
  perform public.seed_team(v_team);
  return v_team;
end $$;

revoke execute on function
  public.say(uuid, uuid, text, text, text, text, uuid, boolean), public.broadcast_shift(uuid),
  public.offer_or_broadcast(uuid, uuid), public.messages_privacy()
  from public, anon, authenticated;
grant execute on function
  public.propose_availability(uuid, jsonb, text, text), public.confirm_availability(uuid, boolean, text, text),
  public.respond_offer(uuid, uuid, boolean, text, text), public.claim_shift(uuid, uuid, text, text),
  public.apply_rota_changes(uuid, jsonb), public.release_shift(uuid), public.reset_demo()
  to anon, authenticated;

select public.reset_demo();
