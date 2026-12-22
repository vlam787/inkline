-- One-time rewards, recorded per board name so none pays twice on any device:
-- gifts (gift:<name>, such as gift:early-gilded), stars (ace:<stage>, srank:<song>) and one-time coins
-- (clear:<stage>, medal:<stage>:<medal>, pclear:<puzzle>). The primary key refuses a second row for the
-- same name and reward; the game reads back which rows were new and pays only those.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.claims (
  name text not null check (name ~ '^[A-Za-z0-9 _-]{1,16}$'),
  reward text not null check (reward ~ '^(gift:[a-z0-9-]{1,40}|ace:[a-z0-9.-]+|srank:[a-z0-9.-]+|clear:[a-z0-9.-]+|medal:[a-z0-9.-]+:(bronze|silver|gold|ace)|pclear:[a-z0-9.-]+)$'),
  created_at timestamptz not null default now(),
  primary key (name, reward)
);

alter table public.claims enable row level security;

-- anyone may add a claim and read claims; nobody can change or delete one
drop policy if exists "add a claim" on public.claims;
create policy "add a claim" on public.claims for insert to anon, authenticated with check (true);
drop policy if exists "read claims" on public.claims;
create policy "read claims" on public.claims for select to anon, authenticated using (true);

grant select, insert on public.claims to anon, authenticated;

-- gifts after the first (gift:ink5-2026-12-21 and later): tables made before then only allowed gift:early-gilded.
-- Run this on a table made earlier, so any gift:<name> is accepted:
alter table public.claims drop constraint if exists claims_reward_check;
alter table public.claims add constraint claims_reward_check check (reward ~ '^(gift:[a-z0-9-]{1,40}|ace:[a-z0-9.-]+|srank:[a-z0-9.-]+|clear:[a-z0-9.-]+|medal:[a-z0-9.-]+:(bronze|silver|gold|ace)|pclear:[a-z0-9.-]+)$');
