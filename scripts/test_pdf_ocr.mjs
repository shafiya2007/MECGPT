// End-to-End Test Suite for Intelligent PDF OCR Pipeline (English + Mixed + Corrupt)
// Constructs REAL image-only scanned PDFs with ZERO selectable text layer,
// runs them through KnowledgePortalStore auto-OCR -> Chunking -> Embedding -> AI Synced,
// and verifies real semantic retrieval!
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { KnowledgePortalStore } from "../server/knowledgePortalStore.mjs";

function makeScanJpeg(lines) {
  const width = 1240;
  const height = 560;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.font = "bold 40px Arial, sans-serif";
  lines.forEach((line, i) => {
    ctx.fillText(line, 60, 120 + i * 74);
  });
  return canvas.toBuffer("image/jpeg");
}

function buildPdfFromPages(pageSpecs) {
  // pageSpec: { type: 'image', jpeg: Buffer, width: number, height: number } | { type: 'text', text: string }
  const objects = [];
  const addObj = (buf) => {
    objects.push(Buffer.isBuffer(buf) ? buf : Buffer.from(buf, "ascii"));
    return objects.length;
  };

  const fontId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = addObj("PAGES_PLACEHOLDER");
  const pageIds = [];

  for (const spec of pageSpecs) {
    if (spec.type === "image") {
      const imgHeader = Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${spec.width} /Height ${spec.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${spec.jpeg.length} >>\nstream\n`,
        "ascii",
      );
      const imgFooter = Buffer.from("\nendstream", "ascii");
      const imgId = addObj(Buffer.concat([imgHeader, spec.jpeg, imgFooter]));
      const stream = `q\n612 0 0 276 0 460 cm\n/Im1 Do\nQ`;
      const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageIds.push(pageId);
    } else {
      const safe = spec.text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      const stream = `BT\n/F1 14 Tf\n50 720 Td\n(${safe}) Tj\nET`;
      const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageIds.push(pageId);
    }
  }

  objects[pagesId - 1] = Buffer.from(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
    "ascii",
  );
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteLen);
    const head = Buffer.from(`${i + 1} 0 obj\n`, "ascii");
    const tail = Buffer.from("\nendobj\n", "ascii");
    chunks.push(head, objects[i], tail);
    byteLen += head.length + objects[i].length + tail.length;
  }
  const xrefPos = byteLen;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "ascii"));
  return Buffer.concat(chunks);
}

const storePath = path.resolve(process.cwd(), "data", "test_ocr_kp_store.json");
const uploadDir = path.resolve(process.cwd(), "data", "test_ocr_kp_uploads");
if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });

async function run() {
  const store = new KnowledgePortalStore(storePath, uploadDir);

  console.log("=== Test 1: Scanned Image-Only PDF (ZERO text layer) ===");
  const scannedJpeg = makeScanJpeg([
    "SHA COLLEGE EXAM SCHEDULE 2027",
    "Internal Test 2 begins on January 11, 2027.",
    "Minimum attendance required is 75 percent.",
  ]);
  const scannedPdf = buildPdfFromPages([{ type: "image", jpeg: scannedJpeg, width: 1240, height: 560 }]);
  const { item: scannedItem } = await store.createItem({
    title: "Scanned Exam Schedule 2027",
    category: "Examination Updates",
    deptCode: "CSE",
    sourceType: "file",
    filename: "scanned_exam_schedule.pdf",
    mimeType: "application/pdf",
    buffer: scannedPdf,
    uploadedBy: "FAC001",
    uploaderName: "Dr. Meenakshi Sundaram",
    uploaderRole: "hod",
  });
  console.log(`Status=${scannedItem.status}, aiIndexed=${scannedItem.aiIndexed}, ocrUsed=${scannedItem.ocrUsed}, ocrPages=${scannedItem.ocrPages}, stage=${scannedItem.processingStage}, chunks=${scannedItem.chunkCount}`);
  if (scannedItem.status !== "approved" || !scannedItem.aiIndexed || !scannedItem.ocrUsed) {
    throw new Error(`Scanned PDF failed: ${JSON.stringify(scannedItem)}`);
  }

  const hit1 = await store.searchApproved({ question: "When does Internal Test 2 begin?" });
  console.log(`Scanned PDF retrieval: notFound=${hit1.notFound}, score=${hit1.chunks[0]?.score}, snippet="${hit1.chunks[0]?.text?.slice(0, 90)}"`);
  if (hit1.notFound) throw new Error("Scanned OCR PDF content was not searchable!");

  console.log("=== Test 2: Mixed PDF (Page 1 text + Page 2 scanned image) ===");
  const p2Jpeg = makeScanJpeg([
    "Computer Networks Lab Viva",
    "Viva examination is scheduled for February 14, 2027.",
  ]);
  const mixedPdf = buildPdfFromPages([
    { type: "text", text: "SHA College CSE Department Notice: Project review 1 is on January 25, 2027." },
    { type: "image", jpeg: p2Jpeg, width: 1240, height: 560 },
  ]);
  const { item: mixedItem } = await store.createItem({
    title: "Mixed Dept Notice",
    category: "Department Information",
    deptCode: "CSE",
    sourceType: "file",
    filename: "mixed_notice.pdf",
    mimeType: "application/pdf",
    buffer: mixedPdf,
    uploadedBy: "FAC001",
    uploaderName: "Dr. Meenakshi Sundaram",
    uploaderRole: "hod",
  });
  console.log(`Mixed PDF: status=${mixedItem.status}, aiIndexed=${mixedItem.aiIndexed}, ocrUsed=${mixedItem.ocrUsed}, ocrPages=${mixedItem.ocrPages}`);
  if (!mixedItem.aiIndexed || mixedItem.ocrPages !== 1) {
    throw new Error(`Expected exactly 1 OCR page for mixed PDF, got ${mixedItem.ocrPages}`);
  }

  console.log("=== Test 3: Corrupted PDF (graceful Failed status with real reason) ===");
  const corruptBuf = Buffer.from("%PDF-1.4\nNOT_A_REAL_PDF_CORRUPTED_BYTES");
  const { item: corruptItem } = await store.createItem({
    title: "Corrupted File",
    category: "Announcements",
    deptCode: "CSE",
    sourceType: "file",
    filename: "corrupt.pdf",
    mimeType: "application/pdf",
    buffer: corruptBuf,
    uploadedBy: "FAC001",
    uploaderName: "Dr. Meenakshi Sundaram",
    uploaderRole: "hod",
  });
  console.log(`Corrupt PDF: status=${corruptItem.status}, failureReason="${corruptItem.failureReason}"`);
  if (corruptItem.status !== "failed" || !corruptItem.failureReason) {
    throw new Error("Corrupt PDF did not fail cleanly with reason!");
  }

  // Cleanup temp store
  if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
  if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
  console.log("=== ALL PDF OCR E2E TESTS PASSED ===");
}

run().catch((err) => {
  console.error("PDF OCR E2E TEST FAILED:", err);
  process.exit(1);
});
