// CampusGPT Placement AI Services
// Uses the existing GroqCloud LLM failover helper passed in from vite.config.ts.
// Never gives the LLM unrestricted database access; validates all structured outputs.

export function extractJsonBlock(text) {
  const raw = String(text || "").replace(/^\uFEFF/, "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let candidate = fenced ? fenced[1].trim() : raw;
  const firstBrace = candidate.indexOf("{");
  const firstBracket = candidate.indexOf("[");
  let start = -1;
  if (firstBrace !== -1 && firstBracket !== -1) start = Math.min(firstBrace, firstBracket);
  else start = Math.max(firstBrace, firstBracket);
  if (start === -1) throw new Error("AI response did not contain valid JSON.");
  const endObj = candidate.lastIndexOf("}");
  const endArr = candidate.lastIndexOf("]");
  const end = Math.max(endObj, endArr);
  if (end <= start) throw new Error("AI response JSON was incomplete.");
  candidate = candidate.slice(start, end + 1);

  try {
    return JSON.parse(candidate);
  } catch (firstErr) {
    // Safe cleanup: remove trailing commas before } or ] and replace unescaped control chars
    const cleaned = candidate
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ");
    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error(`Invalid JSON from AI: ${firstErr instanceof Error ? firstErr.message : String(firstErr)}`);
    }
  }
}

export function scoreAptitudeAnswers(storedQuestions, selectedAnswers = {}) {
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;
  const results = [];

  for (const q of storedQuestions) {
    const picked = selectedAnswers[q.id];
    const hasAnswer = picked !== undefined && picked !== null && Number.isInteger(Number(picked));
    const selectedOption = hasAnswer ? Number(picked) : null;
    const isCorrect = hasAnswer && selectedOption === q.correctOption;

    if (!hasAnswer) unanswered += 1;
    else if (isCorrect) correct += 1;
    else wrong += 1;

    results.push({
      questionId: q.id,
      questionText: q.questionText,
      options: q.options,
      selectedOption,
      correctOption: q.correctOption,
      isCorrect,
      explanation: q.explanation,
      topic: q.topic,
      difficulty: q.difficulty,
    });
  }

  const total = storedQuestions.length;
  const score = total > 0 ? Math.round((correct / total) * 100) : 0;
  const accuracy = correct + wrong > 0 ? Math.round((correct / (correct + wrong)) * 100) : 0;
  return {
    total,
    correct,
    wrong,
    unanswered,
    score,
    maxScore: 100,
    accuracy,
    results,
  };
}

export function validateAptitudeQuestions(parsed, topic = "General", difficulty = "medium") {
  const list = Array.isArray(parsed) ? parsed : parsed?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error("Invalid aptitude response: expected a non-empty questions array.");
  }
  const valid = [];
  for (const q of list) {
    const questionText = String(q?.questionText || q?.question || "").trim();
    const options = Array.isArray(q?.options) ? q.options.map((o) => String(o).trim()).filter(Boolean) : [];
    const correctOption = Number(q?.correctOption ?? q?.answerIndex);
    const explanation = String(q?.explanation || "").trim();
    if (
      questionText.length < 10 ||
      options.length !== 4 ||
      !Number.isInteger(correctOption) ||
      correctOption < 0 ||
      correctOption > 3 ||
      explanation.length < 5
    ) {
      continue;
    }
    valid.push({
      category: "aptitude",
      topic: String(q?.topic || topic).trim(),
      difficulty: ["easy", "medium", "hard"].includes(String(q?.difficulty || difficulty))
        ? String(q?.difficulty || difficulty)
        : difficulty,
      questionText,
      options,
      correctOption,
      explanation,
    });
  }
  if (valid.length === 0) {
    throw new Error("AI-generated aptitude questions failed validation checks.");
  }
  return valid;
}

export function validateCodingAssistResponse(parsed) {
  const hint = String(parsed?.hint || "").trim();
  const approach = String(parsed?.approach || "").trim();
  if (!hint && !approach) {
    throw new Error("Invalid coding assistance response: missing hint and approach.");
  }
  return {
    hint: hint || "Break the problem into smaller steps and check edge cases.",
    approach: approach || "Trace a small example by hand first.",
    timeComplexity: String(parsed?.timeComplexity || "Not specified").trim(),
    spaceComplexity: String(parsed?.spaceComplexity || "Not specified").trim(),
    issues: Array.isArray(parsed?.issues) ? parsed.issues.map((x) => String(x)) : [],
    improvedCode: parsed?.improvedCode ? String(parsed.improvedCode) : null,
  };
}

export function validateInterviewEvaluation(parsed) {
  const score = Number(parsed?.score);
  if (!Number.isFinite(score) || score < 0 || score > 10) {
    throw new Error("Invalid interview evaluation: score must be between 0 and 10.");
  }
  return {
    score: Math.round(score * 10) / 10,
    strengths: Array.isArray(parsed?.strengths) ? parsed.strengths.map(String) : [],
    improvements: Array.isArray(parsed?.improvements) ? parsed.improvements.map(String) : [],
    sampleAnswer: String(parsed?.sampleAnswer || "").trim(),
  };
}

export function validateResumeAnalysis(parsed) {
  const atsScore = Number(parsed?.atsScore);
  if (!Number.isFinite(atsScore) || atsScore < 0 || atsScore > 100) {
    throw new Error("Invalid resume analysis: atsScore must be between 0 and 100.");
  }
  return {
    atsScore: Math.round(atsScore),
    summary: String(parsed?.summary || "").trim(),
    strengths: Array.isArray(parsed?.strengths) ? parsed.strengths.map(String) : [],
    gaps: Array.isArray(parsed?.gaps) ? parsed.gaps.map(String) : [],
    actionItems: Array.isArray(parsed?.actionItems) ? parsed.actionItems.map(String) : [],
    recommendedRoles: Array.isArray(parsed?.recommendedRoles) ? parsed.recommendedRoles.map(String) : [],
  };
}

export function validateRecommendations(parsed) {
  const readinessLevel = String(parsed?.readinessLevel || "").trim();
  if (!readinessLevel) {
    throw new Error("Invalid placement recommendations: missing readinessLevel.");
  }
  return {
    readinessLevel,
    summary: String(parsed?.summary || "").trim(),
    prioritySkills: Array.isArray(parsed?.prioritySkills) ? parsed.prioritySkills.map(String) : [],
    studyPlan: Array.isArray(parsed?.studyPlan) ? parsed.studyPlan.map(String) : [],
    companyFitNotes: String(parsed?.companyFitNotes || "").trim(),
  };
}

// Filters and passes only authorized, relevant academic fields to the AI prompt.
export function buildAuthorizedAcademicContext(academicContext = {}) {
  const safe = {};
  if (academicContext.deptCode) safe.department = String(academicContext.deptCode).slice(0, 20);
  if (academicContext.semester !== undefined) safe.semester = Number(academicContext.semester);
  if (academicContext.cgpa !== undefined) safe.cgpa = Number(academicContext.cgpa);
  if (academicContext.attendancePct !== undefined) safe.attendancePct = Number(academicContext.attendancePct);
  if (academicContext.backlogs !== undefined) safe.backlogs = Number(academicContext.backlogs);
  if (Array.isArray(academicContext.skills)) {
    safe.skills = academicContext.skills.slice(0, 15).map((s) => String(s).slice(0, 40));
  }
  return safe;
}

export async function generateAptitudeSet({ store, actor, topic, difficulty = "medium", count = 3, callLlm }) {
  const safeCount = Math.max(1, Math.min(5, Number(count) || 3));
  const safeTopic = String(topic || "Quantitative Aptitude").trim();
  const safeDiff = ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "medium";

  const cached = store.findCachedQuestions({
    category: "aptitude",
    topic: safeTopic,
    difficulty: safeDiff,
    limit: safeCount,
    approvedOnly: false,
  });

  if (cached.length >= safeCount) {
    return {
      questions: cached.slice(0, safeCount),
      reusedFromBank: cached.length,
      generatedNew: 0,
    };
  }

  const needed = safeCount - cached.length;
  const sysPrompt =
    "You are an expert placement aptitude trainer. Return STRICT valid JSON ONLY (no markdown, no prose, no unescaped quotes or newlines inside strings). " +
    "Format: {\"questions\":[{\"questionText\":\"...\",\"options\":[\"A\",\"B\",\"C\",\"D\"],\"correctOption\":0,\"explanation\":\"...\",\"topic\":\"...\",\"difficulty\":\"easy|medium|hard\"}]}. " +
    "Keep each explanation concise (1-2 sentences) so the JSON never truncates. Ensure exactly 4 options and one correctOption index (0-3).";
  const userPrompt = `Generate ${needed} original ${safeDiff} placement aptitude questions on the topic: "${safeTopic}".`;

  let lastErr = null;
  let validated = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const llmRes = await callLlm(
      [
        { role: "system", content: sysPrompt },
        {
          role: "user",
          content: attempt === 1 ? userPrompt : `${userPrompt} IMPORTANT: Output compact, strictly valid RFC 8259 JSON only.`,
        },
      ],
      attempt === 1 ? 0.3 : 0.1,
      1400,
    );
    if (!llmRes.ok) {
      lastErr = new Error(llmRes.error || "AI aptitude generation failed.");
      continue;
    }
    try {
      const parsed = extractJsonBlock(llmRes.text);
      validated = validateAptitudeQuestions(parsed, safeTopic, safeDiff);
      break;
    } catch (parseErr) {
      lastErr = parseErr instanceof Error ? parseErr : new Error(String(parseErr));
    }
  }
  if (!validated) {
    throw lastErr || new Error("AI aptitude generation failed after retry.");
  }
  const saved = store.saveQuestions(actor, validated, "ai_generated");

  return {
    questions: [...cached, ...saved].slice(0, safeCount),
    reusedFromBank: cached.length,
    generatedNew: saved.length,
  };
}

export async function assistCoding({ problem, code, language = "javascript", mode = "hint", callLlm }) {
  const sysPrompt =
    "You are a senior coding interview mentor. Do not invent fake execution outputs. Return STRICT JSON only: " +
    "{\"hint\":\"...\",\"approach\":\"...\",\"timeComplexity\":\"...\",\"spaceComplexity\":\"...\",\"issues\":[\"...\"],\"improvedCode\":null}.";
  const userPrompt = `Mode: ${mode}\nLanguage: ${language}\nProblem: ${String(problem || "").slice(0, 2000)}\nStudent Code:\n${String(code || "").slice(0, 4000)}`;

  const llmRes = await callLlm(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: userPrompt },
    ],
    0.2,
    800,
  );
  if (!llmRes.ok) throw new Error(llmRes.error || "AI coding assistance failed.");
  const parsed = extractJsonBlock(llmRes.text);
  return validateCodingAssistResponse(parsed);
}

// Secure isolated code execution adapter.
// Never simulates or fakes test execution results.
export async function executeCodeInSandbox({ code, language = "python", stdin = "" }) {
  const endpoint = process.env.CODE_EXECUTION_URL || "";
  if (!endpoint) {
    return {
      executed: false,
      configured: false,
      message:
        "Isolated code execution provider is not configured (set CODE_EXECUTION_URL on the backend, e.g., a Piston/Judge0 sandbox endpoint). No execution result was simulated.",
    };
  }
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      language,
      version: "*",
      files: [{ content: String(code || "") }],
      stdin: String(stdin || ""),
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => "");
    return {
      executed: false,
      configured: true,
      message: `Sandbox provider returned HTTP ${resp.status}: ${errText.slice(0, 200)}`,
    };
  }
  const data = await resp.json();
  return {
    executed: true,
    configured: true,
    stdout: data?.run?.stdout ?? data?.stdout ?? "",
    stderr: data?.run?.stderr ?? data?.stderr ?? "",
    exitCode: data?.run?.code ?? data?.exitCode ?? null,
  };
}

export async function startMockInterview({ roleTitle = "Software Developer", difficulty = "medium", callLlm }) {
  const sysPrompt =
    "You are a technical interviewer. Return STRICT JSON only: " +
    "{\"questions\":[{\"id\":\"q1\",\"question\":\"...\",\"focus\":\"...\"}]}. Generate 3 concise, realistic interview questions.";
  const llmRes = await callLlm(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: `Role: ${roleTitle}\nDifficulty: ${difficulty}` },
    ],
    0.4,
    500,
  );
  if (!llmRes.ok) throw new Error(llmRes.error || "Failed to generate mock interview questions.");
  const parsed = extractJsonBlock(llmRes.text);
  const questions = Array.isArray(parsed?.questions) ? parsed.questions : [];
  if (questions.length === 0) throw new Error("AI did not return valid interview questions.");
  return {
    questions: questions.map((q, idx) => ({
      id: String(q.id || `q${idx + 1}`),
      question: String(q.question || "").trim(),
      focus: String(q.focus || "General").trim(),
    })),
  };
}

export async function evaluateInterviewAnswer({ question, answer, roleTitle = "Software Developer", callLlm }) {
  const sysPrompt =
    "You are a supportive placement interviewer evaluating a student's answer. Return STRICT JSON only: " +
    "{\"score\":7.5,\"strengths\":[\"...\"],\"improvements\":[\"...\"],\"sampleAnswer\":\"...\"}. Score is 0 to 10.";
  const llmRes = await callLlm(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: `Role: ${roleTitle}\nQuestion: ${question}\nStudent Answer: ${String(answer || "").slice(0, 3000)}` },
    ],
    0.3,
    600,
  );
  if (!llmRes.ok) throw new Error(llmRes.error || "Failed to evaluate interview answer.");
  return validateInterviewEvaluation(extractJsonBlock(llmRes.text));
}

export async function analyzeResume({ resumeText, targetRole = "Software Engineer", callLlm }) {
  const text = String(resumeText || "").trim();
  if (text.length < 30) {
    throw new Error("Please provide more resume text (at least 30 characters) for a meaningful analysis.");
  }
  const sysPrompt =
    "You are a placement resume reviewer. Do not fabricate college statistics or company guarantees. Return STRICT JSON only: " +
    "{\"atsScore\":72,\"summary\":\"...\",\"strengths\":[\"...\"],\"gaps\":[\"...\"],\"actionItems\":[\"...\"],\"recommendedRoles\":[\"...\"]}.";
  const llmRes = await callLlm(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: `Target Role: ${targetRole}\n\nResume Text:\n${text.slice(0, 6000)}` },
    ],
    0.3,
    700,
  );
  if (!llmRes.ok) throw new Error(llmRes.error || "Resume analysis failed.");
  return validateResumeAnalysis(extractJsonBlock(llmRes.text));
}

export async function generatePlacementRecommendations({ academicContext, verifiedCompanies, attempts, callLlm }) {
  const safeAcademic = buildAuthorizedAcademicContext(academicContext);
  const companySummary = Array.isArray(verifiedCompanies) && verifiedCompanies.length > 0
    ? verifiedCompanies.map((c) => `${c.companyName} (${c.roleTitle}, min CGPA ${c.minCgpa}, depts: ${(c.eligibleDepts || []).join("/") || "All"})`)
    : [];
  const attemptSummary = Array.isArray(attempts)
    ? attempts.slice(0, 10).map((a) => `${a.category}:${a.topic}=${a.score}/${a.maxScore}`)
    : [];

  const sysPrompt =
    "You are a college placement readiness advisor. NEVER invent company names, recruitment schedules, or college placement statistics. " +
    "If no verified companies are listed, explicitly say no verified drives are currently registered in the portal. Return STRICT JSON only: " +
    "{\"readinessLevel\":\"Developing|Ready|Strong\",\"summary\":\"...\",\"prioritySkills\":[\"...\"],\"studyPlan\":[\"...\"],\"companyFitNotes\":\"...\"}.";
  const userPrompt =
    `Authorized Student Academic Context: ${JSON.stringify(safeAcademic)}\n` +
    `Recent Practice Attempts: ${JSON.stringify(attemptSummary)}\n` +
    `Verified Companies Currently Registered (${companySummary.length}): ${JSON.stringify(companySummary)}`;

  const llmRes = await callLlm(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: userPrompt },
    ],
    0.3,
    700,
  );
  if (!llmRes.ok) throw new Error(llmRes.error || "Failed to generate placement recommendations.");
  return validateRecommendations(extractJsonBlock(llmRes.text));
}
