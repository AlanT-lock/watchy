-- profiles (extends auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  avatar_url text,
  bio text,
  push_token text,
  created_at timestamptz not null default now()
);

-- user_media (personal library)
create table public.user_media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  status text not null check (status in ('to_watch', 'watching', 'done')),
  rating smallint check (rating between 1 and 5),
  review text,
  is_public boolean not null default true,
  updated_at timestamptz not null default now(),
  unique(user_id, tmdb_id)
);

create index user_media_user_status_idx on public.user_media(user_id, status);

-- tv_progress (row = episode watched)
create table public.tv_progress (
  id uuid primary key default gen_random_uuid(),
  user_media_id uuid not null references public.user_media(id) on delete cascade,
  season_number smallint not null,
  episode_number smallint not null,
  watched_at timestamptz not null default now(),
  unique(user_media_id, season_number, episode_number)
);

create index tv_progress_user_media_season_idx on public.tv_progress(user_media_id, season_number);

-- groups
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text unique not null,
  invite_link text unique not null default gen_random_uuid()::text,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- group_members
create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- recommendations
create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  message text,
  created_at timestamptz not null default now()
);

-- notifications_log (prevents duplicate push notifications)
create table public.notifications_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tmdb_id integer not null,
  type text not null check (type in ('new_episode', 'new_season')),
  season smallint,
  episode smallint,
  sent_at timestamptz not null default now(),
  unique(user_id, tmdb_id, type, season, episode)
);

-- tv_episodes_cache (for cron job)
create table public.tv_episodes_cache (
  tmdb_id integer primary key,
  last_episode_season smallint,
  last_episode_number smallint,
  last_air_date date,
  checked_at timestamptz not null default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
