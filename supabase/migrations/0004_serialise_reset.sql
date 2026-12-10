-- Two visitors pressing Reset at the same moment used to seed the sample team twice.
create or replace function public.reset_demo() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  perform pg_advisory_xact_lock(hashtext('covered.reset_demo'));
  select id into v_team from public.teams where is_demo;
  if v_team is null then
    insert into public.teams (name, is_demo) values ('The Anchor (sample team)', true) returning id into v_team;
  end if;
  delete from public.proposals where team_id = v_team;
  perform public.seed_team(v_team);
  return v_team;
end $$;
