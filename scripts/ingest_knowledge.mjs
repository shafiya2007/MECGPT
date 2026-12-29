// Loads knowledge_base/*.md into documents + document_chunks with OpenAI embeddings (pgvector).
// Usage: node scripts/ingest_knowledge.mjs
import { createClient } from "@supabase/supabase-js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const KB_DIR = join(here, "..", "knowledge_base");
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !OPENAI_API_KEY) {
  console.error("Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and OPENAI_API_KEY.");
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const EMBED_MODEL = "text-embedding-3-small"; // 1536 dimensions, matches schema.sql

// Split by "## " headings, then by paragraph up to ~1000 characters per chunk.
function chunk(markdown) {
  const sections = markdown.split(/\n(?=## )/);
  const out = [];
  for (const s of sections) {
    const paras = s.split(/\n\s*\n/);
    let cur = "";
    for (const p of paras) {
      if ((cur + "\n\n" + p).length > 1000 && cur) { out.push(cur.trim()); cur = p; }
      else cur = cur ? cur + "\n\n" + p : p;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

async function embed(inputs) {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify({ model: EMBED_MODEL, input: inputs }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return json.data.map((d) => d.embedding);
}

const files = readdirSync(KB_DIR).filter((f) => f.endsWith(".md")).sort();
for (const file of files) {
  const path = join(KB_DIR, file);
  const title = readFileSync(path, "utf8").match(/^# (.+)$/m)?.[1] ?? basename(file, ".md");
  const { data: doc, error: docErr } = await supabase.from("documents").upsert(
    { title, source_path: `knowledge_base/${file}`, updated_at: statSync(path).mtime.toISOString(), is_demo: true },
    { onConflict: "source_path" }).select("id").single();
  if (docErr) throw docErr;

  await supabase.from("document_chunks").delete().eq("document_id", doc.id);
  const chunks = chunk(readFileSync(path, "utf8"));
  const vectors = await embed(chunks);
  const rows = chunks.map((content, i) => ({
    document_id: doc.id, chunk_index: i, content,
    embedding: JSON.stringify(vectors[i]), is_demo: true,
  }));
  const { error } = await supabase.from("document_chunks").insert(rows);
  if (error) throw error;
  console.log(`Ingested ${file}: ${rows.length} chunks`);
}
console.log("Knowledge base ready for RAG retrieval.");
