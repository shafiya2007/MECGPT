-- Faculty & HOD Knowledge Management Portal (Supabase / PostgreSQL + pgvector)
-- Reuses existing public.current_user_role() and public.current_user_dept_code() helpers.

create table if not exists knowledge_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (category in (
    'Academic Information',
    'Subject Notes',
    'Syllabus',
    'Question Papers',
    'Examination Updates',
    'College Events',
    'Sports & Tournaments',
    'Workshops & Seminars',
    'Placement Information',
    'Department Information',
    'Announcements',
    'General Campus Information'
  )),
  dept_code text not null default 'CSE',
  subject_code text,
  academic_year text,
  semester int,
  source_type text not null default 'file' check (source_type in ('file', 'manual')),
  filename text,
  storage_path text,
  mime_type text,
  content_hash text,
  raw_text text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'processing', 'failed')),
  ai_indexed boolean not null default false,
  failure_reason text,
  chunk_count int not null default 0,
  version int not null default 1,
  version_history jsonb not null default '[]'::jsonb,
  uploaded_by text not null,
  uploader_name text not null,
  uploader_role text not null,
  reviewer_id text,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_items_status on knowledge_items (status, ai_indexed);
create index if not exists idx_knowledge_items_dept on knowledge_items (dept_code);
create index if not exists idx_knowledge_items_category on knowledge_items (category);

create table if not exists knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references knowledge_items(id) on delete cascade,
  chunk_id text unique not null,
  dept_code text not null,
  category text not null,
  title text not null,
  filename text,
  page_number int not null default 1,
  content text not null,
  embedding vector(384),
  version int not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_knowledge_chunks_item on knowledge_chunks (item_id);
create index if not exists idx_knowledge_chunks_embedding on knowledge_chunks using hnsw (embedding vector_cosine_ops);

alter table knowledge_items enable row level security;
alter table knowledge_chunks enable row level security;

-- Students read ONLY approved & AI-indexed knowledge items
create policy "knowledge_items_select" on knowledge_items for select to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'hod' and dept_code = public.current_user_dept_code())
  or (public.current_user_role() = 'faculty' and (uploaded_by = public.current_user_linked_id() or (status = 'approved' and ai_indexed = true)))
  or (status = 'approved' and ai_indexed = true)
);

create policy "knowledge_items_insert" on knowledge_items for insert to authenticated
  with check (public.current_user_role() in ('faculty', 'hod', 'admin'));

create policy "knowledge_items_update" on knowledge_items for update to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'hod' and dept_code = public.current_user_dept_code())
  or (public.current_user_role() = 'faculty' and uploaded_by = public.current_user_linked_id())
);

create policy "knowledge_items_delete" on knowledge_items for delete to authenticated using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'hod' and dept_code = public.current_user_dept_code())
  or (public.current_user_role() = 'faculty' and uploaded_by = public.current_user_linked_id())
);

create policy "knowledge_chunks_select_approved" on knowledge_chunks for select to authenticated using (
  exists (
    select 1 from knowledge_items ki
    where ki.id = knowledge_chunks.item_id
      and (
        public.current_user_role() in ('admin', 'hod')
        or (ki.status = 'approved' and ki.ai_indexed = true)
      )
  )
);
