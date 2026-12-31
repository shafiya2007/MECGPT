import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PlacementStore } from "../server/placementStore.mjs";
import {
  buildAuthorizedAcademicContext,
  executeCodeInSandbox,
  extractJsonBlock,
  generateAptitudeSet,
  scoreAptitudeAnswers,
  validateAptitudeQuestions,
  validateCodingAssistResponse,
  validateInterviewEvaluation,
  validateRecommendations,
  validateResumeAnalysis,
} from "../server/placementService.mjs";

const tmpPath = path.resolve(process.cwd(), "data/test_placement_store.json");
if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);

const store = new PlacementStore(tmpPath);
const studentA = { id: "STU001", role: "student", deptCode: "CSE" };
const studentB = { id: "STU002", role: "student", deptCode: "CSE" };
const faculty = { id: "FAC001", role: "faculty", deptCode: "CSE" };
const admin = { id: "ADM001", role: "admin", deptCode: "ADMIN" };

try {
  // 1. No fabricated company data initially
  assert.equal(store.listCompanies(studentA).length, 0, "Initial companies must be empty");

  // 2. RBAC: student cannot add verified company or view audit logs
  assert.throws(() => store.addCompany(studentA, { companyName: "FakeCorp", roleTitle: "SDE" }), /Permission denied/);
  assert.throws(() => store.listAuditLogs(studentA), /Permission denied/);

  // 3. Staff can add verified company and it is audited
  const comp = store.addCompany(faculty, {
    companyName: "TestVerifiedOrg",
    roleTitle: "Junior Engineer",
    packageLpa: 5.5,
    minCgpa: 7.0,
    eligibleDepts: ["CSE", "IT"],
  });
  assert.equal(comp.verified, true);
  assert.equal(store.listCompanies(studentA).length, 1);
  assert.equal(store.listAuditLogs(admin).length, 1);

  // 4. Question bank generation + caching (LLM called only once)
  let llmCalls = 0;
  const fakeLlm = async () => {
    llmCalls += 1;
    return {
      ok: true,
      text: JSON.stringify({
        questions: [
          {
            questionText: "If a shirt costs 400 and is discounted by 25%, what is the final price?",
            options: ["250", "300", "320", "350"],
            correctOption: 1,
            explanation: "25% of 400 is 100, so 400 - 100 = 300.",
            topic: "Percentages",
            difficulty: "easy",
          },
        ],
      }),
    };
  };
  const first = await generateAptitudeSet({ store, actor: studentA, topic: "Percentages", difficulty: "easy", count: 1, callLlm: fakeLlm });
  assert.equal(first.generatedNew, 1);
  assert.equal(llmCalls, 1);

  const second = await generateAptitudeSet({ store, actor: studentA, topic: "Percentages", difficulty: "easy", count: 1, callLlm: fakeLlm });
  assert.equal(second.reusedFromBank, 1);
  assert.equal(second.generatedNew, 0);
  assert.equal(llmCalls, 1, "Must reuse cached question bank without extra AI call");

  // 5. RBAC: student cannot approve/publish questions; faculty can
  const qId = first.questions[0].id;
  assert.throws(() => store.updateQuestion(studentA, qId, { status: "published" }), /Permission denied/);
  const pub = store.updateQuestion(faculty, qId, { status: "published" });
  assert.equal(pub.status, "published");
  assert.equal(store.listQuestions(studentA, { topic: "Percentages" }).length, 1);

  // 6. Resume ownership isolation
  const resA = store.saveResume(studentA, { filename: "alice_cv.txt", extractedText: "Alice resume content...", analysis: { atsScore: 78 } });
  assert.equal(store.listResumes(studentA).length, 1);
  assert.equal(store.listResumes(studentB).length, 0, "Student B must not see Student A resume");
  assert.throws(() => store.deleteResume(studentB, resA.id), /Permission denied/);
  assert.equal(store.listResumes(admin).length, 1, "Admin can view resumes");

  // 7. Structured AI validators reject malformed responses
  assert.throws(() => validateAptitudeQuestions({ questions: [{ options: ["A"] }] }));
  assert.throws(() => validateCodingAssistResponse({}));
  assert.throws(() => validateInterviewEvaluation({ score: 99 }));
  assert.throws(() => validateResumeAnalysis({ atsScore: -5 }));
  assert.throws(() => validateRecommendations({}));

  // 8. Authorized academic context filtering strips unrelated fields
  const safeCtx = buildAuthorizedAcademicContext({
    deptCode: "CSE",
    cgpa: 8.2,
    phone: "9999999999",
    passwordHash: "secret",
  });
  assert.equal(safeCtx.department, "CSE");
  assert.equal(safeCtx.cgpa, 8.2);
  assert.equal("phone" in safeCtx, false);
  assert.equal("passwordHash" in safeCtx, false);

  // 9. Code execution provider honestly reports when unconfigured
  delete process.env.CODE_EXECUTION_URL;
  const execRes = await executeCodeInSandbox({ code: "print(1)", language: "python" });
  assert.equal(execRes.executed, false);
  assert.equal(execRes.configured, false);

  // 10. JSON recovery handles markdown fences and trailing commas
  const recovered = extractJsonBlock('Here is JSON:\n```json\n{"questions":[{"questionText":"Q1?","options":["a","b","c","d"],}],}\n```');
  assert.equal(Array.isArray(recovered.questions), true);

  // 11. Aptitude generation retries once after invalid JSON
  let retryCount = 0;
  const flakyLlm = async () => {
    retryCount += 1;
    if (retryCount === 1) return { ok: true, text: '{"questions": [{"questionText": "Broken JSON...' };
    return {
      ok: true,
      text: JSON.stringify({
        questions: [
          {
            questionText: "A train covers 120 km in 2 hours. What is its average speed in km/h?",
            options: ["40", "50", "60", "80"],
            correctOption: 2,
            explanation: "Speed = Distance / Time = 120 / 2 = 60 km/h.",
            topic: "Speed & Distance",
            difficulty: "easy",
          },
        ],
      }),
    };
  };
  const retried = await generateAptitudeSet({ store, actor: studentA, topic: "Speed & Distance", difficulty: "easy", count: 1, callLlm: flakyLlm });
  assert.equal(retryCount, 2, "Should retry once after invalid JSON");
  assert.equal(retried.generatedNew, 1);

  // 12. Server-side aptitude scoring + duplicate submission guard
  const sub1 = store.submitAptitudeAttempt(
    studentA,
    {
      sessionId: "sess_test_1",
      topic: "Speed & Distance",
      difficulty: "easy",
      questionIds: [retried.questions[0].id],
      selectedAnswers: { [retried.questions[0].id]: 2 },
      timeTakenSec: 18,
    },
    scoreAptitudeAnswers,
  );
  assert.equal(sub1.duplicate, false);
  assert.equal(sub1.attempt.score, 100);
  assert.equal(sub1.attempt.metadata.correct, 1);
  assert.equal(sub1.attempt.metadata.wrong, 0);

  const subDup = store.submitAptitudeAttempt(
    studentA,
    {
      sessionId: "sess_test_1",
      topic: "Speed & Distance",
      difficulty: "easy",
      questionIds: [retried.questions[0].id],
      selectedAnswers: { [retried.questions[0].id]: 0 },
    },
    scoreAptitudeAnswers,
  );
  assert.equal(subDup.duplicate, true, "Duplicate submission must be blocked");
  assert.equal(subDup.attempt.score, 100, "Original score must not change");

  // 13. Centralized performance summary + persistence across reload + student isolation
  const reloadedStore = new PlacementStore(tmpPath);
  const perfA = reloadedStore.getPerformanceSummary(studentA);
  assert.equal(perfA.totalCompleted, 1);
  assert.equal(perfA.avgScore, 100);
  assert.equal(perfA.highestScore, 100);
  assert.equal(perfA.overallAccuracy, 100);
  assert.equal(perfA.strongTopics.includes("Speed & Distance"), true);

  const perfB = reloadedStore.getPerformanceSummary(studentB);
  assert.equal(perfB.totalCompleted, 0, "Student B must not see Student A's attempts");

  console.log("ALL 13 PLACEMENT BACKEND INTEGRATION TESTS PASSED");
} finally {
  if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
}
