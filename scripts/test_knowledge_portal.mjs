// End-to-End Test Suite for Faculty & HOD Knowledge Management Portal
// Verifies: upload -> pending -> NOT searchable -> HOD approve -> AI indexed -> student retrieval ->
// replace version -> stale chunks removed -> reject -> delete -> permission enforcement.
import fs from "node:fs";
import path from "node:path";
import { KnowledgePortalStore } from "../server/knowledgePortalStore.mjs";

const testStorePath = path.resolve(process.cwd(), "data", "test_kp_store.json");
const testUploadDir = path.resolve(process.cwd(), "data", "test_kp_uploads");

if (fs.existsSync(testStorePath)) fs.unlinkSync(testStorePath);
if (fs.existsSync(testUploadDir)) fs.rmSync(testUploadDir, { recursive: true, force: true });

async function run() {
  const store = new KnowledgePortalStore(testStorePath, testUploadDir);

  console.log("=== Test 1: Faculty Upload -> Pending (NOT yet searchable by students) ===");
  const { item: created, duplicate } = await store.createItem({
    title: "SHA Tech Symposium 2027",
    category: "College Events",
    deptCode: "CSE",
    subjectCode: "",
    academicYear: "2026-2027",
    semester: "5",
    sourceType: "manual",
    rawText: "SHA College Annual Tech Symposium 2027 will be held on February 20, 2027 at the Main Auditorium. Prize pool is Rs 50,000.",
    uploadedBy: "FAC002",
    uploaderName: "Prof. Karthik Raman",
    uploaderRole: "faculty",
  });
  if (duplicate || created.status !== "pending" || created.aiIndexed) {
    throw new Error(`Expected pending & unindexed, got status=${created.status} aiIndexed=${created.aiIndexed}`);
  }
  const beforeApprove = await store.searchApproved({ question: "When is SHA Tech Symposium 2027?" });
  if (!beforeApprove.notFound) throw new Error("SECURITY FAIL: Pending document leaked to student search!");
  console.log("PASS: Faculty submission is pending and invisible to student AI retrieval.");

  console.log("=== Test 2: Permission Enforcement (Faculty cannot approve) ===");
  let facDenied = false;
  try {
    await store.reviewItem(created.id, "approve", "Self approve", {
      userId: "FAC002",
      name: "Prof. Karthik Raman",
      role: "faculty",
      deptCode: "CSE",
    });
  } catch {
    facDenied = true;
  }
  if (!facDenied) throw new Error("SECURITY FAIL: Faculty should NOT be allowed to approve!");
  console.log("PASS: Faculty approval attempt properly denied.");

  console.log("=== Test 3: HOD Approves -> Auto AI Indexing -> Student Retrieval ===");
  const approved = await store.reviewItem(created.id, "approve", "Verified event schedule", {
    userId: "FAC001",
    name: "Dr. Meenakshi Sundaram",
    role: "hod",
    deptCode: "CSE",
  });
  if (approved.status !== "approved" || !approved.aiIndexed || approved.chunkCount < 1) {
    throw new Error(`Approval/indexing failed: ${JSON.stringify(approved)}`);
  }
  const afterApprove = await store.searchApproved({ question: "When is SHA Tech Symposium 2027 and prize pool?" });
  if (afterApprove.notFound || !afterApprove.chunks[0]?.text.includes("February 20")) {
    throw new Error("Approved document was not retrieved!");
  }
  console.log(`PASS: Approved & AI-synced (${approved.chunkCount} chunk). Student query hit score=${afterApprove.chunks[0].score}`);

  console.log("=== Test 4: Replace Document (v1 -> v2) Removes Outdated Info ===");
  const replaced = await store.updateItem(
    created.id,
    {
      rawText: "SHA College Annual Tech Symposium 2027 is rescheduled to March 5, 2027 at the Open Air Theatre. Registration closes March 1.",
    },
    { userId: "FAC001", name: "Dr. Meenakshi Sundaram", role: "hod", deptCode: "CSE" },
  );
  if (replaced.version !== 2 || !replaced.aiIndexed) {
    throw new Error(`Replace failed: v=${replaced.version} aiIndexed=${replaced.aiIndexed}`);
  }
  const afterReplace = await store.searchApproved({ question: "SHA Tech Symposium 2027 date and venue?" });
  if (
    afterReplace.notFound ||
    !afterReplace.chunks[0]?.text.includes("March 5") ||
    afterReplace.chunks.some((c) => c.text.includes("February 20"))
  ) {
    throw new Error("Stale v1 chunk was still present or v2 missing!");
  }
  console.log("PASS: Replaced to v2; outdated February 20 chunk removed, March 5 retrieved.");

  console.log("=== Test 5: Rejection Removes Chunks from AI Retrieval ===");
  const rejected = await store.reviewItem(created.id, "reject", "Event postponed indefinitely", {
    userId: "ADMIN",
    name: "Office Admin",
    role: "admin",
    deptCode: "CSE",
  });
  if (rejected.status !== "rejected" || rejected.aiIndexed || rejected.chunkCount !== 0) {
    throw new Error("Reject did not clear AI chunks!");
  }
  const afterReject = await store.searchApproved({ question: "SHA Tech Symposium 2027?" });
  if (!afterReject.notFound) throw new Error("Rejected document still searchable!");
  console.log("PASS: Rejected document removed from student AI retrieval.");

  console.log("=== Test 6: Deletion + Audit Trail ===");
  store.deleteItem(created.id, { userId: "ADMIN", name: "Office Admin", role: "admin", deptCode: "CSE" });
  const audit = store.listAudit({ role: "admin" });
  if (store.listItems({ role: "admin" }).length !== 0 || audit.length < 4) {
    throw new Error("Delete or audit check failed!");
  }
  console.log(`PASS: Document deleted cleanly; ${audit.length} audit log entries recorded.`);

  // Cleanup
  if (fs.existsSync(testStorePath)) fs.unlinkSync(testStorePath);
  if (fs.existsSync(testUploadDir)) fs.rmSync(testUploadDir, { recursive: true, force: true });
  console.log("=== ALL KNOWLEDGE PORTAL E2E TESTS PASSED ===");
}

run().catch((err) => {
  console.error("KNOWLEDGE PORTAL E2E TEST FAILED:", err);
  process.exit(1);
});
