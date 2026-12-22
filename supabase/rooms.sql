-- Tournament rooms: the two replays each player shares with their room (their fastest run and their style pick),
-- so everyone can watch them in the show at the end. Rooms themselves live only in Realtime; nothing else is kept.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.room_runs (
  room text not null check (room ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$'),
  name text not null check (name ~ '^[A-Za-z0-9 _-]{1,16}$'),
  kind text not null check (kind in ('fast', 'style')),
  level text not null check (level ~ '^[a-z0-9.-]{1,40}$'),
  time real not null check (time > 0 and time < 3600),
  ghost jsonb not null check (octet_length(ghost::text) < 600000),
  created_at timestamptz not null default now(),
  primary key (room, name, kind)
);

alter table public.room_runs enable row level security;

-- anyone may share a replay and read a room's replays; nobody can change or delete one
drop policy if exists "share a room run" on public.room_runs;
create policy "share a room run" on public.room_runs for insert to anon, authenticated with check (true);
drop policy if exists "read room runs" on public.room_runs;
create policy "read room runs" on public.room_runs for select to anon, authenticated using (true);

grant select, insert on public.room_runs to anon, authenticated;

-- Optional, now and then: clear out finished rooms (the game only ever reads its own room's code).
-- delete from public.room_runs where created_at < now() - interval '1 day';
