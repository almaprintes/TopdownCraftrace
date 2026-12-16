-- Additive RPCs for the friendly two-to-four driver room. Legacy LIVE4 helpers,
-- results, RLS, and PrediSync traffic are unchanged.
create function public.craftrace_live_v2_friendly_grid_course(
  p_room uuid, p_track text, p_laps integer, p_direction text, p_fill_ai boolean, p_ready boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.craftrace_live_v2_rooms;
  v_format integer := 2;
  v_capacity integer := 4;
begin
  if v_uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
  then raise exception 'Permanent account required'; end if;

  if p_track is null or p_laps is null or p_direction is null or p_fill_ai is null
     or p_laps not in (1,3,5,10,20)
  then raise exception 'Invalid friendly course'; end if;
  if p_track='jinamar-historico-v1' and p_laps=1 and p_direction='forward' and not p_fill_ai then
    v_format := 1;
    v_capacity := 2;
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
  where id=p_room and state='waiting' and expires_at>now() and car_id='helix_spark'
    and ((physics_version=2 and (capacity=4 or (capacity=2 and not fill_ai))) or
      (physics_version=1 and capacity=2 and not fill_ai and track_id='jinamar-historico-v1' and laps=1 and direction='forward'))
  for update;
  if not found then raise exception 'Friendly room unavailable'; end if;

  if p_ready is null then
    if v_room.host_id<>v_uid then raise exception 'Only host can change the course'; end if;
    if v_capacity=2 then
      if (select count(*) from public.craftrace_live_v2_members where room_id=p_room)>2
      then raise exception 'Jinamar only allows two drivers'; end if;
      -- A previous guest can leave an available hole before the remaining one.
      -- Seat zero belongs to the host; at most one other human remains here.
      update public.craftrace_live_v2_members set seat=1 where room_id=p_room and seat>=2;
    end if;
    if (v_room.track_id,v_room.laps,v_room.direction,v_room.physics_version,v_room.capacity,v_room.fill_ai)
       is distinct from (p_track,p_laps,p_direction,v_format,v_capacity,p_fill_ai) then
      update public.craftrace_live_v2_rooms
      set track_id=p_track,laps=p_laps,direction=p_direction,physics_version=v_format,capacity=v_capacity,fill_ai=p_fill_ai
      where id=p_room;
      update public.craftrace_live_v2_members set ready=false where room_id=p_room;
    end if;
  else
    if (v_room.track_id,v_room.laps,v_room.direction,v_room.physics_version,v_room.fill_ai)
       is distinct from (p_track,p_laps,p_direction,v_format,p_fill_ai)
    then raise exception 'The host changed the course'; end if;
    update public.craftrace_live_v2_members set ready=p_ready,last_seen=now()
    where room_id=p_room and user_id=v_uid;
    if not found then raise exception 'Friendly room unavailable'; end if;
  end if;
  return public.craftrace_live_v2_snapshot(p_room);
end;
$$;
revoke all on function public.craftrace_live_v2_friendly_grid_course(uuid,text,integer,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.craftrace_live_v2_friendly_grid_course(uuid,text,integer,text,boolean,boolean) to authenticated;

create function public.craftrace_live_v2_friendly_grid_start(
  p_room uuid, p_track text, p_laps integer, p_direction text, p_fill_ai boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.craftrace_live_v2_rooms;
begin
  if v_uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
  then raise exception 'Permanent account required'; end if;
  select * into v_room from public.craftrace_live_v2_rooms
  where id=p_room and state='waiting' and expires_at>now() and car_id='helix_spark'
    and ((physics_version=2 and (capacity=4 or (capacity=2 and not fill_ai))) or
      (physics_version=1 and capacity=2 and not fill_ai and track_id='jinamar-historico-v1' and laps=1 and direction='forward'))
  for update;
  if not found or v_room.host_id<>v_uid then raise exception 'Only waiting host can start'; end if;
  if (v_room.track_id,v_room.laps,v_room.direction,v_room.fill_ai)
     is distinct from (p_track,p_laps,p_direction,p_fill_ai)
  then raise exception 'The host changed the course'; end if;
  if (select count(*) from public.craftrace_live_v2_members where room_id=p_room)<2
  then raise exception 'At least two human drivers required'; end if;
  -- Same transaction and room lock: the established start routine enforces
  -- that every human is online and ready, then locks the grid once.
  return public.craftrace_live_v2_start(p_room);
end;
$$;
revoke all on function public.craftrace_live_v2_friendly_grid_start(uuid,text,integer,text,boolean) from public, anon, authenticated;
grant execute on function public.craftrace_live_v2_friendly_grid_start(uuid,text,integer,text,boolean) to authenticated;
