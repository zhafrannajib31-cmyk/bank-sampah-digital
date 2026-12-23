-- Tambahan: dipanggil FE (loadProfile fallback) untuk menautkan akun auth -> public.users by email.
begin;

drop function if exists public.link_my_account();
create function public.link_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then raise exception 'Tidak ada sesi Supabase Auth.'; end if;
  select email into v_email from auth.users where id = v_uid;
  if v_email is null then return; end if;

  update public.users
  set auth_user_id = v_uid, updated_at = now()
  where lower(email) = lower(v_email) and (auth_user_id is null or auth_user_id = v_uid);
end;
$$;

revoke all on function public.link_my_account() from public;
grant execute on function public.link_my_account() to authenticated;

commit;
