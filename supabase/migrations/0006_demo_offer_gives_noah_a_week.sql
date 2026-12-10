-- The live demo starts with Noah already on two shifts (Thursday and Saturday
-- bar), so his calendar reads like one person's week before he answers.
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
  for s in select id from public.shifts where team_id = p_team and status = 'offered' loop
    delete from public.messages where shift_id = s.id and kind = 'offer';
    perform public.broadcast_shift(s.id);
  end loop;
  update public.shifts set staff_id = v_noah, updated_at = now()
  where id in (
    select distinct on ((starts_at at time zone 'Europe/London')::date) id from public.shifts
    where team_id = p_team and area = 'Bar' and status = 'assigned'
      and ((starts_at at time zone 'Europe/London')::date - v_week) in (3, 5)
      and extract(hour from starts_at at time zone 'Europe/London') = 17
    order by (starts_at at time zone 'Europe/London')::date, id
  );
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
