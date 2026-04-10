-- Fix: joining by invite code fails because RLS on groups
-- only allows reading groups you're already a member of.
-- Solution: security definer RPC that bypasses RLS.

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
