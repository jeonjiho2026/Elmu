-- 사이트 관리자 + 피아노 복수 그룹

alter table public.staff add column if not exists is_admin boolean not null default false;

-- 피아노 그룹을 여러 개 지정할 수 있게 (piano_group 은 첫 번째 그룹을 담아 둡니다)
alter table public.students add column if not exists piano_groups text[] not null default '{}';
update public.students set piano_groups = array[piano_group] where piano_group <> '' and piano_groups = '{}';

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.is_admin);
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

-- 접속 코드 변경은 관리자만
create or replace function public.change_access_code(p_new text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    return false;
  end if;
  if length(coalesce(p_new, '')) < 10 then
    raise exception '접속 코드는 10자 이상이어야 합니다';
  end if;
  insert into public.access_codes (id, code_hash)
  values (1, extensions.crypt(p_new, extensions.gen_salt('bf', 10)))
  on conflict (id) do update set code_hash = excluded.code_hash;
  return true;
end;
$$;

-- 비밀번호를 바꿔 준 계정의 기존 로그인을 끊습니다 (관리 Edge Function 전용)
create or replace function public.admin_revoke_sessions(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user;
$$;
revoke all on function public.admin_revoke_sessions(uuid) from public, anon, authenticated;
grant execute on function public.admin_revoke_sessions(uuid) to service_role;
