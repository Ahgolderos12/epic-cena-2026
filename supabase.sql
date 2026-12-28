-- EPIC CENA 2026 · Pegar entero en Supabase > SQL Editor > Run.
-- Se puede ejecutar más de una vez sin perder datos.
-- Las tablas están cerradas: la web solo puede usar las funciones de abajo,
-- que comprueban la sesión, el equipo y si las votaciones están abiertas.

create extension if not exists pgcrypto with schema extensions;

-- ───────────── Tablas ─────────────
create table if not exists teams (
  id text primary key, name text not null, pos int not null
);
create table if not exists players (
  id text primary key, name text not null, team_id text not null references teams(id),
  is_admin boolean not null default false, pin_hash text,
  fails int not null default 0, locked_until timestamptz
);
create table if not exists sessions (
  token uuid primary key default gen_random_uuid(),
  player_id text not null references players(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists dishes (
  team_id text primary key references teams(id),
  name text not null default '', description text not null default '',
  ingredients text not null default '', recipe text not null default '',
  danger int check (danger between 1 and 5), difficulty int check (difficulty between 1 and 5),
  excuse text not null default '',
  help_pct int check (help_pct between 0 and 100), help_who text not null default ''
);
create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  team_id text not null references teams(id), player_id text not null references players(id),
  path text not null unique, created_at timestamptz not null default now()
);
create table if not exists photo_likes (
  photo_id uuid references photos(id) on delete cascade, player_id text references players(id),
  primary key (photo_id, player_id)
);
create table if not exists votes (
  player_id text references players(id), team_id text references teams(id),
  score int not null check (score between 1 and 10),
  verdict text not null check (verdict in ('repito','rico','educacion','perro')),
  positive text not null, negative text not null, anonymous boolean not null default false,
  primary key (player_id, team_id)
);
create table if not exists award_votes (
  player_id text references players(id),
  award text check (award in ('presentacion','nombre','excusa')),
  team_id text not null references teams(id),
  primary key (player_id, award)
);
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  status text not null default 'preparando'
    check (status in ('preparando','votacion','cerrada','publicada'))
);

alter table teams enable row level security;
alter table players enable row level security;
alter table sessions enable row level security;
alter table dishes enable row level security;
alter table photos enable row level security;
alter table photo_likes enable row level security;
alter table votes enable row level security;
alter table award_votes enable row level security;
alter table settings enable row level security;
revoke all on teams, players, sessions, dishes, photos, photo_likes, votes, award_votes, settings
  from anon, authenticated;

-- ───────────── Equipos ─────────────
insert into teams (id, name, pos) values
  ('entrante','Entrante',1), ('segundo','Segundo',2), ('postre','Postre',3)
on conflict (id) do nothing;
insert into players (id, name, team_id, is_admin) values
  ('paula','Paula','entrante',false), ('joel','Joel','entrante',false), ('claudia','Claudia','entrante',false),
  ('maria','María','segundo',false), ('damaso','Dámaso','segundo',false), ('lucia','Lucía','segundo',false),
  ('claudiap','Claudia P','postre',false), ('alfonso','Alfonso','postre',true), ('nacho','Nacho','postre',false)
on conflict (id) do nothing;
insert into dishes (team_id) select id from teams on conflict do nothing;
insert into settings (id) values (1) on conflict do nothing;

-- ───────────── Funciones internas ─────────────
create or replace function _me(p_token uuid) returns players
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  select p.* into r from sessions s join players p on p.id = s.player_id where s.token = p_token;
  if r.id is null then raise exception 'SESION'; end if;
  return r;
end $$;

create or replace function _admin(p_token uuid) returns players
language plpgsql security definer set search_path = public, extensions as $$
declare r players;
begin
  r := _me(p_token);
  if not r.is_admin then raise exception 'Esto solo lo puede hacer el jefe de sala'; end if;
  return r;
end $$;

-- ───────────── Acceso ─────────────
create or replace function roster() returns json
language sql security definer set search_path = public, extensions as $$
  select json_agg(json_build_object('id',p.id,'name',p.name,'team_id',p.team_id,'has_pin',p.pin_hash is not null)
    order by t.pos, p.name) from players p join teams t on t.id = p.team_id;
$$;

create or replace function login(p_player text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r players; tk uuid;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then return json_build_object('error','El PIN son 4 números'); end if;
  select * into r from players where id = p_player for update;
  if r.id is null then return json_build_object('error','No te encuentro en la lista de invitados'); end if;
  if r.locked_until > now() then
    return json_build_object('error','Demasiados intentos. Espera un minuto.');
  end if;
  if r.pin_hash is null then
    update players set pin_hash = crypt(p_pin, gen_salt('bf')), fails = 0 where id = r.id;
  elsif r.pin_hash <> crypt(p_pin, r.pin_hash) then
    update players set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '1 minute' end where id = r.id;
    return json_build_object('error','Ese PIN no es. Si no te acuerdas, pídele al jefe de sala que lo borre.');
  else
    update players set fails = 0, locked_until = null where id = r.id;
  end if;
  insert into sessions (player_id) values (r.id) returning token into tk;
  return json_build_object('token', tk);
end $$;

-- ───────────── Lectura ─────────────
create or replace function get_state(p_token uuid) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  return json_build_object(
    'me', m.id,
    'status', (select status from settings),
    'players', (select json_agg(json_build_object('id',p.id,'name',p.name,'team_id',p.team_id,'is_admin',p.is_admin,
        'has_pin',p.pin_hash is not null,'voted',(select count(*) from votes v where v.player_id = p.id))
        order by t.pos, p.name) from players p join teams t on t.id = p.team_id),
    'dishes', (select json_agg(row_to_json(d)) from dishes d),
    'photos', (select coalesce(json_agg(json_build_object('id',f.id,'team_id',f.team_id,'player_id',f.player_id,'path',f.path,
        'likes',(select count(*) from photo_likes l where l.photo_id = f.id),
        'liked',exists(select 1 from photo_likes l where l.photo_id = f.id and l.player_id = m.id))
        order by f.created_at, f.id),'[]'::json) from photos f),
    'my_votes', (select coalesce(json_agg(row_to_json(v)),'[]'::json) from votes v where v.player_id = m.id),
    'my_awards', (select coalesce(json_object_agg(award, team_id),'{}'::json) from award_votes where player_id = m.id)
  );
end $$;

-- Los resultados solo salen para todos cuando el jefe de sala los publica.
-- El nombre de quien comenta en anónimo no sale nunca, ni siquiera para el jefe.
create or replace function get_results(p_token uuid) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare m players; st text;
begin
  m := _me(p_token);
  select status into st from settings;
  if st <> 'publicada' and not (m.is_admin and st = 'cerrada') then
    raise exception 'Los resultados siguen bajo llave';
  end if;
  return json_build_object(
    'votes', (select coalesce(json_agg(json_build_object('team_id',v.team_id,'score',v.score,'verdict',v.verdict,
        'positive',v.positive,'negative',v.negative,'author',case when v.anonymous then null else p.name end)
        order by md5(v.positive || v.negative || v.player_id)),'[]'::json) from votes v join players p on p.id = v.player_id),
    'critics', (select coalesce(json_agg(c),'[]'::json) from
        (select player_id, avg(score)::float as avg, count(*) as n from votes group by player_id) c),
    'awards', (select coalesce(json_agg(a),'[]'::json) from
        (select award, team_id, count(*) as n from award_votes group by award, team_id) a)
  );
end $$;

-- ───────────── Plato y fotos ─────────────
-- Solo cambia los campos que llegan, para que tres personas puedan editar a la vez.
create or replace function save_dish(p_token uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  if length(p_patch::text) > 20000 then raise exception 'Eso ya no es una receta, es una novela. Acórtalo.'; end if;
  update dishes set
    name = coalesce(left(p_patch->>'name',80), name),
    description = coalesce(p_patch->>'description', description),
    ingredients = coalesce(p_patch->>'ingredients', ingredients),
    recipe = coalesce(p_patch->>'recipe', recipe),
    danger = coalesce((p_patch->>'danger')::int, danger),
    difficulty = coalesce((p_patch->>'difficulty')::int, difficulty),
    excuse = coalesce(left(p_patch->>'excuse',200), excuse),
    help_pct = coalesce((p_patch->>'help_pct')::int, help_pct),
    help_who = coalesce(left(p_patch->>'help_who',60), help_who)
  where team_id = m.team_id;
end $$;

create or replace function add_photo(p_token uuid, p_team text, p_path text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  if p_path !~ '^[0-9a-f-]{36}\.jpg$' then raise exception 'Foto no válida'; end if;
  if (select count(*) from photos where player_id = m.id) >= 60 then
    raise exception 'Has llegado a 60 fotos. Borra alguna para subir más.';
  end if;
  insert into photos (team_id, player_id, path) values (p_team, m.id, p_path);
end $$;

create or replace function delete_photo(p_token uuid, p_photo uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  delete from photos where id = p_photo and (player_id = m.id or m.is_admin);
end $$;

create or replace function like_photo(p_token uuid, p_photo uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  if exists (select 1 from photos where id = p_photo and player_id = m.id) then
    raise exception 'Darte un corazón a ti mismo no vale';
  end if;
  if (select status from settings) in ('cerrada','publicada') then raise exception 'La votación está cerrada'; end if;
  if p_on then insert into photo_likes values (p_photo, m.id) on conflict do nothing;
  else delete from photo_likes where photo_id = p_photo and player_id = m.id; end if;
end $$;

-- ───────────── Votar ─────────────
create or replace function save_vote(p_token uuid, p_team text, p_score int, p_verdict text,
  p_positive text, p_negative text, p_anonymous boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  if (select status from settings) <> 'votacion' then raise exception 'La votación no está abierta'; end if;
  if p_team = m.team_id then raise exception 'A tu propio plato no le puedes votar'; end if;
  if coalesce(trim(p_positive),'') = '' or coalesce(trim(p_negative),'') = '' then
    raise exception 'Faltan el comentario bueno o el malo';
  end if;
  insert into votes values (m.id, p_team, p_score, p_verdict, left(trim(p_positive),140), left(trim(p_negative),140),
    coalesce(p_anonymous,false))
  on conflict (player_id, team_id) do update set score = excluded.score, verdict = excluded.verdict,
    positive = excluded.positive, negative = excluded.negative, anonymous = excluded.anonymous;
end $$;

create or replace function save_award(p_token uuid, p_award text, p_team text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m players;
begin
  m := _me(p_token);
  if (select status from settings) <> 'votacion' then raise exception 'La votación no está abierta'; end if;
  if p_team = m.team_id then raise exception 'A tu propio plato no le puedes votar'; end if;
  insert into award_votes values (m.id, p_award, p_team)
  on conflict (player_id, award) do update set team_id = excluded.team_id;
end $$;

-- ───────────── Jefe de sala ─────────────
create or replace function set_status(p_token uuid, p_status text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _admin(p_token);
  update settings set status = p_status where id = 1;
end $$;

create or replace function reset_pin(p_token uuid, p_player text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform _admin(p_token);
  update players set pin_hash = null, fails = 0, locked_until = null where id = p_player;
  delete from sessions where player_id = p_player;
end $$;

-- ───────────── Permisos ─────────────
revoke execute on function _me(uuid), _admin(uuid), roster(), login(text,text), get_state(uuid), get_results(uuid),
  save_dish(uuid,jsonb), add_photo(uuid,text,text), delete_photo(uuid,uuid), like_photo(uuid,uuid,boolean),
  save_vote(uuid,text,int,text,text,text,boolean), save_award(uuid,text,text), set_status(uuid,text),
  reset_pin(uuid,text) from public, anon, authenticated;
grant usage on schema public to anon;
grant execute on function roster(), login(text,text), get_state(uuid), get_results(uuid),
  save_dish(uuid,jsonb), add_photo(uuid,text,text), delete_photo(uuid,uuid), like_photo(uuid,uuid,boolean),
  save_vote(uuid,text,int,text,text,text,boolean), save_award(uuid,text,text), set_status(uuid,text),
  reset_pin(uuid,text) to anon;

-- ───────────── Almacén de fotos ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos','fotos',true,3145728,array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "epic cena subir fotos" on storage.objects;
create policy "epic cena subir fotos" on storage.objects for insert to anon with check (bucket_id = 'fotos');

notify pgrst, 'reload schema';
