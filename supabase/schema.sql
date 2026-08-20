-- Weekly Planner — Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 실행하세요.

-- ────────────────────────────────
-- 1. 테이블
-- ────────────────────────────────

create table if not exists schedules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  title       text not null,
  start_time  time not null,
  end_time    time not null,
  created_at  timestamptz not null default now()
);

create table if not exists todos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  title       text not null,
  hour        int not null check (hour between 0 and 24),
  done        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- 주간 메모: 섹션별(goal/must/buy/note/next)로 한 행씩, 같은 주는 upsert로 덮어씀
create table if not exists memos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start  date not null,          -- 그 주 월요일 날짜
  section     text not null,          -- 'goal' | 'must' | 'buy' | 'note' | 'next'
  content     text not null default '',
  updated_at  timestamptz not null default now(),
  unique (user_id, week_start, section)
);

create index if not exists schedules_user_date_idx on schedules (user_id, date);
create index if not exists todos_user_date_idx on todos (user_id, date);
create index if not exists memos_user_week_idx on memos (user_id, week_start);

-- ────────────────────────────────
-- 2. Row Level Security — 이게 없으면 다른 사람 데이터가 그대로 보입니다
-- ────────────────────────────────

alter table schedules enable row level security;
alter table todos      enable row level security;
alter table memos      enable row level security;

create policy "own schedules only" on schedules
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own todos only" on todos
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own memos only" on memos
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ────────────────────────────────
-- 3. updated_at 자동 갱신 (memos)
-- ────────────────────────────────

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists memos_set_updated_at on memos;
create trigger memos_set_updated_at
  before update on memos
  for each row execute function set_updated_at();
