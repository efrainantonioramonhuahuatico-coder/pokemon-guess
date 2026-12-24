create table pokemon(id int primary key,name text,gen int,types text[],color text,height numeric,weight numeric);
create table rooms(code text primary key,host uuid,mode text,rounds int,round int default 0,status text default 'lobby',ends_at timestamptz,reveal text,first_name text);
create table decks(code text primary key references rooms on delete cascade,ids int[]);
create table players(code text references rooms on delete cascade,uid uuid,name text,avatar text,score int default 0,correct int default 0,streak int default 0,best int default 0,answered_round int default 0,hints int default 0,hint_round int default 0,primary key(code,uid));
create table results(uid uuid,name text,score int,correct int,rounds int,won boolean,best int,created_at timestamptz default now());

create function is_member(c text) returns boolean language sql security definer set search_path=public as
$$select exists(select 1 from players where code=c and uid=auth.uid())$$;
alter table pokemon enable row level security;
alter table rooms enable row level security;
alter table decks enable row level security;
alter table players enable row level security;
alter table results enable row level security;
create policy a on pokemon for select using(true);
create policy b on rooms for select using(is_member(code));
create policy c on players for select using(is_member(code));
alter publication supabase_realtime add table rooms,players;

create view ranking_global as select uid,(array_agg(name order by created_at desc))[1] name,sum(score) points,count(*) filter(where won) wins,count(*) games,round(100.0*sum(correct)/sum(rounds)) accuracy,max(best) best from results group by uid;
create view ranking_semanal as select uid,(array_agg(name order by created_at desc))[1] name,sum(score) points,count(*) filter(where won) wins,count(*) games,round(100.0*sum(correct)/sum(rounds)) accuracy,max(best) best from results where created_at>now()-interval '7 days' group by uid;

create function norm(t text) returns text language sql immutable as
$$select regexp_replace(translate(lower(t),'áéíóúüñ♀♂ÁÉÍÓÚÜÑ','aeiouunfmaeiouun'),'[^a-z0-9]','','g')$$;

create function join_room(p_code text,p_name text,p_avatar text) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not exists(select 1 from rooms where code=p_code) then raise exception 'La sala no existe'; end if;
  insert into players(code,uid,name,avatar) values(p_code,auth.uid(),left(p_name,16),left(p_avatar,4))
  on conflict(code,uid) do update set name=excluded.name,avatar=excluded.avatar;
end$$;

create function create_room(p_name text,p_avatar text,p_mode text,p_rounds int) returns text language plpgsql security definer set search_path=public as $$
declare c text:=upper(substr(md5(random()::text),1,6)); n int:=least(greatest(p_rounds,1),20);
begin
  insert into rooms(code,host,mode,rounds) values(c,auth.uid(),p_mode,n);
  insert into decks select c,array(select id from pokemon order by random() limit n);
  perform join_room(c,p_name,p_avatar);
  return c;
end$$;

create function next_round(p_code text) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where code=p_code for update;
  if r.host is distinct from auth.uid() or r.status not in('lobby','reveal') then return; end if;
  if r.round>=r.rounds then
    update rooms set status='finished' where code=p_code;
    insert into results(uid,name,score,correct,rounds,won,best)
      select uid,name,score,correct,r.rounds,
        score>0 and score=(select max(score) from players where code=p_code) and (select count(*) from players where code=p_code)>1,best
      from players where code=p_code;
  else
    update players set streak=0 where code=p_code and answered_round<r.round;
    update rooms set status='playing',round=r.round+1,reveal=null,first_name=null,
      ends_at=now()+make_interval(secs=>case when r.mode='dificil' then 12 else 25 end) where code=p_code;
  end if;
end$$;

create function end_round(p_code text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_member(p_code) then return; end if;
  update rooms set status='reveal',reveal=(select p.name from decks d join pokemon p on p.id=d.ids[rooms.round] where d.code=p_code)
  where code=p_code and status='playing' and (ends_at<=now() or not exists(select 1 from players where code=p_code and answered_round<rooms.round));
end$$;

create function guess(p_code text,p_answer text) returns jsonb language plpgsql security definer set search_path=public as $$
declare r rooms; me players; target text; pts int; secs int;
begin
  select * into r from rooms where code=p_code for update;
  select * into me from players where code=p_code and uid=auth.uid();
  if me.uid is null or r.status<>'playing' or now()>r.ends_at or me.answered_round=r.round then raise exception 'Ya no puedes responder en esta ronda'; end if;
  select p.name into target from decks d join pokemon p on p.id=d.ids[r.round] where d.code=p_code;
  if norm(p_answer)<>norm(target) then return '{"ok":false}'; end if;
  secs:=case when r.mode='dificil' then 12 else 25 end;
  pts:=100+floor(50*extract(epoch from r.ends_at-now())/secs)+case when r.first_name is null then 50 else 0 end;
  if me.hint_round=r.round then pts:=greatest(pts-20*me.hints,10); end if;
  pts:=round(pts*(1+0.1*least(me.streak,5)));
  update players set score=score+pts,correct=correct+1,streak=streak+1,best=greatest(best,streak+1),answered_round=r.round where code=p_code and uid=me.uid;
  update rooms set first_name=coalesce(first_name,me.name) where code=p_code;
  perform end_round(p_code);
  return jsonb_build_object('ok',true,'points',pts);
end$$;

create function hint(p_code text) returns text language plpgsql security definer set search_path=public as $$
declare r rooms; p pokemon; n int;
begin
  select * into r from rooms where code=p_code;
  if r.status<>'playing' or r.mode='dificil' or not is_member(p_code) then raise exception 'No hay pistas ahora'; end if;
  update players set hints=case when hint_round=r.round then least(hints+1,5) else 1 end,hint_round=r.round where code=p_code and uid=auth.uid() returning hints into n;
  select pk.* into p from decks d join pokemon pk on pk.id=d.ids[r.round] where d.code=p_code;
  return case n when 1 then 'Generación '||p.gen when 2 then 'Tipo: '||array_to_string(p.types,' / ') when 3 then 'Color: '||p.color
    when 4 then 'Altura: '||p.height||' m, peso: '||p.weight||' kg' else 'Empieza por '||left(p.name,1) end;
end$$;

create function restart(p_code text) returns void language plpgsql security definer set search_path=public as $$
declare r rooms;
begin
  select * into r from rooms where code=p_code for update;
  if r.host is distinct from auth.uid() or r.status<>'finished' then return; end if;
  update decks set ids=array(select id from pokemon order by random() limit r.rounds) where code=p_code;
  update players set score=0,correct=0,streak=0,best=0,answered_round=0,hints=0,hint_round=0 where code=p_code;
  update rooms set status='lobby',round=0,reveal=null,first_name=null where code=p_code;
end$$;
