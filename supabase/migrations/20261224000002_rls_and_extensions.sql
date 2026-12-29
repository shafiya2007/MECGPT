-- Phase 1 Migration: Complete SRS tables, RLS policies for all tables & roles,
-- append-only audit logging, business rule config table, and visibility-before-ranking RAG RPC.
-- Reuses sql/schema.sql without breaking existing columns or seed.mjs / ingest_knowledge.mjs.

-- 1. Extend existing tables with SRS metadata (safe defaults keep demo scripts working)
alter table documents
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'students', 'faculty', 'hod', 'admin', 'department')),
  add column if not exists dept_code text references departments(dept_code),
  add column if not exists version int not null default 1,
  add column if not exists status text not null default 'ready'
    check (status in ('queued', 'indexing', 'ready', 'needs_ocr', 'failed')),
  add column if not exists failure_reason text,
  add column if not exists is_active boolean not null default true,
  add column if not exists uploaded_by uuid references users(id);

alter table chat_sessions
  add column if not exists title text not null default 'New conversation',
  add column if not exists updated_at timestamptz not null default now();

alter table chat_messages
  add column if not exists rating text check (rating in ('helpful', 'not_helpful')),
  add column if not exists voice_input boolean not null default false;

-- 2. New SRS-required tables
create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references users(id),
  is_demo boolean not null default true
);

insert into app_settings (key, value, description, is_demo) values
  ('attendance_threshold_pct', '75', 'BR-01: Minimum attendance percentage required for exams', true),
  ('condonation_min_pct', '65', 'BR-02: Minimum attendance percentage eligible for HOD condonation', true),
  ('internal_max_marks', '50', 'BR-03: Maximum score per internal test', true),
  ('assignment_late_days_max', '3', 'BR-04: Maximum late submission window in days', true),
  ('assignment_late_penalty_pct', '10', 'BR-04: Late submission penalty percentage', true),
  ('fee_due_date', '"2027-01-15"', 'BR-05: Semester fee due date', true),
  ('fee_late_per_day_inr', '100', 'BR-05: Late fee charged per day after due date', true),
  ('medical_leave_cert_days', '5', 'BR-06: Days above which a medical certificate is required', true),
  ('merit_waiver_avg_pct', '85', 'BR-08: Semester average required for merit tuition waiver', true),
  ('merit_waiver_pct', '10', 'BR-08: Merit scholarship tuition waiver percentage', true),
  ('chat_retention_months', '12', 'FR-CHAT-11: Default chat history retention window', true),
  ('allowed_email_domains', '["dit.example.edu", "student.dit.example.edu", "shacollege.edu.in"]', 'FR-AUTH-09: Allowed institutional sign-in domains', true)
on conflict (key) do nothing;

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE', 'SUPPORT_VIEW', 'AUTH_EVENT', 'EXPORT')),
  table_name text not null,
  record_key text not null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_created_at on audit_logs (created_at desc);
create index if not exists idx_audit_logs_table_name on audit_logs (table_name);

-- Append-only guard for audit_logs (FR-ADM-06)
create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_audit_logs_no_update on audit_logs;
create trigger trg_audit_logs_no_update
  before update or delete on audit_logs
  for each row execute function public.prevent_audit_mutation();

-- Automatic audit logging trigger for sensitive academic & fee edits (FR-STU-07)
create or replace function public.log_sensitive_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  if tg_op = 'DELETE' then
    v_key := coalesce(
      to_jsonb(old)->>'leave_id',
      to_jsonb(old)->>'receipt_no',
      (to_jsonb(old)->>'reg_no') || ':' || coalesce(to_jsonb(old)->>'subject_code', to_jsonb(old)->>'semester', ''),
      'unknown'
    );
    insert into audit_logs (actor_id, action, table_name, record_key, old_value, new_value)
    values (auth.uid(), 'DELETE', tg_table_name, v_key, to_jsonb(old), null);
    return old;
  elsif tg_op = 'UPDATE' then
    v_key := coalesce(
      to_jsonb(new)->>'leave_id',
      to_jsonb(new)->>'receipt_no',
      (to_jsonb(new)->>'reg_no') || ':' || coalesce(to_jsonb(new)->>'subject_code', to_jsonb(new)->>'semester', ''),
      'unknown'
    );
    insert into audit_logs (actor_id, action, table_name, record_key, old_value, new_value)
    values (auth.uid(), 'UPDATE', tg_table_name, v_key, to_jsonb(old), to_jsonb(new));
    return new;
  else
    v_key := coalesce(
      to_jsonb(new)->>'leave_id',
      to_jsonb(new)->>'receipt_no',
      (to_jsonb(new)->>'reg_no') || ':' || coalesce(to_jsonb(new)->>'subject_code', to_jsonb(new)->>'semester', ''),
      'unknown'
    );
    insert into audit_logs (actor_id, action, table_name, record_key, old_value, new_value)
    values (auth.uid(), 'INSERT', tg_table_name, v_key, null, to_jsonb(new));
    return new;
  end if;
end;
$$;

drop trigger if exists trg_audit_attendance on attendance_records;
create trigger trg_audit_attendance
  after insert or update or delete on attendance_records
  for each row execute function public.log_sensitive_change();

drop trigger if exists trg_audit_marks on internal_marks;
create trigger trg_audit_marks
  after insert or update or delete on internal_marks
  for each row execute function public.log_sensitive_change();

drop trigger if exists trg_audit_fee_ledger on fee_ledger;
create trigger trg_audit_fee_ledger
  after insert or update or delete on fee_ledger
  for each row execute function public.log_sensitive_change();

drop trigger if exists trg_audit_fee_payments on fee_payments;
create trigger trg_audit_fee_payments
  after insert or update or delete on fee_payments
  for each row execute function public.log_sensitive_change();

drop trigger if exists trg_audit_leave on leave_records;
create trigger trg_audit_leave
  after insert or update or delete on leave_records
  for each row execute function public.log_sensitive_change();

-- Privacy consent & DPDP Act 2023 tables (NFR-PRV-01, NFR-PRV-05, NFR-PRV-06)
create table if not exists privacy_consents (
  user_id uuid primary key references users(id) on delete cascade,
  policy_version text not null default '1.0',
  accepted_at timestamptz not null default now()
);

create table if not exists data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  request_type text not null check (request_type in ('correction', 'erasure', 'grievance', 'access')),
  description text not null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved', 'rejected')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists notification_preferences (
  user_id uuid not null references users(id) on delete cascade,
  category text not null check (category in ('attendance', 'fees', 'exams', 'assignments', 'notes', 'events')),
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  primary key (user_id, category),
  -- FR-NTF-04: Fee due and examination notifications cannot be muted
  constraint chk_non_mutable_categories check (
    category not in ('fees', 'exams') or in_app_enabled = true
  )
);

-- 3. SECURITY DEFINER helper functions (avoids RLS recursion)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.current_user_linked_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select linked_id from public.users where id = auth.uid();
$$;

create or replace function public.current_user_dept_code()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select dept_code from public.faculty where faculty_id = (select linked_id from public.users where id = auth.uid())),
    (select dept_code from public.students where reg_no = (select linked_id from public.users where id = auth.uid()))
  );
$$;

create or replace function public.faculty_assigned_subject(p_subject_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subjects s
    where s.subject_code = p_subject_code
      and s.faculty_id = public.current_user_linked_id()
  );
$$;

create or replace function public.faculty_advises_student(p_reg_no text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.students st
    join public.faculty f on f.faculty_id = public.current_user_linked_id()
    where st.reg_no = p_reg_no
      and (
        f.class_advisor_for ilike '%' || st.section || '%'
        or exists (
          select 1 from public.attendance_records ar
          join public.subjects sub on sub.subject_code = ar.subject_code
          where ar.reg_no = st.reg_no and sub.faculty_id = f.faculty_id
        )
      )
  );
$$;

create or replace function public.is_hod_of_dept(p_dept_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() = 'hod'
    and public.current_user_dept_code() = p_dept_code;
$$;

create or replace function public.is_hod_of_student(p_reg_no text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.students st
    where st.reg_no = p_reg_no
      and public.is_hod_of_dept(st.dept_code)
  );
$$;

-- 4. Enable RLS on EVERY table (SRS NFR-SEC-01)
alter table colleges enable row level security;
alter table departments enable row level security;
alter table faculty enable row level security;
alter table students enable row level security;
alter table subjects enable row level security;
alter table syllabus_units enable row level security;
alter table timetable_slots enable row level security;
alter table attendance_records enable row level security;
alter table internal_marks enable row level security;
alter table fee_structures enable row level security;
alter table fee_ledger enable row level security;
alter table fee_payments enable row level security;
alter table leave_records enable row level security;
alter table assignments enable row level security;
alter table notes enable row level security;
alter table exam_schedules enable row level security;
alter table events enable row level security;
alter table achievements enable row level security;
alter table announcements enable row level security;
alter table notifications enable row level security;
alter table users enable row level security;
alter table documents enable row level security;
alter table document_chunks enable row level security;
alter table chat_sessions enable row level security;
alter table chat_messages enable row level security;
alter table app_settings enable row level security;
alter table audit_logs enable row level security;
alter table privacy_consents enable row level security;
alter table data_requests enable row level security;
alter table notification_preferences enable row level security;

-- 5. RLS Policies

-- Public catalog tables
create policy "colleges_public_read" on colleges for select using (true);
create policy "colleges_admin_write" on colleges for all using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');

create policy "departments_public_read" on departments for select using (true);
create policy "departments_admin_write" on departments for all using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');

create policy "events_public_read" on events for select using (true);
create policy "events_admin_write" on events for all using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');

-- Authenticated academic catalog
create policy "faculty_auth_read" on faculty for select to authenticated using (true);
create policy "faculty_admin_write" on faculty for all using (public.current_user_role() = 'admin') with check (public.current_user_role() = 'admin');

create policy "subjects_auth_read" on subjects for select to authenticated using (true);
create policy "subjects_hod_admin_write" on subjects for all
  using (public.current_user_role() = 'admin' or public.is_hod_of_dept(dept_code))
  with check (public.current_user_role() = 'admin' or public.is_hod_of_dept(dept_code));

create policy "syllabus_auth_read" on syllabus_units for select to authenticated using (true);
create policy "syllabus_staff_write" on syllabus_units for all
  using (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code))
  with check (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code));

create policy "timetable_auth_read" on timetable_slots for select to authenticated using (true);
create policy "timetable_hod_admin_write" on timetable_slots for all
  using (public.current_user_role() in ('admin', 'hod'))
  with check (public.current_user_role() in ('admin', 'hod'));

create policy "exam_schedules_auth_read" on exam_schedules for select to authenticated using (true);
create policy "exam_schedules_hod_admin_write" on exam_schedules for all
  using (public.current_user_role() in ('admin', 'hod'))
  with check (public.current_user_role() in ('admin', 'hod'));

create policy "notes_auth_read" on notes for select to authenticated using (true);
create policy "notes_faculty_admin_write" on notes for all
  using (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code))
  with check (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code));

create policy "assignments_auth_read" on assignments for select to authenticated using (true);
create policy "assignments_faculty_admin_write" on assignments for all
  using (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code))
  with check (public.current_user_role() in ('admin', 'hod') or public.faculty_assigned_subject(subject_code));

create policy "announcements_auth_read" on announcements for select to authenticated using (true);
create policy "announcements_staff_write" on announcements for all
  using (public.current_user_role() in ('admin', 'hod', 'faculty'))
  with check (public.current_user_role() in ('admin', 'hod', 'faculty'));

create policy "fee_structures_auth_read" on fee_structures for select to authenticated using (true);
create policy "fee_structures_admin_write" on fee_structures for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Students (own / faculty advisees or taught / HOD dept / admin all)
create policy "students_select" on students for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or (public.current_user_role() = 'faculty' and public.faculty_advises_student(reg_no))
  or public.is_hod_of_dept(dept_code)
);
create policy "students_admin_write" on students for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Attendance records
create policy "attendance_select" on attendance_records for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
);
create policy "attendance_insert" on attendance_records for insert to authenticated with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
);
create policy "attendance_update" on attendance_records for update to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
) with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
);
create policy "attendance_admin_delete" on attendance_records for delete to authenticated
  using (public.current_user_role() = 'admin');

-- Internal marks (score 0..max_marks)
create policy "marks_select" on internal_marks for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
);
create policy "marks_write" on internal_marks for insert to authenticated with check (
  (public.current_user_role() = 'admin'
    or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
    or public.is_hod_of_student(reg_no))
  and score >= 0 and score <= max_marks
);
create policy "marks_update" on internal_marks for update to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
  or public.is_hod_of_student(reg_no)
) with check (
  (public.current_user_role() = 'admin'
    or (public.current_user_role() = 'faculty' and public.faculty_assigned_subject(subject_code))
    or public.is_hod_of_student(reg_no))
  and score >= 0 and score <= max_marks
);
create policy "marks_admin_delete" on internal_marks for delete to authenticated
  using (public.current_user_role() = 'admin');

-- Fee ledger & fee payments (DENIED to faculty per FR-FAC-06)
create policy "fee_ledger_select" on fee_ledger for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or public.is_hod_of_student(reg_no)
);
create policy "fee_ledger_admin_write" on fee_ledger for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "fee_payments_select" on fee_payments for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or public.is_hod_of_student(reg_no)
);
create policy "fee_payments_admin_write" on fee_payments for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Leave records (students may only insert Pending for themselves, never approve/edit)
create policy "leave_select" on leave_records for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student' and reg_no = public.current_user_linked_id())
  or (public.current_user_role() = 'faculty' and public.faculty_advises_student(reg_no))
  or public.is_hod_of_student(reg_no)
);
create policy "leave_student_insert" on leave_records for insert to authenticated with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'student'
      and reg_no = public.current_user_linked_id()
      and status = 'Pending')
);
create policy "leave_approver_update" on leave_records for update to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_advises_student(reg_no))
  or public.is_hod_of_student(reg_no)
) with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'faculty' and public.faculty_advises_student(reg_no))
  or public.is_hod_of_student(reg_no)
);

-- Achievements
create policy "achievements_select" on achievements for select to authenticated using (
  public.current_user_role() in ('admin', 'hod', 'faculty')
  or reg_no = public.current_user_linked_id()
);
create policy "achievements_admin_hod_write" on achievements for all to authenticated
  using (public.current_user_role() in ('admin', 'hod'))
  with check (public.current_user_role() in ('admin', 'hod'));

-- Notifications
create policy "notifications_select" on notifications for select to authenticated using (
  public.current_user_role() = 'admin'
  or recipient_id = public.current_user_linked_id()
  or recipient_type = 'all'
  or (recipient_type = 'role' and recipient_id = public.current_user_role())
);
create policy "notifications_admin_write" on notifications for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Users
create policy "users_select" on users for select to authenticated using (
  id = auth.uid() or public.current_user_role() = 'admin'
);
create policy "users_admin_write" on users for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Documents & chunks (visibility enforced pre-ranking per FR-RAG-06)
create or replace function public.can_view_document(p_visibility text, p_dept_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_visibility = 'public' then true
    when auth.uid() is null then false
    when public.current_user_role() = 'admin' then true
    when p_visibility = 'students' then public.current_user_role() in ('student', 'faculty', 'hod')
    when p_visibility = 'faculty' then public.current_user_role() in ('faculty', 'hod')
    when p_visibility = 'hod' then public.current_user_role() = 'hod'
    when p_visibility = 'department' then p_dept_code = public.current_user_dept_code()
    else false
  end;
$$;

create policy "documents_select" on documents for select using (
  (is_active = true and public.can_view_document(visibility, dept_code))
  or public.current_user_role() = 'admin'
);
create policy "documents_staff_write" on documents for all to authenticated
  using (public.current_user_role() in ('admin', 'hod', 'faculty'))
  with check (public.current_user_role() in ('admin', 'hod', 'faculty'));

create policy "document_chunks_select" on document_chunks for select using (
  exists (
    select 1 from documents d
    where d.id = document_chunks.document_id
      and d.is_active = true
      and public.can_view_document(d.visibility, d.dept_code)
  )
);
create policy "document_chunks_admin_write" on document_chunks for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Chat sessions & messages (strictly private to owner per FR-CHAT-10 / FR-ADM-08)
create policy "chat_sessions_own" on chat_sessions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "chat_messages_own" on chat_messages for all to authenticated
  using (exists (
    select 1 from chat_sessions cs
    where cs.id = chat_messages.session_id and cs.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from chat_sessions cs
    where cs.id = chat_messages.session_id and cs.user_id = auth.uid()
  ));

-- App settings, audit logs, privacy consents, data requests, notification prefs
create policy "app_settings_read" on app_settings for select to authenticated using (true);
create policy "app_settings_admin_write" on app_settings for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "audit_logs_admin_read" on audit_logs for select to authenticated
  using (public.current_user_role() = 'admin');

create policy "privacy_consents_own" on privacy_consents for all to authenticated
  using (user_id = auth.uid() or public.current_user_role() = 'admin')
  with check (user_id = auth.uid());

create policy "data_requests_own_or_admin" on data_requests for select to authenticated
  using (user_id = auth.uid() or public.current_user_role() = 'admin');
create policy "data_requests_insert_own" on data_requests for insert to authenticated
  with check (user_id = auth.uid());
create policy "data_requests_admin_update" on data_requests for update to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

create policy "notification_prefs_own" on notification_preferences for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 6. Hybrid RAG retrieval RPC (visibility filter applied BEFORE ranking per FR-RAG-05 & FR-RAG-06)
create or replace function public.match_document_chunks(
  query_embedding vector(1536),
  query_text text,
  match_count int default 6,
  similarity_threshold float default 0.35
)
returns table (
  chunk_id uuid,
  document_id uuid,
  title text,
  source_path text,
  updated_at timestamptz,
  content text,
  similarity float,
  keyword_match boolean,
  combined_score float
)
language sql
stable
security invoker
as $$
  with visible_chunks as (
    select
      dc.id as chunk_id,
      dc.document_id,
      d.title,
      d.source_path,
      d.updated_at,
      dc.content,
      1 - (dc.embedding <=> query_embedding) as similarity,
      (query_text is not null and length(trim(query_text)) > 0 and dc.content ilike '%' || trim(query_text) || '%') as keyword_match
    from document_chunks dc
    join documents d on d.id = dc.document_id
    where d.is_active = true
      and d.status = 'ready'
      and public.can_view_document(d.visibility, d.dept_code)
  )
  select
    chunk_id,
    document_id,
    title,
    source_path,
    updated_at,
    content,
    similarity,
    keyword_match,
    (similarity * 0.8 + case when keyword_match then 0.2 else 0 end) as combined_score
  from visible_chunks
  where similarity >= similarity_threshold or keyword_match = true
  order by combined_score desc
  limit least(match_count, 6);
$$;
