-- Persistent pgvector schema for user-uploaded PDF RAG documents (English & Tamil multilingual)
-- Compatible with existing CampusGPT schema & RLS policies.
-- Embedding dimension 384 matches Xenova/paraphrase-multilingual-MiniLM-L12-v2 (local model).

create table if not exists user_pdf_documents (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  session_id text,
  filename text not null,
  content_hash text not null,
  page_count int not null default 0,
  chunk_count int not null default 0,
  needs_ocr boolean not null default false,
  status text not null default 'ready' check (status in ('processing', 'ready', 'needs_ocr', 'failed')),
  embedding_model text not null default 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_pdf_documents_user on user_pdf_documents (user_id);
create index if not exists idx_user_pdf_documents_hash on user_pdf_documents (user_id, content_hash);

create table if not exists user_pdf_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references user_pdf_documents(id) on delete cascade,
  chunk_id text unique not null,
  user_id text not null,
  filename text not null,
  page_number int not null,
  chunk_index int not null,
  text text not null,
  token_count int not null,
  embedding vector(384),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_pdf_chunks_doc on user_pdf_chunks (document_id);
create index if not exists idx_user_pdf_chunks_embedding on user_pdf_chunks using hnsw (embedding vector_cosine_ops);

alter table user_pdf_documents enable row level security;
alter table user_pdf_chunks enable row level security;

create policy "pdf_docs_own" on user_pdf_documents
  for all to authenticated
  using (user_id = auth.uid()::text or public.current_user_role() = 'admin')
  with check (user_id = auth.uid()::text);

create policy "pdf_chunks_own" on user_pdf_chunks
  for all to authenticated
  using (user_id = auth.uid()::text or public.current_user_role() = 'admin')
  with check (user_id = auth.uid()::text);
