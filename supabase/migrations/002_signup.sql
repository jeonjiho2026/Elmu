-- 가입 Edge Function 전용: 접속 코드 확인 (service_role 만 호출 가능)
create or replace function public.verify_access_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  select code_hash into v_hash from public.access_codes where id = 1;
  if v_hash is null or extensions.crypt(coalesce(p_code, ''), v_hash) <> v_hash then
    perform pg_sleep(1);
    return false;
  end if;
  return true;
end;
$$;

revoke all on function public.verify_access_code(text) from public, anon, authenticated;
grant execute on function public.verify_access_code(text) to service_role;
