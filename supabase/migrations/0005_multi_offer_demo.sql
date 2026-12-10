-- The live demo: Covered offers Noah two bar shifts at once and he picks one, both or neither.

create or replace function public.start_demo_offer(p_team uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_noah uuid;
  v_week date;
  s record;
  v_first uuid;
  v_labels text[] := '{}';
begin
  if not public.can_access_team(p_team) then raise exception 'not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('covered.team.' || p_team::text));
  delete from public.proposals where team_id = p_team;
  perform public.seed_team(p_team);
  select id into v_noah from public.staff where team_id = p_team and name = 'Noah Fischer';
  select week_start into v_week from public.teams where id = p_team;
  if v_noah is null then return 0; end if;
  -- The single offer the sample starts with goes to the group instead.
  for s in select id from public.shifts where team_id = p_team and status = 'offered' loop
    delete from public.messages where shift_id = s.id and kind = 'offer';
    perform public.broadcast_shift(s.id);
  end loop;
  for s in
    select * from public.shifts
    where team_id = p_team and area = 'Bar' and status = 'assigned'
      and ((starts_at at time zone 'Europe/London')::date - v_week) in (0, 1)
    order by starts_at
  loop
    update public.shifts set staff_id = null, status = 'offered', offered_to = v_noah, updated_at = now() where id = s.id;
    v_first := coalesce(v_first, s.id);
    v_labels := v_labels || (trim(to_char(s.starts_at at time zone 'Europe/London', 'Day')) || ' '
      || to_char(s.starts_at at time zone 'Europe/London', 'HH24:MI') || '–' || to_char(s.ends_at at time zone 'Europe/London', 'HH24:MI'));
  end loop;
  if v_first is null then return 0; end if;
  perform public.say(p_team, v_noah, 'out', 'whatsapp', 'offer',
    'Hi Noah, I have ' || array_to_string(v_labels, ' and ') || ' going on the bar. Which can you take? Or both?', v_first, true);
  return array_length(v_labels, 1);
end $$;

-- p_days: weekday indexes (0 = Monday) the person will take. Anything they
-- leave goes to the group.
create or replace function public.answer_offers(p_staff uuid, p_days integer[], p_body text default null, p_channel text default 'whatsapp') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
  v_name text;
  v_week date;
  s record;
  v_any boolean := false;
  v_taken text[] := '{}';
begin
  select team_id, split_part(name, ' ', 1) into v_team, v_name from public.staff where id = p_staff;
  if v_team is null or not public.can_access_team(v_team) then raise exception 'not allowed'; end if;
  select week_start into v_week from public.teams where id = v_team;
  perform public.say(v_team, p_staff, 'in', p_channel, 'offer_reply', coalesce(nullif(trim(p_body), ''), 'OK'), null, true);
  for s in
    select * from public.shifts where team_id = v_team and status = 'offered' and offered_to = p_staff order by starts_at for update
  loop
    v_any := true;
    if ((s.starts_at at time zone 'Europe/London')::date - v_week) = any (coalesce(p_days, '{}'))
       and not exists (select 1 from public.shifts o where o.staff_id = p_staff and o.starts_at < s.ends_at and o.ends_at > s.starts_at) then
      update public.shifts set staff_id = p_staff, status = 'assigned', offered_to = null, updated_at = now() where id = s.id;
      v_taken := v_taken || public.shift_label(s.area, s.starts_at, s.ends_at);
    else
      perform public.broadcast_shift(s.id);
    end if;
  end loop;
  if not v_any then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'Nothing is on offer right now, ' || v_name || '.', null, true);
    return 0;
  end if;
  if array_length(v_taken, 1) is null then
    perform public.say(v_team, p_staff, 'out', p_channel, 'ack', 'No problem. I''ve offered them to the group.', null, true);
    return 0;
  end if;
  perform public.say(v_team, p_staff, 'out', p_channel, 'change_notice',
    'Done. You''re on ' || array_to_string(v_taken, ' and ') || '. Make sure you''re subscribed to your calendar so you see every change as it happens.', null, true);
  return array_length(v_taken, 1);
end $$;

grant execute on function public.start_demo_offer(uuid), public.answer_offers(uuid, integer[], text, text) to anon, authenticated;
