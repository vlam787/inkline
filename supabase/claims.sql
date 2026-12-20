-- One-time rewards, recorded per board name so none pays twice on any device:
-- the early players' gift (gift:early-gilded), stars (ace:<stage>, srank:<song>) and one-time coins
-- (clear:<stage>, medal:<stage>:<medal>, pclear:<puzzle>). The primary key refuses a second row for the
-- same name and reward; the game reads back which rows were new and pays only those.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.claims (
  name text not null check (name ~ '^[A-Za-z0-9 _-]{1,16}$'),
  reward text not null check (reward ~ '^(gift:early-gilded|ace:[a-z0-9.-]+|srank:[a-z0-9.-]+|clear:[a-z0-9.-]+|medal:[a-z0-9.-]+:(bronze|silver|gold|ace)|pclear:[a-z0-9.-]+)$'),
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
