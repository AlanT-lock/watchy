-- ─── Fix 1: infinite recursion in group_members SELECT policy ─────────────────
-- The old policy queried group_members from within group_members → infinite loop.
-- Fix: only allow users to see their own membership rows (no self-reference).

drop policy if exists "Group members can read membership" on public.group_members;

create policy "Users can read own membership" on public.group_members
  for select using (user_id = auth.uid());


-- ─── Fix 2: join by invite code fails due to RLS on groups ────────────────────
-- A non-member cannot SELECT from groups (RLS blocks it), so looking up a group
-- by invite_code always returns 0 rows → "Code invalide" even with a valid code.
-- Fix: security definer RPC that bypasses RLS for the lookup + insert.

create or replace function public.join_group_by_code(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_id uuid;
begin
  select id into v_group_id
  from groups
  where invite_code = upper(trim(code));

  if v_group_id is null then
    raise exception 'Code invalide';
  end if;

  insert into group_members (group_id, user_id, role)
  values (v_group_id, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group_id;
end;
$$;
