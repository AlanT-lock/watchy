-- Add verified badge to profiles (for influencer accounts)
alter table public.profiles add column if not exists is_verified boolean not null default false;

-- follows table
create table public.follows (
  follower_id  uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id != following_id)
);

create index follows_follower_idx  on public.follows(follower_id);
create index follows_following_idx on public.follows(following_id);

alter table public.follows enable row level security;

create policy "Follows are publicly readable" on public.follows
  for select using (true);

create policy "Users can follow others" on public.follows
  for insert with check (auth.uid() = follower_id);

create policy "Users can unfollow" on public.follows
  for delete using (auth.uid() = follower_id);
