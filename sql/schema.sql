-- CampusGPT demo schema (Supabase / PostgreSQL). Every table has is_demo so demo rows can be reset safely.
create extension if not exists vector;

create table colleges (
  college_code text primary key, name text not null, affiliation text, city text, state text,
  website text, is_demo boolean not null default true);

create table departments (
  dept_code text primary key, college_code text references colleges(college_code),
  name text not null, established_year int, hod_faculty_id text, intake_per_year int,
  is_demo boolean not null default true);

create table faculty (
  faculty_id text primary key, dept_code text references departments(dept_code),
  name text not null, email text unique, designation text, class_advisor_for text,
  phone_masked text, is_demo boolean not null default true);

create table students (
  reg_no text primary key, dept_code text references departments(dept_code), name text not null,
  email text unique, batch_year int, section text, semester int, status text,
  hostel_block text, transport_route text, is_demo boolean not null default true);

create table subjects (
  subject_code text primary key, dept_code text references departments(dept_code), name text not null,
  credits int, type text, faculty_id text references faculty(faculty_id), semester int,
  is_demo boolean not null default true);

create table syllabus_units (
  subject_code text references subjects(subject_code), unit_no int, title text, topics text, hours int,
  is_demo boolean not null default true, primary key (subject_code, unit_no));

create table timetable_slots (
  id bigserial primary key, class_section text, day text, period_no int, start_time time, end_time time,
  subject_code text references subjects(subject_code), activity text, batch text, room text,
  is_demo boolean not null default true);

create table attendance_records (
  reg_no text references students(reg_no), subject_code text references subjects(subject_code),
  semester int, attended int, conducted int, as_of_date date, is_demo boolean not null default true,
  primary key (reg_no, subject_code, semester));
create index on attendance_records (reg_no, subject_code);

create table internal_marks (
  reg_no text references students(reg_no), subject_code text references subjects(subject_code),
  test_name text, max_marks int, score int, is_demo boolean not null default true,
  primary key (reg_no, subject_code, test_name));

create table fee_structures (
  fee_code text primary key, component text, amount_inr int, due_date date, applies_to text,
  semester int, is_demo boolean not null default true);

create table fee_ledger (
  reg_no text references students(reg_no), semester int, total_due_inr int, paid_inr int,
  balance_inr int, status text, notes text, is_demo boolean not null default true,
  primary key (reg_no, semester));

create table fee_payments (
  receipt_no text primary key, reg_no text references students(reg_no), paid_on date,
  amount_inr int, mode text, is_demo boolean not null default true);

create table leave_records (
  leave_id text primary key, reg_no text references students(reg_no), leave_type text,
  from_date date, to_date date, days int, status text,
  approved_by_faculty_id text references faculty(faculty_id), is_demo boolean not null default true);

create table assignments (
  assignment_code text primary key, subject_code text references subjects(subject_code), title text,
  deadline date, total_students int, submissions int, is_demo boolean not null default true);

create table notes (
  item_id text primary key, item_type text, title text, subject_code text references subjects(subject_code),
  uploaded_by text, uploaded_on date, file_name text, is_demo boolean not null default true);

create table exam_schedules (
  exam_id text primary key, exam_name text, start_date date, end_date date, daily_time text,
  venue text, applies_to text, is_demo boolean not null default true);

create table events (
  event_id text primary key, title text, event_type text, organizer text, start_date date,
  end_date date, status text, venue text, is_demo boolean not null default true);

create table achievements (
  achievement_id text primary key, reg_no text references students(reg_no), achievement text,
  event_id text references events(event_id), rank_position int, achieved_on date,
  is_demo boolean not null default true);

create table announcements (
  announcement_id text primary key, posted_on date, title text, audience text, posted_by text,
  is_demo boolean not null default true);

create table notifications (
  notification_id text primary key, trigger text, recipient_type text, recipient_id text,
  channel text, message text, scheduled_for timestamp, is_demo boolean not null default true);

create table users (
  id uuid primary key references auth.users(id) on delete cascade, email text unique not null,
  ro((le text check (role in ('student','faculty','hod','admin')), full_name text,
  linked_id text, is_demo boolean not null default true);

-- Knowledge base for RAG
create table documents (
  id uuid primary key default gen_random_uuid(), title text not null, source_path text unique,
  updated_at timestamptz default now(), is_demo boolean not null default true);

create table document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade, chunk_index int,
  content text not null, embedding vector(1536), is_demo boolean not null default true);
create index on document_chunks using hnsw (embedding vector_cosine_ops);

create table chat_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid references users(id) on delete cascade,
  created_at timestamptz default now());

create table chat_messages (
  id uuid primary key default gen_random_uuid(), session_id uuid references chat_sessions(id) on delete cascade,
  role text check (role in ('user','assistant')), content text, intent text, sources jsonb,
  created_at timestamptz default now());

-- Row Level Security: enable on every table; write policies in Phase 1 (pgTAP tests).
alter table students enable row level security;
alter table attendance_records enable row level security;
alter table internal_marks enable row level security;
alter table fee_ledger enable row level security;
alter table leave_records enable row level security;
alter table chat_sessions enable row level security;
alter table chat_messages enable row level security;
