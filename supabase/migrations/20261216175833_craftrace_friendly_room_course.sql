-- Narrow, additive RPC for the friendly two-driver room. Legacy LIVE4 helpers,
-- results, RLS, and PrediSync traffic are unchanged.
create function public.craftrace_live_v2_friendly_course(
  p_room uuid, p_track text, p_laps integer, p_direction text, p_ready boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.craftrace_live_v2_rooms;
  v_format integer := 2;
begin
  if v_uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
  then raise exception 'Permanent account required'; end if;

  if p_track is null or p_laps is null or p_direction is null
     or p_laps not in (1,3,5,10,20)
  then raise exception 'Invalid friendly course'; end if;
  if p_track='jinamar-historico-v1' and p_laps=1 and p_direction='forward' then
    v_format := 1;
  elsif not (
    (p_direction='forward' and p_track in (
      'karting-tenerife-horario','karting-americas','karting-canarias-4096',
      'santa-cruz','circuito-atlantico','siete-picos','speed-ring'
    )) or
    (p_direction='reverse' and p_track in (
      'karting-tenerife','karting-americas-inverso','karting-canarias-4096-inverso',
      'santa-cruz-inverso','circuito-atlantico-inverso','siete-picos-inverso'
    ))
  ) then raise exception 'Invalid friendly course'; end if;

  select * into v_room from public.craftrace_live_v2_rooms
  where id=p_room and state='waiting' and expires_at>now() and capacity=2
    and fill_ai=false and car_id='helix_spark'
    and (physics_version=2 or
      (physics_version=1 and track_id='jinamar-historico-v1' and laps=1 and direction='forward'))
  for update;
  if not found then raise exception 'Friendly room unavailable'; end if;

  if p_ready is null then
    if v_room.host_id<>v_uid then raise exception 'Only host can change the course'; end if;
    if (v_room.track_id,v_room.laps,v_room.direction,v_room.physics_version)
       is distinct from (p_track,p_laps,p_direction,v_format) then
      update public.craftrace_live_v2_rooms
      set track_id=p_track,laps=p_laps,direction=p_direction,physics_version=v_format
      where id=p_room;
      update public.craftrace_live_v2_members set ready=false where room_id=p_room;
    end if;
  else
    if (v_room.track_id,v_room.laps,v_room.direction,v_room.physics_version)
       is distinct from (p_track,p_laps,p_direction,v_format)
    then raise exception 'The host changed the course'; end if;
    update public.craftrace_live_v2_members set ready=p_ready,last_seen=now()
    where room_id=p_room and user_id=v_uid;
    if not found then raise exception 'Friendly room unavailable'; end if;
  end if;
  return public.craftrace_live_v2_snapshot(p_room);
end;
$$;
revoke all on function public.craftrace_live_v2_friendly_course(uuid,text,integer,text,boolean) from public, anon, authenticated;
grant execute on function public.craftrace_live_v2_friendly_course(uuid,text,integer,text,boolean) to authenticated;
