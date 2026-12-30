-- ELMU Mock Exam Manager : 초기 스키마
-- 모든 데이터는 "로그인 + 접속 코드를 입력한 직원(staff)"만 읽고 쓸 수 있습니다.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
grant usage on schema private to authenticated;

-- 직원 목록
create table public.staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text,
  created_at timestamptz not null default now()
);

-- 접속 코드(해시만 저장). 정책이 없으므로 API 로는 읽을 수 없습니다.
create table public.access_codes (
  id        int primary key default 1 check (id = 1),
  code_hash text not null
);

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.staff s where s.user_id = (select auth.uid()));
$$;
revoke all on function private.is_staff() from public;
grant execute on function private.is_staff() to authenticated;

-- 전체 학생 명부
create table public.students (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (length(btrim(name)) > 0),
  grade            text not null default '',
  gender           text not null default '' check (gender in ('', '남', '여')),
  school           text not null default '',
  phone            text not null default '',
  listening_groups text[] not null default '{}',
  piano_group      text not null default '',
  memo             text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- 모의고사(회차별 1행). 응시자·좌석·시간표는 data(JSON)에 그 회차 상태 그대로 보관
create table public.exams (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default '',
  exam_date  date not null,
  data       jsonb not null default '{}'::jsonb,
  version    integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exams_date_idx on public.exams (exam_date desc);

-- 공통 설정(1행)
create table public.app_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger students_touch before update on public.students
  for each row execute function private.touch_updated_at();
create trigger exams_touch before update on public.exams
  for each row execute function private.touch_updated_at();
create trigger settings_touch before update on public.app_settings
  for each row execute function private.touch_updated_at();

alter table public.staff        enable row level security;
alter table public.access_codes enable row level security;
alter table public.students     enable row level security;
alter table public.exams        enable row level security;
alter table public.app_settings enable row level security;

revoke all on public.staff, public.access_codes, public.students,
              public.exams, public.app_settings from anon, authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.students, public.exams, public.app_settings to authenticated;

create policy staff_read_self on public.staff
  for select to authenticated using (user_id = (select auth.uid()));

create policy students_staff on public.students
  for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy exams_staff on public.exams
  for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

create policy settings_staff on public.app_settings
  for all to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- 접속 코드로 직원 등록
create or replace function public.join_staff(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_hash text;
begin
  if v_uid is null then
    return false;
  end if;
  select code_hash into v_hash from public.access_codes where id = 1;
  if v_hash is null or extensions.crypt(coalesce(p_code, ''), v_hash) <> v_hash then
    perform pg_sleep(1);
    return false;
  end if;
  insert into public.staff (user_id, email)
  values (v_uid, (select u.email from auth.users u where u.id = v_uid))
  on conflict (user_id) do nothing;
  return true;
end;
$$;

-- 접속 코드 변경(직원만)
create or replace function public.change_access_code(p_new text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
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

revoke all on function public.join_staff(text) from public, anon;
revoke all on function public.change_access_code(text) from public, anon;
grant execute on function public.join_staff(text) to authenticated;
grant execute on function public.change_access_code(text) to authenticated;
