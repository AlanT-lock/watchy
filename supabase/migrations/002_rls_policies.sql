-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.user_media enable row level security;
alter table public.tv_progress enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.recommendations enable row level security;
alter table public.notifications_log enable row level security;
alter table public.tv_episodes_cache enable row level security;

-- profiles: public read, own write
create policy "Profiles are publicly readable" on public.profiles
  for select using (true);

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- user_media: own full access, public read if is_public
create policy "Users manage own library" on public.user_media
  for all using (auth.uid() = user_id);

create policy "Public library entries are readable" on public.user_media
  for select using (is_public = true);

-- tv_progress: own full access
create policy "Users manage own tv progress" on public.tv_progress
  for all using (
    auth.uid() = (
      select user_id from public.user_media where id = user_media_id
    )
  );

-- groups: members can read, owner can write
create policy "Group members can read groups" on public.groups
  for select using (
    id in (
      select group_id from public.group_members where user_id = auth.uid()
    )
  );

create policy "Authenticated users can create groups" on public.groups
  for insert with check (auth.uid() = owner_id);

create policy "Group owner can update group" on public.groups
  for update using (auth.uid() = owner_id);

-- group_members: members can read, authenticated can join
create policy "Group members can read membership" on public.group_members
  for select using (
    group_id in (
      select group_id from public.group_members where user_id = auth.uid()
    )
  );

create policy "Authenticated users can join groups" on public.group_members
  for insert with check (auth.uid() = user_id);

create policy "Members can leave groups" on public.group_members
  for delete using (auth.uid() = user_id);

-- recommendations: group members can read and write
create policy "Group members can read recommendations" on public.recommendations
  for select using (
    group_id in (
      select group_id from public.group_members where user_id = auth.uid()
    )
  );

create policy "Group members can post recommendations" on public.recommendations
  for insert with check (
    auth.uid() = user_id and
    group_id in (
      select group_id from public.group_members where user_id = auth.uid()
    )
  );

-- notifications_log: own read only
create policy "Users can read own notifications" on public.notifications_log
  for select using (auth.uid() = user_id);

-- tv_episodes_cache: service role only (cron uses service key)
create policy "Service role manages cache" on public.tv_episodes_cache
  for all using (auth.role() = 'service_role');
