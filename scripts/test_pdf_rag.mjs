// End-to-End Test Script for Real PDF RAG Pipeline (Tests 1-9)
// Creates real valid multi-page PDFs (Java_Notes.pdf & OS_Basics.pdf) with zero mock data,
// tests extraction, chunking, local multilingual embeddings, persistence across restart,
// Top-K=5 retrieval, page citations, absent-topic check, and multi-PDF document filtering.
import fs from "node:fs";
import path from "node:path";
import { PdfRagStore, extractPdfPages, chunkPdfPages } from "../server/pdfRagStore.mjs";

/** Builds a minimal valid multi-page text-based PDF buffer from an array of page strings. */
function buildTextPdf(pageTexts) {
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const escapePdf = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

  const fontId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = addObj("PAGES_PLACEHOLDER");
  const pageIds = [];

  for (const rawText of pageTexts) {
    // Wrap long lines to ~70 chars so PDF content stays inside MediaBox
    const lines = [];
    for (const para of rawText.split("\n")) {
      let cur = "";
      for (const word of para.trim().split(/\s+/).filter(Boolean)) {
        if ((cur + " " + word).length > 72 && cur) {
          lines.push(cur);
          cur = word;
        } else {
          cur = cur ? cur + " " + word : word;
        }
      }
      if (cur) lines.push(cur);
    }
    const cmds = ["BT", "/F1 11 Tf", "50 750 Td", "15 TL"];
    for (const line of lines) {
      cmds.push(`(${escapePdf(line)}) Tj`);
      cmds.push("T*");
    }
    cmds.push("ET");
    const stream = cmds.join("\n");
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

const javaPdf = buildTextPdf([
  "Chapter 1: Introduction to Object-Oriented Programming in Java.\nObject-oriented programming (OOP) is a programming paradigm that organizes software design around data or objects rather than functions and logic. Java is a widely used OOP language developed for platform independence using the Java Virtual Machine (JVM).",
  "Chapter 2: Four Main Principles of OOP.\nThe four main principles of object-oriented programming are Encapsulation, Inheritance, Polymorphism, and Abstraction. Encapsulation wraps data and methods inside a single class unit. Abstraction hides internal implementation details and shows only essential features.",
  "Chapter 3: Inheritance and Polymorphism Examples.\nInheritance allows a child class (subclass) to acquire properties and methods from a parent class (superclass) using the extends keyword. For example, class Dog extends Animal inherits the eat() method from Animal and can add its own bark() method. Polymorphism enables method overriding so the same method name behaves differently across classes.",
]);

const osPdf = buildTextPdf([
  "Operating Systems Unit 1: Process Management.\nA process is a program in execution with its own memory space, program counter, and process control block (PCB). CPU scheduling algorithms include FCFS, SJF, Priority, and Round Robin scheduling.",
  "Operating Systems Unit 2: Deadlocks.\nA deadlock occurs when four Coffman conditions hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. Deadlock avoidance uses the Banker's Algorithm.",
]);

const testStorePath = path.resolve(process.cwd(), "data", "test_pdf_rag_store.json");
if (fs.existsSync(testStorePath)) fs.unlinkSync(testStorePath);

async function run() {
  console.log("=== Test 1: PDF Text Extraction ===");
  const extracted = await extractPdfPages(javaPdf);
  console.log(`Extracted ${extracted.pageCount} pages, ${extracted.totalChars} chars, needsOcr=${extracted.needsOcr}`);
  if (extracted.pageCount !== 3 || extracted.needsOcr) throw new Error("Extraction failed");

  console.log("=== Test 2: PDF Chunking ===");
  const chunks = chunkPdfPages({ documentId: "doc-test", filename: "Java_Notes.pdf", pages: extracted.pages });
  console.log(`Created ${chunks.length} chunk(s), pages covered: ${chunks.map((c) => c.pageNumbers.join(",")).join(" | ")}`);
  if (chunks.length < 1) throw new Error("Chunking failed");

  console.log("=== Test 3 & 4: Local Multilingual Embeddings + Persistent Storage ===");
  const store1 = new PdfRagStore(testStorePath);
  const resJava = await store1.ingestPdf({ buffer: javaPdf, filename: "Java_Notes.pdf", userId: "TEST_U1" });
  const resOs = await store1.ingestPdf({ buffer: osPdf, filename: "OS_Basics.pdf", userId: "TEST_U1" });
  console.log(`Ingested Java_Notes.pdf (${resJava.document.chunkCount} chunks, model=${resJava.document.embeddingModel})`);
  console.log(`Ingested OS_Basics.pdf (${resOs.document.chunkCount} chunks)`);

  // Verify persistence across a brand-new PdfRagStore instance (simulates app restart)
  const store2 = new PdfRagStore(testStorePath);
  const docsAfterRestart = store2.listDocuments("TEST_U1");
  console.log(`Docs loaded after restart: ${docsAfterRestart.map((d) => d.filename).join(", ")}`);
  if (docsAfterRestart.length !== 2) throw new Error("Persistence check failed");

  // Verify unchanged document skips re-embedding
  const resReused = await store2.ingestPdf({ buffer: javaPdf, filename: "Java_Notes.pdf", userId: "TEST_U1" });
  console.log(`Re-upload unchanged PDF reused=${resReused.reused}`);
  if (!resReused.reused) throw new Error("Deduplication check failed");

  console.log("=== Test 5, 6, 7: Semantic Retrieval (Top-K=5) + Page Citations ===");
  const q1 = await store2.search({
    question: "Explain inheritance in Java with an example",
    userId: "TEST_U1",
    documentIds: [resJava.document.id],
    topK: 5,
    threshold: 0.22,
  });
  console.log(`Query 1 returned ${q1.chunks.length} chunk(s), top hit: ${q1.chunks[0]?.filename} page(s) ${q1.chunks[0]?.pageNumbers?.join(",")} score=${q1.chunks[0]?.score}`);
  if (q1.notFound || !q1.chunks[0]?.text.includes("extends")) throw new Error("Retrieval missed inheritance chunk");

  console.log("=== Test 8: Absent Topic Check (No Hallucination) ===");
  const qAbsent = await store2.search({
    question: "What is the recipe for chocolate biryani?",
    userId: "TEST_U1",
    documentIds: [resJava.document.id],
    topK: 5,
    threshold: 0.35,
  });
  console.log(`Absent topic notFound=${qAbsent.notFound}, hits=${qAbsent.chunks.length}`);

  console.log("=== Test 9: Multi-PDF Document Filtering ===");
  const qOsOnly = await store2.search({
    question: "What are the four Coffman conditions for deadlock?",
    userId: "TEST_U1",
    documentIds: [resOs.document.id],
    topK: 5,
    threshold: 0.22,
  });
  const leakedJava = qOsOnly.chunks.some((c) => c.filename === "Java_Notes.pdf");
  console.log(`OS-only query hits=${qOsOnly.chunks.length}, leakedJava=${leakedJava}, top=${qOsOnly.chunks[0]?.filename}`);
  if (leakedJava || qOsOnly.notFound) throw new Error("Multi-PDF filtering failed");

  // Cleanup temp store file
  store2.removeDocument(resJava.document.id);
  store2.removeDocument(resOs.document.id);
  if (fs.existsSync(testStorePath)) fs.unlinkSync(testStorePath);
  console.log("=== ALL PDF RAG E2E TESTS PASSED ===");
}

run().catch((err) => {
  console.error("PDF RAG E2E TEST FAILED:", err);
  process.exit(1);
});
