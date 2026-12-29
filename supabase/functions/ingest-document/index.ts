// Supabase Edge Function: ingest-document
// Chunks uploaded document text (~1000 chars), embeds via text-embedding-3-small, stores in pgvector.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

function chunkText(text: string, maxLen = 1000): string[] {
  const paras = text.split(/\n\s*\n/);
  const chunks: string[] = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > maxLen && cur) {
      chunks.push(cur.trim());
      cur = p;
    } else {
      cur = cur ? `${cur}\n\n${p}` : p;
    }
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }
  try {
    const { document_id, text } = await req.json();
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!text || String(text).trim().length < 20) {
      await supabase
        .from("documents")
        .update({ status: "needs_ocr", failure_reason: "No text layer detected (FR-RAG-09)" })
        .eq("id", document_id);
      return new Response(JSON.stringify({ status: "needs_ocr" }), { status: 200 });
    }

    await supabase.from("documents").update({ status: "indexing" }).eq("id", document_id);
    const chunks = chunkText(String(text));

    if (!openaiKey) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const embRes = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify({ model: "text-embedding-3-small", input: chunks }),
    });
    if (!embRes.ok) throw new Error(`Embedding error ${embRes.status}`);
    const embJson = await embRes.json();

    await supabase.from("document_chunks").delete().eq("document_id", document_id);
    const rows = chunks.map((content, idx) => ({
      document_id,
      chunk_index: idx,
      content,
      embedding: JSON.stringify(embJson.data[idx].embedding),
    }));
    const { error } = await supabase.from("document_chunks").insert(rows);
    if (error) throw error;

    await supabase
      .from("documents")
      .update({ status: "ready", failure_reason: null, updated_at: new Date().toISOString() })
      .eq("id", document_id);

    return new Response(JSON.stringify({ status: "ready", chunks: rows.length }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ status: "failed", error: String(err) }), { status: 500 });
  }
});
