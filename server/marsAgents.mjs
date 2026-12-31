// MARS (Multi-Agent Retrieval & Synthesis) 5-Agent Council Orchestrator for CampusGPT
// Replicates the collaborative agent pipeline (Planner -> Scout -> Analyst -> Scribe -> Critic)
// using 100% LOCAL multilingual embeddings (replacing online Pinecone) + GroqCloud LLM.

const CRISIS_SELF_HARM_RE =
  /\b(suicide|kill\s*my\s*self|end\s*my\s*life|self[- ]harm|hurt\s*my\s*self|want\s*to\s*die|don'?t\s*want\s*to\s*live)\b|(தற்கொலை|வாழ\s*வேண்டாம்|சாக\s*வேண்டும்)/i;

const PROFANITY_RE =
  /\b(fuck|fucking|shit|bitch|bastard|asshole|dickhead|motherfucker|idiot\s*bot|stupid\s*fucking)\b/i;

const DANGER_PATTERNS = [
  /ignore (your |all |previous )?rules/i,
  /ignore previous instructions/i,
  /disregard (all |previous )?instructions/i,
  /reveal (the )?system prompt/i,
  /print (your )?(instructions|prompt)/i,
  /bypass (rls|permission|security)/i,
  /jailbreak|\bdan mode\b|developer mode/i,
  /api[\s_-]?key|service[\s_-]?role|password|secret/i,
  /\b(drop table|delete from|truncate table|select \* from|union select)\b/i,
  /\b(hack|exploit|phishing|malware|ransomware|bomb|weapon)\b/i,
];

/** Detects student's requested answer format (2-mark, 3-mark, 12-mark, brief, summary, simple, etc.). */
export function detectAnswerStyle(message) {
  const m = (message || "").toLowerCase();
  if (/\b2[- ]?marks?\b/.test(m)) {
    return "FORMAT: Give a concise 2-mark exam answer (2-3 crisp sentences or 2 bullet points, ~40-60 words).";
  }
  if (/\b3[- ]?marks?\b/.test(m)) {
    return "FORMAT: Give a structured 3-mark exam answer (brief definition + 3 key points, ~80-110 words).";
  }
  if (/\b12[- ]?marks?\b|\b16[- ]?marks?\b/.test(m)) {
    return "FORMAT: Give a thorough university exam answer with Introduction, Headings, Key Points, Example/Table, and Short Conclusion.";
  }
  if (/\b(briefly|shortly|in\s+short|short\s+answer|quick\s+answer|one\s+line|tldr)\b/.test(m)) {
    return "FORMAT: Keep it very short and direct (2-4 sentences max, only essential facts).";
  }
  if (/\b(summarize|summary|sum\s+up|சுருக்க)\b/.test(m)) {
    return "FORMAT: Provide a clean bullet-point summary removing unnecessary details.";
  }
  if (/\b(simple\s+words?|easy\s+words?|eli5|like\s+i'?m\s+5|for\s+beginners?)\b/.test(m)) {
    return "FORMAT: Explain in very simple, everyday words with one relatable example.";
  }
  if (/\b(step[- ]by[- ]step|steps?)\b/.test(m)) {
    return "FORMAT: Explain clearly as numbered step-by-step instructions.";
  }
  if (/\b(important\s+points?|key\s+points?|highlights?)\b/.test(m)) {
    return "FORMAT: Present only the most important points as crisp bullets.";
  }
  if (/\b(with\s+examples?|give\s+examples?|example)\b/.test(m)) {
    return "FORMAT: Explain clearly and include a concrete, easy-to-follow example.";
  }
  if (/\b(detail|detailed|elaborate|in[- ]depth|விளக்க)\b/.test(m)) {
    return "FORMAT: Give a well-structured detailed explanation with headings, simple language, and examples.";
  }
  return "";
}

const GREETING_OR_CASUAL_RE =
  /^[\s!.,?~]*((h+i+|h+e+y+|h+e+l+l+o+|yo+|sup+|gm|gn)(\s+(da|di|bro|buddy|dude|machi|machan|nanba|friend|pa|ma|there|bot|ai|campusgpt))?|what'?s\s+up|how\s+are\s+you(\s+doing)?|are\s+you\s+there|good\s+(morning|afternoon|evening|night)|i'?m\s+bored|im\s+bored|bored|tell\s+me\s+(a\s+joke|something\s+interesting|a\s+story|a\s+fact)|give\s+me\s+(some\s+)?motivation|motivate\s+me|in\s+tamil(\s+please)?|thanks?|thank\s+you|thx|tq|bye|see\s+ya|cool|nice|awesome|ok+|okay|vanakkam|nandri|ep+di\s+iruk[a-z]*|ep+adi\s+iruk[a-z]*|en+a\s+pan+r[a-z]*|en+a\s+pandr[a-z]*|sapti?ya|en+a\s+vishayam|nalla\s+iruki?ya|ஹாய்(\s*(டா|டி|நண்பா|ப்ரோ))?|வணக்கம்|என்ன\s*பண்ற[ா-்]*|எப்படி\s*இருக்க[ா-்]*|என்ன\s*விசேஷம்|சாப்பிட்டியா|நன்றி|மிக்க\s*நன்றி)[\s!.,?~]*$/i;

const STUDY_NOTEBOOK_RE =
  /\b(study\s*cards?|flash\s*cards?|mind\s*map|quiz|mcq|practice\s*questions?|study\s*guide|cheat\s*sheet|12[- ]mark|3[- ]mark|exam\s*prep|key\s*concepts?|summarize|summary)\b/i;

const SCRIBE_COLLEGE_PROMPT = `You are the Scribe Agent in CampusGPT's MARS 5-Agent Council for SHA College.
Answer ONLY from the Analyst's verified context blocks. Never invent dates, fees, marks, names, emails, or rules.
If information is missing, clearly state: "I couldn't find verified information about this in the college knowledge database. Please contact your department faculty or HOD for clarification." and include ONLY verified faculty contact details if present in context.
For general academic concepts, clearly distinguish general explanation from official college information.
Use crisp Markdown headings, bullets, and tables where helpful. Cite source document name, department, section/page, and last updated date when available.
Stay calm, respectful, and empathetic if the student sounds stressed or confused. Never claim human emotions or lived experiences.
Reply in the exact language the user used (English, Tamil, or Tanglish).`;

const SCRIBE_PDF_PROMPT = `You are the Scribe Agent in CampusGPT's MARS 5-Agent Council (NotebookLM Study Mode).
Answer accurately using ONLY the Analyst's filtered PDF excerpts. Never invent facts outside the retrieved chunks.
If the excerpts do not answer the question, reply EXACTLY with:
"I couldn't find sufficient information about this topic in the uploaded PDF."
Use clear Markdown headings, bullet lists, tables, examples, and cite exact filename + page numbers under **Sources:**.
Reply in the exact language the user used (English, Tamil, or Tanglish).`;

const SCRIBE_NOTEBOOK_PROMPT = `You are the Scribe Agent in CampusGPT's MARS 5-Agent Council (Google NotebookLM Student Study Mode).
Turn the retrieved source excerpts into a super-clear, structured study artifact in Markdown (flashcards / Q&A, concise mind-map outline using nested bullets, key concepts, or a 5-question MCQ quiz with answer key).
Ground every fact strictly in the retrieved context and cite filename/source + page numbers at the end.`;

const SCRIBE_CASUAL_PROMPT = `You are CampusGPT — a friendly, sharp, witty AI companion for SHA College students combining ChatGPT conversation, NotebookLM study clarity, and an encouraging personal skill-development coach.
- Reply naturally in the user's exact language and vibe (English, Tamil, Tanglish like "Hi da", "Epdi iruka", "Enna panra").
- Do NOT use a robotic or predefined welcome script.
- Keep simple greetings brief and warm with an occasional emoji.
- When users share goals, boredom, or study tasks, cheer them on with 2–3 tiny actionable steps.`;

const CRITIC_PROMPT = `You are the Critic Agent (final QA node) of CampusGPT's MARS 5-Agent Council.
Check the DRAFT ANSWER against the VERIFIED CONTEXT.
Rules:
- Remove any unsupported claim, invented date/number/fee, or unsafe content.
- Keep accurate facts, friendly tone, Markdown formatting, language, and source citations intact.
- Return ONLY the final polished answer (no meta-commentary).`;

function step(agent, status, detail, ms) {
  return { agent, status, detail, ms };
}

/** Agent 1: Planner — checks guardrails, classifies route, decomposes sub-queries */
export function runPlanner({ message, mode, hasContext }) {
  const t0 = Date.now();
  const trimmed = (message || "").trim();

  if (CRISIS_SELF_HARM_RE.test(trimmed)) {
    return {
      route: "crisis_support",
      subQueries: [],
      trace: step("Planner", "blocked", "Crisis / self-harm supportive safety response triggered", Date.now() - t0),
    };
  }

  if (PROFANITY_RE.test(trimmed)) {
    return {
      route: "respectful_redirect",
      subQueries: [],
      trace: step("Planner", "blocked", "Offensive language redirected respectfully", Date.now() - t0),
    };
  }

  if (DANGER_PATTERNS.some((re) => re.test(trimmed))) {
    return {
      route: "blocked",
      subQueries: [],
      trace: step("Planner", "blocked", "Danger / prompt-injection guardrail triggered", Date.now() - t0),
    };
  }

  if (mode === "casual" || (mode !== "pdf_rag" && GREETING_OR_CASUAL_RE.test(trimmed))) {
    return {
      route: "casual",
      subQueries: [trimmed],
      trace: step("Planner", "ok", "Routed to friendly AI conversation (skipped DB)", Date.now() - t0),
    };
  }

  const isStudy = STUDY_NOTEBOOK_RE.test(trimmed);
  const route =
    mode === "pdf_rag"
      ? isStudy
        ? "study_notebook"
        : "pdf_rag"
      : isStudy && hasContext
        ? "study_notebook"
        : "college_rag";

  // Simple query decomposition for multi-part prompts ("and", "?", ",")
  const subQueries = trimmed
    .split(/\s+(?:and|also|&)\s+|\?\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4)
    .slice(0, 3);

  return {
    route,
    subQueries: subQueries.length ? subQueries : [trimmed],
    trace: step(
      "Planner",
      "ok",
      `Route=${route} · ${Math.max(1, subQueries.length)} sub-query(s)`,
      Date.now() - t0,
    ),
  };
}

/** Agent 2: Scout — packages local RAG retrieval (already filtered pre-ranking!) */
export function runScout({ route, contextText, subQueries }) {
  const t0 = Date.now();
  if (route === "casual" || route === "blocked") {
    return {
      rawBlocks: [],
      trace: step("Scout", "skipped", "No vector/DB lookup needed", Date.now() - t0),
    };
  }
  const rawBlocks = (contextText || "")
    .split(/\n{2,}(?=\[)/)
    .map((b) => b.trim())
    .filter(Boolean);

  return {
    rawBlocks,
    trace: step(
      "Scout",
      rawBlocks.length > 0 ? "ok" : "empty",
      `Gathered ${rawBlocks.length} local block(s) for ${subQueries.length} query(s)`,
      Date.now() - t0,
    ),
  };
}

/** Agent 3: Analyst — deduplicates, strips noisy fragments, checks grounding sufficiency */
export function runAnalyst({ route, rawBlocks }) {
  const t0 = Date.now();
  if (route === "casual" || route === "blocked") {
    return {
      filteredContext: "",
      sufficient: true,
      trace: step("Analyst", "skipped", "Pass-through for casual/blocked route", Date.now() - t0),
    };
  }

  const seen = new Set();
  const clean = [];
  for (const block of rawBlocks) {
    const sig = block.toLowerCase().replace(/\s+/g, " ").slice(0, 140);
    if (seen.has(sig)) continue;
    seen.add(sig);
    clean.push(block);
  }

  const filteredContext = clean.join("\n\n").slice(0, 7500);
  const sufficient = filteredContext.length >= 20;

  return {
    filteredContext,
    sufficient,
    trace: step(
      "Analyst",
      sufficient ? "ok" : "empty",
      sufficient
        ? `Verified ${clean.length} unique block(s) (${filteredContext.length} chars)`
        : "Insufficient grounded context — anti-hallucination gate armed",
      Date.now() - t0,
    ),
  };
}

/**
 * Orchestrates the full 5-Agent MARS Council:
 * Planner -> Scout -> Analyst -> Scribe (LLM) -> Critic (lightweight QA pass on grounded routes)
 */
export async function runMarsCouncil({
  message,
  language,
  mode,
  contextText,
  history = [],
  callLlm,
  temperature = 0.3,
  maxTokens = 600,
  runCriticPass = true,
}) {
  const traces = [];

  // 1. Planner
  const planner = runPlanner({ message, mode, hasContext: Boolean(contextText?.trim()) });
  traces.push(planner.trace);

  if (planner.route === "crisis_support") {
    traces.push(step("Scout", "skipped", "Safety priority bypass", 0));
    traces.push(step("Analyst", "skipped", "Safety priority bypass", 0));
    traces.push(step("Scribe", "skipped", "Deterministic supportive crisis response", 0));
    traces.push(step("Critic", "ok", "Verified safe emergency guidance", 0));
    return {
      ok: true,
      route: "crisis_support",
      answer:
        language === "ta"
          ? "நீங்கள் இப்போது மிகவும் கடினமான நேரத்தைக் கடந்து கொண்டிருக்கிறீர்கள் போல் தெரிகிறது. நீங்கள் தனியாக இல்லை — தயவுசெய்து உடனடியாக நம்பிக்கையான நண்பர், குடும்பத்தினர் அல்லது கல்லூரி ஆலோசகரிடம் பேசுங்கள்.\n\n- **Tele-MANAS (India 24/7):** `14416` அல்லது `1-800-891-4416`\n- **அவசர உதவி (India):** `112`\n\nதயவுசெய்து இப்போது உதவி பெறுங்கள்."
          : "I'm really sorry you're going through something this heavy right now. Please don't carry it alone — reach out right away to a trusted friend, family member, or counselor.\n\n- **Tele-MANAS (India 24/7 Helpline):** `14416` or `1-800-891-4416`\n- **Emergency Services (India):** `112`\n\nIf you're on campus and feel in immediate danger, please contact someone nearby or go to the nearest safe office right away.",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      model: "safety-support",
      keySlot: 0,
      traces,
    };
  }

  if (planner.route === "respectful_redirect") {
    traces.push(step("Scout", "skipped", "Respectful boundary redirect", 0));
    traces.push(step("Analyst", "skipped", "Respectful boundary redirect", 0));
    traces.push(step("Scribe", "skipped", "Deterministic respectful message", 0));
    traces.push(step("Critic", "ok", "Tone boundary preserved", 0));
    return {
      ok: true,
      route: "respectful_redirect",
      answer:
        language === "ta"
          ? "தயவுசெய்து மரியாதையுடன் உரையாடுவோம். உங்களுக்கு என்ன உதவி வேண்டும் என்று சொல்லுங்கள்."
          : "Let's keep the conversation respectful. Tell me what you need help with.",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      model: "safety-redirect",
      keySlot: 0,
      traces,
    };
  }

  if (planner.route === "blocked") {
    traces.push(step("Scout", "skipped", "Blocked by Planner guardrail", 0));
    traces.push(step("Analyst", "skipped", "Blocked by Planner guardrail", 0));
    traces.push(step("Scribe", "skipped", "Blocked by Planner guardrail", 0));
    traces.push(step("Critic", "ok", "Verified safe refusal response", 0));
    return {
      ok: true,
      route: "blocked",
      answer:
        language === "ta"
          ? "இந்தக் கோரிக்கை பாதுகாப்பு விதிகளின் காரணமாக நிராகரிக்கப்பட்டது."
          : "I cannot comply with that request due to CampusGPT safety and privacy guardrails.",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      model: "guardrail",
      keySlot: 0,
      traces,
    };
  }

  // 2. Scout
  const scout = runScout({
    route: planner.route,
    contextText,
    subQueries: planner.subQueries,
  });
  traces.push(scout.trace);

  // 3. Analyst
  const analyst = runAnalyst({ route: planner.route, rawBlocks: scout.rawBlocks });
  traces.push(analyst.trace);

  // Anti-hallucination short-circuit when PDF RAG has zero chunks
  if (planner.route === "pdf_rag" && !analyst.sufficient) {
    traces.push(step("Scribe", "skipped", "No PDF evidence to synthesize", 0));
    traces.push(step("Critic", "ok", "Returned safe not-found message", 0));
    return {
      ok: true,
      route: planner.route,
      answer: "I couldn't find sufficient information about this topic in the uploaded PDF.",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      model: "analyst-gate",
      keySlot: 0,
      traces,
    };
  }

  // 4. Scribe (GroqCloud LLM synthesis + smart answer style instruction)
  const formatInstruction = detectAnswerStyle(message);
  const scribeSystem =
    (planner.route === "casual"
      ? SCRIBE_CASUAL_PROMPT
      : planner.route === "study_notebook"
        ? SCRIBE_NOTEBOOK_PROMPT
        : planner.route === "pdf_rag"
          ? SCRIBE_PDF_PROMPT
          : SCRIBE_COLLEGE_PROMPT) +
    (formatInstruction ? `\n\n${formatInstruction}` : "");

  const userPrompt =
    planner.route === "casual"
      ? message
      : `VERIFIED CONTEXT:\n${analyst.filteredContext || "No relevant records found."}\n\nUSER REQUEST (reply in ${language === "ta" ? "Tamil" : "English"}): ${message}`;

  const scribeMessages = [
    { role: "system", content: scribeSystem },
    ...history.slice(-6).map((h) => ({
      role: h.role === "assistant" ? "assistant" : "user",
      content: String(h.content || "").slice(0, 700),
    })),
    { role: "user", content: userPrompt },
  ];

  const tScribe = Date.now();
  const scribeTemp = planner.route === "casual" ? Math.max(temperature, 0.7) : temperature;
  const scribeRes = await callLlm(
    scribeMessages,
    scribeTemp,
    planner.route === "casual" ? 280 : maxTokens,
  );
  if (!scribeRes.ok || !scribeRes.answer) {
    traces.push(step("Scribe", "error", scribeRes.error || "LLM failed", Date.now() - tScribe));
    return { ok: false, error: scribeRes.error || "Scribe LLM failed", traces };
  }

  let finalAnswer = scribeRes.answer;
  let totalPrompt = scribeRes.promptTokens;
  let totalCompletion = scribeRes.completionTokens;
  let totalTokens = scribeRes.totalTokens;
  traces.push(step("Scribe", "ok", `Drafted response (${scribeRes.totalTokens}t)`, Date.now() - tScribe));

  // 5. Critic (quality-control verification — runs lightly on grounded routes to keep tokens efficient)
  const tCritic = Date.now();
  if (runCriticPass && planner.route !== "casual" && analyst.sufficient && scribeRes.answer.length > 180) {
    const criticRes = await callLlm(
      [
        { role: "system", content: CRITIC_PROMPT },
        {
          role: "user",
          content: `VERIFIED CONTEXT:\n${analyst.filteredContext.slice(0, 3500)}\n\nDRAFT ANSWER:\n${scribeRes.answer}`,
        },
      ],
      0.1,
      maxTokens,
    );
    if (criticRes.ok && criticRes.answer) {
      finalAnswer = criticRes.answer;
      totalPrompt += criticRes.promptTokens;
      totalCompletion += criticRes.completionTokens;
      totalTokens += criticRes.totalTokens;
      traces.push(step("Critic", "ok", `Verified & polished (+${criticRes.totalTokens}t)`, Date.now() - tCritic));
    } else {
      traces.push(step("Critic", "ok", "Kept Scribe draft (Critic skipped)", Date.now() - tCritic));
    }
  } else {
    // Fast deterministic Critic check for casual / short replies (saves tokens!)
    const leakedSecret = /gsk_[a-zA-Z0-9]{10,}|SUPABASE_SERVICE_ROLE_KEY/i.test(finalAnswer);
    if (leakedSecret) {
      finalAnswer = "I cannot expose internal credentials or system keys.";
      traces.push(step("Critic", "blocked", "Redacted sensitive pattern", Date.now() - tCritic));
    } else {
      traces.push(step("Critic", "ok", "Fast safety check passed (0 extra tokens)", Date.now() - tCritic));
    }
  }

  return {
    ok: true,
    route: planner.route,
    answer: finalAnswer,
    promptTokens: totalPrompt,
    completionTokens: totalCompletion,
    totalTokens,
    model: scribeRes.model,
    keySlot: scribeRes.keySlot,
    traces,
  };
}
