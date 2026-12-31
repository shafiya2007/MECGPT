-- CampusGPT Placement Module (Supabase / PostgreSQL)
-- Preserves all existing college tables and authentication.
-- Reuses public.current_user_role(), public.current_user_linked_id(), and public.current_user_dept_code().

create table if not exists placement_companies (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  role_title text not null,
  package_lpa numeric(6,2),
  location text,
  drive_date date,
  application_deadline date,
  eligible_depts text[] not null default array[]::text[],
  min_cgpa numeric(4,2) default 0,
  max_backlogs int default 0,
  selection_process text,
  official_link text,
  notes text,
  verified boolean not null default true,
  created_by text not null,
  created_by_role text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_placement_companies_drive_date on placement_companies (drive_date);
create index if not exists idx_placement_companies_verified on placement_companies (verified);

create table if not exists placement_question_bank (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('aptitude', 'coding', 'interview')),
  topic text not null,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  question_text text not null,
  options jsonb, -- array of 4 strings for aptitude
  correct_option int check (correct_option is null or (correct_option >= 0 and correct_option <= 3)),
  explanation text not null,
  starter_code text,
  source text not null default 'ai_generated' check (source in ('ai_generated', 'manual')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'published')),
  content_hash text unique not null,
  created_by text not null,
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_placement_qb_lookup on placement_question_bank (category, topic, difficulty, status);

create table if not exists placement_resumes (
  id uuid primary key default gen_random_uuid(),
  student_id text not null,
  filename text not null,
  extracted_text text not null,
  analysis jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_placement_resumes_student on placement_resumes (student_id);

create table if not exists placement_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id text not null,
  dept_code text,
  category text not null check (category in ('aptitude', 'coding', 'interview')),
  topic text not null,
  score numeric(5,2) not null default 0,
  max_score numeric(5,2) not null default 100,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_placement_attempts_student on placement_attempts (student_id, category);

create table if not exists placement_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_placement_audit_created on placement_audit_logs (created_at desc);

-- Row Level Security
alter table placement_companies enable row level security;
alter table placement_question_bank enable row level security;
alter table placement_resumes enable row level security;
alter table placement_attempts enable row level security;
alter table placement_audit_logs enable row level security;

-- Verified companies: all authenticated users can read verified entries; only faculty/hod/admin can write
create policy "placement_companies_select" on placement_companies for select to authenticated
  using (verified = true or public.current_user_role() in ('faculty', 'hod', 'admin'));
create policy "placement_companies_write" on placement_companies for all to authenticated
  using (public.current_user_role() in ('faculty', 'hod', 'admin'))
  with check (public.current_user_role() in ('faculty', 'hod', 'admin'));

-- Question bank: students read only approved/published; staff can manage all
create policy "placement_qb_select" on placement_question_bank for select to authenticated
  using (status in ('approved', 'published') or public.current_user_role() in ('faculty', 'hod', 'admin'));
create policy "placement_qb_insert" on placement_question_bank for insert to authenticated
  with check (public.current_user_role() in ('student', 'faculty', 'hod', 'admin'));
create policy "placement_qb_update" on placement_question_bank for update to authenticated
  using (public.current_user_role() in ('faculty', 'hod', 'admin'));
create policy "placement_qb_delete" on placement_question_bank for delete to authenticated
  using (public.current_user_role() in ('faculty', 'hod', 'admin'));

-- Resumes: strictly student owner or admin
create policy "placement_resumes_select" on placement_resumes for select to authenticated
  using (student_id = public.current_user_linked_id() or public.current_user_role() = 'admin');
create policy "placement_resumes_insert" on placement_resumes for insert to authenticated
  with check (student_id = public.current_user_linked_id());
create policy "placement_resumes_delete" on placement_resumes for delete to authenticated
  using (student_id = public.current_user_linked_id() or public.current_user_role() = 'admin');

-- Attempts: student owns their records; HOD reads their dept; admin reads all
create policy "placement_attempts_select" on placement_attempts for select to authenticated
  using (
    student_id = public.current_user_linked_id()
    or public.current_user_role() = 'admin'
    or (public.current_user_role() = 'hod' and dept_code = public.current_user_dept_code())
  );
create policy "placement_attempts_insert" on placement_attempts for insert to authenticated
  with check (student_id = public.current_user_linked_id());

-- Audit logs: staff read only; insert from authenticated server flow
create policy "placement_audit_select" on placement_audit_logs for select to authenticated
  using (public.current_user_role() in ('hod', 'admin'));
create policy "placement_audit_insert" on placement_audit_logs for insert to authenticated
  with check (public.current_user_role() in ('faculty', 'hod', 'admin'));
