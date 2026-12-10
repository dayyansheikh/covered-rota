-- Keep the group chat short: one-line broadcasts, and the live demo no longer
-- adds an extra Sunday broadcast (that shift is quietly covered instead).
-- The full start_demo_offer body applied to the live project replaces the one
-- in 0006: it is identical except for the block below, which runs straight
-- after seed_team, in place of the "broadcast the single offer" loop.

create or replace function public.broadcast_shift(p_shift uuid) returns void
language plpgsql set search_path = '' as $$
declare s public.shifts;
begin
  update public.shifts set status = 'open', offered_to = null, staff_id = null, updated_at = now() where id = p_shift returning * into s;
  delete from public.messages where shift_id = p_shift and kind = 'open_shift';
  perform public.say(s.team_id, null, 'out', 'group', 'open_shift',
    'Shift going: ' || public.shift_label(s.area, s.starts_at, s.ends_at) || '. Reply yes to take it.', s.id, false);
end $$;
revoke execute on function public.broadcast_shift(uuid) from public, anon, authenticated;

-- Inside start_demo_offer, after seed_team:
--
--   for s in select id from public.shifts where team_id = p_team and status = 'offered' loop
--     delete from public.messages where shift_id = s.id and kind in ('offer', 'open_shift');
--     update public.shifts set status = 'assigned', offered_to = null, updated_at = now(),
--       staff_id = (select id from public.staff where team_id = p_team and name = 'Jamal Idris')
--     where id = s.id;
--   end loop;
--   update public.messages m set body = 'Shift going: ' || public.shift_label(sh.area, sh.starts_at, sh.ends_at) || '. Reply yes to take it.'
--   from public.shifts sh where m.shift_id = sh.id and m.team_id = p_team and m.kind = 'open_shift';
--   update public.messages set body = 'Rota for next week is out. Subscribe to your calendar and it stays up to date.'
--   where team_id = p_team and kind = 'rota_published';
--   update public.messages set body = 'Hi team, availability for next week please. Reply however suits.'
--   where team_id = p_team and kind = 'availability_request';
