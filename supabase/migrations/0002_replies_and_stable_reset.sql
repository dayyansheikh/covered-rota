-- Smarter replies ("when?", "I can do half") and a reset that keeps
-- everyone's calendar link alive.

-- "When?" about an open shift: answer with the details.
create or replace function public.ask_shift(p_shift uuid, p_staff uuid, p_body text default 'When?', p_channel text default 'whatsapp') returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
  v_team uuid;
  v_name text;
  v_hours text;
begin
  select * into s from public.shifts where id = p_shift;
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if s.id is null or v_team is null or s.team_id <> v_team or not public.can_access_team(v_team) then
    raise exception 'not allowed';
  end if;
  v_hours := regexp_replace(round((extract(epoch from (s.ends_at - s.starts_at)) / 3600)::numeric, 1)::text, '\.0$', '');
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'in', left(p_channel, 20), 'question', left(coalesce(nullif(trim(p_body), ''), 'When?'), 200), p_shift);
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'out', left(p_channel, 20), 'ack',
    case when s.status = 'open'
      then 'It''s ' || public.shift_label(s.area, s.starts_at, s.ends_at) || ', ' || v_hours
        || ' hours. Reply "yes" to take it, or "half" if you can only do part of it.'
      else 'That one (' || public.shift_label(s.area, s.starts_at, s.ends_at) || ') has already gone, ' || v_name || '.'
    end, p_shift);
  return s.status = 'open';
end $$;

-- "I can do half": split the shift down the middle, give this person their
-- half and relist the rest straight away.
create or replace function public.claim_half(p_shift uuid, p_staff uuid, p_second boolean default false, p_body text default 'I can do half', p_channel text default 'whatsapp') returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.shifts;
  v_team uuid;
  v_name text;
  v_mid timestamptz;
  v_from timestamptz;
  v_to timestamptz;
  v_rest_from timestamptz;
  v_rest_to timestamptz;
  v_new uuid;
begin
  select * into s from public.shifts where id = p_shift for update;
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if s.id is null or v_team is null or s.team_id <> v_team or not public.can_access_team(v_team) then
    raise exception 'not allowed';
  end if;
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'in', left(p_channel, 20), 'claim', left(coalesce(nullif(trim(p_body), ''), 'I can do half'), 200), p_shift);
  if s.status <> 'open' then
    insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
    values (v_team, p_staff, 'out', left(p_channel, 20), 'ack', 'Sorry ' || v_name || ', that one has just gone.', p_shift);
    return false;
  end if;
  if s.ends_at - s.starts_at < interval '2 hours' then
    insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
    values (v_team, p_staff, 'out', left(p_channel, 20), 'ack', 'That shift is too short to split. Reply "yes" to take all of it.', p_shift);
    return false;
  end if;
  v_mid := date_bin(interval '30 minutes', s.starts_at + (s.ends_at - s.starts_at) / 2, s.starts_at);
  if p_second then
    v_from := v_mid; v_to := s.ends_at; v_rest_from := s.starts_at; v_rest_to := v_mid;
  else
    v_from := s.starts_at; v_to := v_mid; v_rest_from := v_mid; v_rest_to := s.ends_at;
  end if;
  if exists (select 1 from public.shifts o where o.staff_id = p_staff and o.starts_at < v_to and o.ends_at > v_from) then
    insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
    values (v_team, p_staff, 'out', left(p_channel, 20), 'ack', 'You''re already on a shift that overlaps that half, so I''ve left it open.', p_shift);
    return false;
  end if;
  update public.shifts set starts_at = v_from, ends_at = v_to, staff_id = p_staff, status = 'assigned', updated_at = now() where id = p_shift;
  insert into public.shifts (team_id, area, starts_at, ends_at) values (v_team, s.area, v_rest_from, v_rest_to) returning id into v_new;
  delete from public.messages where shift_id = p_shift and kind = 'open_shift';
  insert into public.messages (team_id, staff_id, direction, channel, kind, body, shift_id)
  values (v_team, p_staff, 'out', left(p_channel, 20), 'change_notice',
    'Done. You''re on ' || public.shift_label(s.area, v_from, v_to) || '. I''ve relisted the other half. Your calendar has updated.', p_shift);
  insert into public.messages (team_id, direction, channel, kind, body, shift_id)
  values (v_team, 'out', 'group', 'system', v_name || ' has taken half: ' || public.shift_label(s.area, v_from, v_to) || '.', p_shift);
  insert into public.messages (team_id, direction, channel, kind, body, shift_id)
  values (v_team, 'out', 'group', 'open_shift',
    'Shift going: ' || public.shift_label(s.area, v_rest_from, v_rest_to) || '. Reply "I''ll take it" and it''s yours.', v_new);
  return true;
end $$;

grant execute on function public.ask_shift(uuid, uuid, text, text), public.claim_half(uuid, uuid, boolean, text, text) to anon, authenticated;

-- Reset keeps the staff rows, so ids and calendar tokens survive and a
-- subscribed calendar never breaks. Only shifts, availability and messages go.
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
  delete from public.availability where team_id = p_team;
  update public.teams set week_start = v_week where id = p_team;

  insert into public.staff (team_id, name, role, channel, colour)
  select p_team, v.name, v.role, v.channel, v.colour
  from (values
    ('Maya Okafor',  'Bar',   'whatsapp', '#f97316'),
    ('Tom Brennan',  'Bar',   'imessage', '#0ea5e9'),
    ('Callum Reid',  'Bar',   'whatsapp', '#22c55e'),
    ('Jamal Idris',  'Bar',   'sms',      '#a855f7'),
    ('Noah Fischer', 'Bar',   'email',    '#ef4444'),
    ('Priya Nair',   'Floor', 'email',    '#eab308'),
    ('Ellie Watts',  'Floor', 'imessage', '#ec4899'),
    ('Sofia Marin',  'Floor', 'whatsapp', '#14b8a6')
  ) as v(name, role, channel, colour)
  where not exists (select 1 from public.staff s where s.team_id = p_team and s.name = v.name);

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

revoke execute on function public.seed_team(uuid) from public, anon, authenticated;
select public.reset_demo();
