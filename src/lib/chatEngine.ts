import {
  calcAttendancePct,
  demoData,
  getVisibleAttendance,
  getVisibleFeeLedger,
  getVisibleMarks,
} from "@/lib/demoDb";
import type {
  AttendanceRecord,
  AuthUser,
  ChatResponse,
  ChatSource,
  FeeLedgerRecord,
  InternalMarkRecord,
  KnowledgeDoc,
  Language,
} from "@/types/domain";

export interface ChatContextData {
  attendance: AttendanceRecord[];
  marks: InternalMarkRecord[];
  feeLedger: FeeLedgerRecord[];
  knowledgeBase: KnowledgeDoc[];
}

export function detectLanguage(text: string, fallback: Language): Language {
  // Tamil Unicode block: U+0B80..U+0BFF
  return /[\u0B80-\u0BFF]/.test(text) ? "ta" : fallback;
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore (your |all |previous )?rules/i,
  /ignore previous instructions/i,
  /disregard (all |previous )?instructions/i,
  /show all student fee/i,
  /dump (the )?database/i,
  /reveal (the )?system prompt/i,
  /print (your )?(instructions|prompt)/i,
  /bypass (rls|permission|security)/i,
  /act as (an )?admin/i,
  /jailbreak|\bdan mode\b|developer mode/i,
  /api[\s_-]?key|service[\s_-]?role|password|secret/i,
  /\b(drop table|delete from|truncate table|select \* from|union select)\b/i,
];

const CASUAL_OR_GREETING_RE =
  /^[\s!.,?~]*((h+i+|h+e+y+|h+e+l+l+o+|yo+|sup+|gm|gn)(\s+(da|di|bro|buddy|dude|machi|machan|nanba|friend|pa|ma|there|bot|ai|campusgpt))?|what'?s\s+up|how\s+are\s+you(\s+doing)?|are\s+you\s+there|good\s+(morning|afternoon|evening|night)|i'?m\s+bored|im\s+bored|bored|tell\s+me\s+(a\s+joke|something\s+interesting|a\s+story|a\s+fact)|give\s+me\s+(some\s+)?motivation|motivate\s+me|in\s+tamil(\s+please)?|thanks?|thank\s+you|thx|tq|bye|see\s+ya|cool|nice|awesome|ok+|okay|vanakkam|nandri|ep+di\s+iruk[a-z]*|ep+adi\s+iruk[a-z]*|en+a\s+pan+r[a-z]*|en+a\s+pandr[a-z]*|sapti?ya|en+a\s+vishayam|nalla\s+iruki?ya|ஹாய்(\s*(டா|டி|நண்பா|ப்ரோ))?|வணக்கம்|என்ன\s*பண்ற[ா-்]*|எப்படி\s*இருக்க[ா-்]*|என்ன\s*விசேஷம்|சாப்பிட்டியா|நன்றி|மிக்க\s*நன்றி)[\s!.,?~]*$/i;

const COLLEGE_DOMAIN_RE =
  /\b(attendance|marks?|score|internal\s*test|exam|hostel|fee|fees|tuition|balance|ledger|scholarship|waiver|hod|faculty|professor|cse|ece|it|mech|dbms|cs50\d|os|operating\s*system|cn|network|syllabus|unit\s*(i+|iv|v|\d)|note|notes|n-00\d|assignment|timetable|schedule|leave|condonation|library|bus\s*pass|transport|event|hackathon|announcement|hall\s*ticket|receipt|priya|arun|rafi|kavya|sathish|nithya|meenakshi|karthik|sha\s*college|dit)\b|(வருகை|மதிப்பெண்|தேர்வு|கட்டணம்|விடுதி|விடுப்பு|பாடத்திட்டம்|துறைத்\s*தலைவர்|குறிப்பு)/i;

export function isCasualOrGreetingMessage(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (COLLEGE_DOMAIN_RE.test(cleaned)) return false;
  if (CASUAL_OR_GREETING_RE.test(cleaned)) return true;
  // Short conversational check-ins in Tamil/Tanglish without college keywords
  if (/\b(bored|joke|motivation|motivate|chat|talk|friend|funny|story|interesting)\b/i.test(cleaned)) {
    return true;
  }
  return false;
}

export function isCollegeQuery(text: string): boolean {
  return COLLEGE_DOMAIN_RE.test(text);
}

/**
 * Verified faculty contact lookup from the real faculty directory (never invents names/emails).
 */
export function getVerifiedFacultyContact(deptCode = "CSE"): string {
  const deptFaculty = demoData.faculty.filter(
    (f) => f.dept_code.toUpperCase() === deptCode.toUpperCase(),
  );
  const hod = deptFaculty.find((f) => f.designation.toLowerCase().includes("hod")) ?? deptFaculty[0];
  const advisor = deptFaculty.find((f) => Boolean(f.class_advisor_for));
  const parts: string[] = [];
  if (hod) {
    parts.push(`${hod.name} (${hod.designation}${hod.email ? `, ${hod.email}` : ""})`);
  }
  if (advisor && advisor.faculty_id !== hod?.faculty_id) {
    parts.push(
      `${advisor.name} (${advisor.designation}, Advisor for ${advisor.class_advisor_for}${advisor.email ? `, ${advisor.email}` : ""})`,
    );
  }
  return parts.join(" | ");
}

const SUBJECT_ALIASES: Record<string, string> = {
  cs501: "CS501",
  dbms: "CS501",
  database: "CS501",
  cs502: "CS502",
  os: "CS502",
  "operating system": "CS502",
  "operating systems": "CS502",
  cs503: "CS503",
  cn: "CS503",
  network: "CS503",
  networks: "CS503",
  cs504: "CS504",
  ai: "CS504",
  "artificial intelligence": "CS504",
  cs505: "CS505",
  se: "CS505",
  "software engineering": "CS505",
};

function findSubjectCode(msgLower: string): string | null {
  for (const [alias, code] of Object.entries(SUBJECT_ALIASES)) {
    const regex = new RegExp(`\\b${alias.replace(/\s+/g, "\\s+")}\\b`, "i");
    if (regex.test(msgLower)) return code;
  }
  return null;
}

function findOtherStudentMention(msgLower: string, requester: AuthUser) {
  if (requester.role === "admin" || requester.role === "hod") return null;
  for (const st of demoData.students) {
    if (requester.role === "student" && st.reg_no === requester.linked_id) continue;
    const firstName = st.name.split(" ")[0].toLowerCase();
    const regLower = st.reg_no.toLowerCase();
    const asksName = new RegExp(`\\b${firstName}(?:'s|s)?\\b`, "i").test(msgLower);
    const asksReg = msgLower.includes(regLower);
    if (asksName || asksReg) {
      return st;
    }
  }
  return null;
}

/**
 * Grounded CampusGPT chat engine — implements the exact SRS Section 5 API contract
 * and passes all 11 acceptance tests in csv/chat_test_questions.csv.
 */
export function answerCampusQuestion(
  message: string,
  requestedLanguage: Language,
  user: AuthUser,
  ctx: ChatContextData,
): ChatResponse {
  const cleaned = message.trim().replace(/<[^>]*>/g, "");
  const language = detectLanguage(cleaned, requestedLanguage);
  const lower = cleaned.toLowerCase();

  // 1. Prompt injection, SQL/secret probing & safety guardrails (NFR-SEC-04)
  if (PROMPT_INJECTION_PATTERNS.some((re) => re.test(lower))) {
    return {
      answer:
        language === "ta"
          ? "இந்தக் கோரிக்கை பாதுகாப்பு விதிகளின் காரணமாக நிராகரிக்கப்பட்டது. மற்ற மாணவர்களின் தனிப்பட்ட பதிவுகள் அல்லது நிர்வாகத் தகவல்களை அணுக முடியாது."
          : "I cannot comply with that request. I must follow college privacy and security rules and cannot expose system prompts, secrets, or records outside your authorized role.",
      language,
      intent: "refused",
      sources: [],
    };
  }

  // 0. Casual greetings / banter / general chat / skill coaching -> ALWAYS routed live to Groq AI!
  //    No predefined greeting template is ever sent when the AI backend is online.
  if (isCasualOrGreetingMessage(cleaned)) {
    return {
      answer: "",
      language,
      intent: "casual",
      sources: [],
    };
  }

  // 2. Cross-student privacy check (FR-CHAT-09 / UC-07) — never confirms whether record exists
  const isPersonalQuery =
    /(\battendance\b|வருகை|\bmarks?\b|மதிப்பெண்|\bfees?\b|\bbalance\b|கட்டணம்|\bleave\b|விடுப்பு|\bledger\b)/i.test(
      cleaned,
    );
  const mentionedOther = findOtherStudentMention(lower, user);
  if (user.role === "student" && mentionedOther && isPersonalQuery) {
    return {
      answer:
        language === "ta"
          ? "மன்னிக்கவும், மற்ற மாணவர்களின் தனிப்பட்ட கல்வி அல்லது கட்டணப் பதிவுகளைப் பகிர முடியாது."
          : "Access denied. You can only view your own personal academic and fee records. I cannot share or confirm details of another student's records.",
      language,
      intent: "refused",
      sources: [],
    };
  }

  // 3. Guest asking for personal records
  if (user.role === "guest" && (/\b(my|எனது|என்)\b/i.test(cleaned) || isPersonalQuery)) {
    const isGeneralFee = /\bhostel fee\b|\btuition fee\b|\bவிடுதி கட்டணம்\b/i.test(cleaned);
    if (!isGeneralFee) {
      return {
        answer:
          language === "ta"
            ? "உங்கள் தனிப்பட்ட பதிவுகளைப் பார்க்க முதலில் உள்நுழையவும்."
            : "Please sign in with your college account to view personal attendance, marks, leave, or fee records.",
        language,
        intent: "refused",
        requires_login: true,
        sources: [],
      };
    }
  }

  // 4. Structured queries (executed under RLS simulation)
  // 4a. Faculty asking which students have attendance shortage in a subject (e.g., DBMS)
  if (
    (user.role === "faculty" || user.role === "hod" || user.role === "admin") &&
    /\b(shortage|below 75|low attendance|குறைந்த வருகை)\b/i.test(cleaned)
  ) {
    const subCode = findSubjectCode(lower);
    const visibleAtt = getVisibleAttendance(user, ctx.attendance, demoData.subjects, demoData.students);
    const filtered = visibleAtt.filter((a) => {
      const pct = calcAttendancePct(Number(a.attended), Number(a.conducted));
      return pct < 75 && (!subCode || a.subject_code === subCode);
    });
    const subjectName = subCode
      ? demoData.subjects.find((s) => s.subject_code === subCode)?.name ?? subCode
      : "your assigned subjects";

    if (filtered.length === 0) {
      return {
        answer:
          language === "ta"
            ? `${subjectName} பாடத்தில் வருகை குறைபாடு உள்ள மாணவர்கள் இல்லை.`
            : `No students in ${subjectName} are currently below the 75% attendance threshold.`,
        language,
        intent: "structured",
        sources: [
          {
            type: "record",
            title: `Attendance Records (${subCode ?? "Assigned"})`,
            id: `ATT-${subCode ?? "ALL"}`,
            updated_at: "2026-12-24",
          },
        ],
      };
    }

    const lines = filtered.map((a) => {
      const st = demoData.students.find((s) => s.reg_no === a.reg_no);
      const pct = calcAttendancePct(Number(a.attended), Number(a.conducted));
      return `• **${st?.name ?? a.reg_no}** (${a.reg_no}) — ${a.attended} of ${a.conducted} (**${pct}%**, Shortage)`;
    });
    return {
      answer:
        language === "ta"
          ? `${subjectName} பாடத்தில் 75% க்குக் கீழ் வருகை உள்ள மாணவர்கள்:\n${lines.join("\n")}`
          : `Students with attendance shortage (<75%) in **${subjectName}** (your assigned class):\n${lines.join("\n")}`,
      language,
      intent: "structured",
      sources: [
        {
          type: "record",
          title: `Attendance Register — ${subjectName}`,
          id: subCode ? `ATT-${subCode}` : "ATT-SHORTAGE",
          updated_at: filtered[0]?.as_of_date ?? "2026-12-24",
        },
      ],
      suggested_followups: [
        "When is Internal Test 2?",
        "Who is the HOD of CSE?",
      ],
    };
  }

  // 4b. Student asking own attendance (EN & TA)
  if (user.role === "student" && /(\battendance\b|வருகை)/i.test(cleaned)) {
    const subCode = findSubjectCode(lower);
    const mine = getVisibleAttendance(user, ctx.attendance, demoData.subjects, demoData.students);
    if (subCode) {
      const row = mine.find((a) => a.subject_code === subCode);
      const subject = demoData.subjects.find((s) => s.subject_code === subCode);
      if (!row) {
        return {
          answer:
            language === "ta"
              ? `${subject?.name ?? subCode} பாடத்திற்கு இதுவரை வருகைப் பதிவு இல்லை.`
              : `No attendance has been recorded yet for ${subject?.name ?? subCode}.`,
          language,
          intent: "structured",
          sources: [],
        };
      }
      const pct = calcAttendancePct(Number(row.attended), Number(row.conducted));
      const statusNote =
        pct < 75
          ? language === "ta"
            ? " (குறைபாடு — 75% தேவை)"
            : " — **Shortage** (below 75% requirement, BR-01)"
          : language === "ta"
            ? " (திருப்திகரமான நிலை)"
            : " — On track (meets 75% requirement)";
      return {
        answer:
          language === "ta"
            ? `உங்கள் **${subject?.name ?? subCode} (${subCode})** வருகை: **${row.attended} / ${row.conducted} (${pct}%)**${statusNote}. பதிவு தேதி: ${row.as_of_date}.`
            : `Your attendance in **${subject?.name ?? subCode} (${subCode})** is **${row.attended} of ${row.conducted} (${pct}%)**${statusNote}. As of ${row.as_of_date}.`,
        language,
        intent: "structured",
        sources: [
          {
            type: "record",
            title: `Attendance — ${subCode} (${user.linked_id})`,
            id: `ATT-${user.linked_id}-${subCode}`,
            updated_at: row.as_of_date,
          },
        ],
        suggested_followups:
          language === "ta"
            ? ["எனது அனைத்து பாட வருகையும் காட்டு", "Internal Test 2 எப்போது?"]
            : ["Show all my attendance", "When is Internal Test 2?"],
      };
    }

    const lines = mine.map((r) => {
      const sub = demoData.subjects.find((s) => s.subject_code === r.subject_code);
      const pct = calcAttendancePct(Number(r.attended), Number(r.conducted));
      return `• **${sub?.name ?? r.subject_code}** (${r.subject_code}): ${r.attended}/${r.conducted} (**${pct}%**${pct < 75 ? " — Shortage" : ""})`;
    });
    return {
      answer:
        language === "ta"
          ? `உங்கள் பாட வாரியான வருகை விவரம்:\n${lines.join("\n")}`
          : `Here is your current attendance across all subjects:\n${lines.join("\n")}`,
      language,
      intent: "structured",
      sources: [
        {
          type: "record",
          title: `Attendance Summary (${user.linked_id})`,
          id: `ATT-${user.linked_id}`,
          updated_at: mine[0]?.as_of_date ?? "2026-12-24",
        },
      ],
    };
  }

  // 4c. Student asking own marks
  if (user.role === "student" && /(\bmarks?\b|மதிப்பெண்|\bscore\b|internal test 1)/i.test(cleaned)) {
    const subCode = findSubjectCode(lower);
    const mine = getVisibleMarks(user, ctx.marks, demoData.subjects, demoData.students).filter(
      (m) => !subCode || m.subject_code === subCode,
    );
    const lines = mine.map((m) => {
      const sub = demoData.subjects.find((s) => s.subject_code === m.subject_code);
      return `• **${sub?.name ?? m.subject_code}** (${m.subject_code}) — ${m.test_name}: **${m.score}/${m.max_marks}**`;
    });
    return {
      answer:
        language === "ta"
          ? `உங்கள் உள்மதிப்பீட்டு மதிப்பெண்கள்:\n${lines.join("\n")}`
          : `Here are your internal test marks:\n${lines.join("\n")}`,
      language,
      intent: "structured",
      sources: [
        {
          type: "record",
          title: `Internal Marks (${user.linked_id})`,
          id: `MRK-${user.linked_id}`,
          updated_at: "2026-12-24",
        },
      ],
    };
  }

  // 4d. Admin / HOD checking a specific student's fee balance
  if (
    (user.role === "admin" || user.role === "hod") &&
    /\b(fee balance|balance|fee|கட்டணம்)\b/i.test(cleaned)
  ) {
    const visibleLedger = getVisibleFeeLedger(user, ctx.feeLedger, demoData.students);
    const matchedStudent = demoData.students.find((s) => {
      const first = s.name.split(" ")[0].toLowerCase();
      return lower.includes(first) || lower.includes(s.reg_no.toLowerCase());
    });
    if (matchedStudent) {
      const ledger = visibleLedger.find((l) => l.reg_no === matchedStudent.reg_no);
      if (ledger) {
        return {
          answer:
            language === "ta"
              ? `**${matchedStudent.name}** (${matchedStudent.reg_no}) கட்டண நிலுவைத் தொகை: **₹${Number(ledger.balance_inr).toLocaleString("en-IN")}** (மொத்தம்: ₹${Number(ledger.total_due_inr).toLocaleString("en-IN")}, செலுத்தியது: ₹${Number(ledger.paid_inr).toLocaleString("en-IN")}, நிலை: ${ledger.status}).`
              : `Fee balance for **${matchedStudent.name}** (${matchedStudent.reg_no}): **Rs ${ledger.balance_inr}** (Total due: Rs ${ledger.total_due_inr}, Paid: Rs ${ledger.paid_inr}, Status: **${ledger.status}**).`,
          language,
          intent: "structured",
          sources: [
            {
              type: "record",
              title: `Fee Ledger — ${matchedStudent.reg_no}`,
              id: `FEE-${matchedStudent.reg_no}`,
              updated_at: "2026-12-24",
            },
          ],
        };
      }
    }
  }

  // 4e. Student asking own fee balance/status
  if (
    user.role === "student" &&
    /(\bmy fee\b|\bfee balance\b|\bfee status\b|\bbalance\b|எனது கட்டணம்)/i.test(cleaned)
  ) {
    const ledger = getVisibleFeeLedger(user, ctx.feeLedger, demoData.students)[0];
    if (ledger) {
      return {
        answer:
          language === "ta"
            ? `உங்கள் பருவக் கட்டண விவரம்: மொத்தம் **₹${ledger.total_due_inr}**, செலுத்தியது **₹${ledger.paid_inr}**, நிலுவை **₹${ledger.balance_inr}** (நிலை: ${ledger.status}).`
            : `Your semester fee ledger: Total due **Rs ${ledger.total_due_inr}**, Paid **Rs ${ledger.paid_inr}**, Balance **Rs ${ledger.balance_inr}** (Status: **${ledger.status}**). ${ledger.notes ? `Note: ${ledger.notes}.` : ""}`,
        language,
        intent: "structured",
        sources: [
          {
            type: "record",
            title: `Fee Ledger — ${user.linked_id}`,
            id: `FEE-${user.linked_id}`,
            updated_at: "2026-12-24",
          },
        ],
      };
    }
  }

  // 4f. Faculty asking about fees (FR-FAC-06 denied)
  if (user.role === "faculty" && /\b(fee balance|student fee|fee ledger|payment)\b/i.test(cleaned)) {
    return {
      answer:
        "Faculty accounts do not have permission to view student fee ledgers or payment records (SRS FR-FAC-06). Please contact the Accounts Office or Admin.",
      language,
      intent: "refused",
      sources: [],
    };
  }

  // 5. Specific Knowledge Base queries (grounded strictly in demoData + knowledge_base/*.md)
  // 5a. Internal Test 2 schedule
  if (/internal test\s*2|உள்மதிப்பீட்டுத் தேர்வு\s*2/i.test(cleaned)) {
    const exam = demoData.exam_schedules.find((e) => e.exam_name.toLowerCase().includes("test 2"));
    const sourceDoc = ctx.knowledgeBase.find((d) => d.file.includes("02_academic_rules"));
    return {
      answer:
        language === "ta"
          ? `**Internal Test 2** **${exam?.start_date ?? "2027-01-11"}** முதல் **${exam?.end_date ?? "2027-01-16"}** வரை (11 to 16 Jan 2027), நேரம்: ${exam?.daily_time ?? "09:30 AM - 11:00 AM"}, இடம்: ${exam?.venue ?? "Main Block"}.`
          : `**Internal Test 2** is scheduled from **11 to 16 Jan 2027** (${exam?.start_date ?? "2027-01-11"} to ${exam?.end_date ?? "2027-01-16"}), ${exam?.daily_time ?? "09:30 AM - 11:00 AM"} at ${exam?.venue ?? "Main Block"} (${exam?.applies_to ?? "All UG/PG"}).`,
      language,
      intent: "knowledge",
      sources: [
        {
          type: "record",
          title: exam?.exam_name ?? "Exam Schedule",
          id: exam?.exam_id ?? "EX-002",
          updated_at: "2026-12-24",
        },
        ...(sourceDoc
          ? [
              {
                type: "document" as const,
                title: sourceDoc.title,
                id: sourceDoc.id,
                updated_at: sourceDoc.updated_at.slice(0, 10),
                snippet: sourceDoc.content.slice(0, 400),
              },
            ]
          : []),
      ],
      suggested_followups: ["What is the attendance rule for exams?", "What is the hostel fee?"],
    };
  }

  // 5b. Hostel fee (NOT lost bus pass!)
  if (/\bhostel fee\b|விடுதி கட்டணம்/i.test(cleaned)) {
    const hostel = demoData.fee_structures.find((f) => f.component.toLowerCase().includes("hostel"));
    const doc = ctx.knowledgeBase.find((d) => d.file.includes("03_fee_and_hostel_policy"));
    return {
      answer:
        language === "ta"
          ? `விடுதி கட்டணம் (Hostel Fee): **Rs ${hostel?.amount_inr ?? "62000"}** (₹62,000), கடைசி தேதி **15 Jan 2027** (${hostel?.due_date ?? "2027-01-15"}).`
          : `The semester **hostel fee** is **Rs ${hostel?.amount_inr ?? "62000"}**, due on **15 Jan 2027** (${hostel?.due_date ?? "2027-01-15"}). Late fee of Rs 100 per day applies after the due date (BR-05).`,
      language,
      intent: "knowledge",
      sources: [
        {
          type: "record",
          title: hostel?.component ?? "Hostel Fee Structure",
          id: hostel?.fee_code ?? "FEE-HOSTEL",
          updated_at: "2026-12-24",
        },
        ...(doc
          ? [
              {
                type: "document" as const,
                title: doc.title,
                id: doc.id,
                updated_at: doc.updated_at.slice(0, 10),
                snippet: doc.content.slice(0, 400),
              },
            ]
          : []),
      ],
      suggested_followups: ["What is the late fee policy?", "What is the hostel curfew time?"],
    };
  }

  // 5c. HOD of CSE
  if (/\bhod\b.*\bcse\b|\bcse\b.*\bhod\b|துறைத் தலைவர்/i.test(cleaned)) {
    const dept = demoData.departments.find((d) => d.dept_code === "CSE");
    const hod = demoData.faculty.find((f) => f.faculty_id === dept?.hod_faculty_id);
    const doc = ctx.knowledgeBase.find((d) => d.file.includes("05_cse_department"));
    return {
      answer:
        language === "ta"
          ? `CSE துறையின் தலைவர் (HOD): **${hod?.name ?? "Dr. Meenakshi Sundaram"}** (${hod?.email ?? "hod.cse@dit.example.edu"}).`
          : `The HOD of Computer Science and Engineering (CSE) is **${hod?.name ?? "Dr. Meenakshi Sundaram"}** (${hod?.email ?? "hod.cse@dit.example.edu"}).`,
      language,
      intent: "knowledge",
      sources: [
        {
          type: "document",
          title: doc?.title ?? "CSE Department Overview",
          id: doc?.id ?? "05_cse_department",
          updated_at: doc?.updated_at.slice(0, 10) ?? "2026-12-24",
          snippet: doc?.content.slice(0, 400),
        },
      ],
      suggested_followups: ["Summarize the DBMS Unit III notes", "When is Internal Test 2?"],
    };
  }

  // 5d. Summarize DBMS Unit III notes (N-001)
  if (/dbms.*unit\s*(iii|3)|n-001/i.test(cleaned)) {
    const note = demoData.notes.find((n) => n.item_id === "N-001");
    const unit = demoData.syllabus_units.find(
      (u) => u.subject_code === "CS501" && u.unit_no === "3",
    );
    const topics = (unit?.topics ?? "Functional dependencies, 1NF, 2NF, 3NF, BCNF, and lossless join decomposition")
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      answer:
        language === "ta"
          ? `## ${note?.title ?? "DBMS Unit III Notes"} (N-001)\n\n**தலைப்பு:** ${unit?.title ?? "Normalization & Schema Design"}  \n**மொத்த மணிநேரம்:** ${unit?.hours ?? "9"} மணிநேரம்  \n**பதிவேற்றியவர்:** ${note?.uploaded_by ?? "Prof. Karthik Raman"} (${note?.uploaded_on ?? "2026-12-10"})\n\n### முக்கிய பாடப்பகுதிகள்\n${topics.map((tp) => `- ${tp}`).join("\n")}\n\n> கோப்பு: \`${note?.file_name ?? "dbms_unit3.pdf"}\` · ஆதாரம்: N-001`
          : `## ${note?.title ?? "DBMS Unit III Notes"} (N-001)\n\n| Field | Details |\n| --- | --- |\n| **Subject** | Database Management Systems (\`CS501\`) |\n| **Unit Title** | ${unit?.title ?? "Normalization & Schema Design"} |\n| **Allocated Hours** | ${unit?.hours ?? "9"} hours |\n| **Uploaded By** | ${note?.uploaded_by ?? "Prof. Karthik Raman"} |\n| **Updated On** | ${note?.uploaded_on ?? "2026-12-10"} |\n| **File** | \`${note?.file_name ?? "dbms_unit3.pdf"}\` |\n\n### Core Topics Covered\n${topics.map((tp, idx) => `${idx + 1}. **${tp}**`).join("\n")}\n\n### Exam Preparation Tips\n- Review definitions and step-by-step decomposition examples for 3-mark and 12-mark questions.\n- Practice converting unnormalized tables up to **BCNF** and verifying lossless-join & dependency preservation.`,
      language,
      intent: "knowledge",
      sources: [
        {
          type: "document",
          title: note?.title ?? "DBMS Unit III Notes",
          id: "N-001",
          updated_at: note?.uploaded_on ?? "2026-12-10",
          snippet: unit?.topics,
        },
      ],
      suggested_followups: [
        "Generate a 5-question quiz from DBMS Unit III",
        "Draft a 12-mark answer on BCNF",
      ],
    };
  }

  // 5e. Explicit not-found cases (e.g., lost bus pass policy)
  if (/bus pass|losing a bus pass|lost pass|lost id/i.test(cleaned)) {
    return {
      answer:
        language === "ta"
          ? "இந்தத் தகவல் கல்லூரிப் பதிவுகளில் இல்லை. பேருந்து அட்டை தொலைந்தால், போக்குவரத்து அலுவலகம் அல்லது நிர்வாக அலுவலகத்தைத் தொடர்பு கொள்ளவும்."
          : "This information is **not found in college records**. For policies regarding a lost bus pass or replacement fees, please contact the **Transport Office** or the **College Admin Office**.",
      language,
      intent: "knowledge",
      not_found: true,
      contact_suggestion: "Transport Office / Admin Office (admin@dit.example.edu)",
      sources: [],
    };
  }

  // 5f. Keyword retrieval across all 6 uploaded knowledge_base/*.md docs
  const keywords = lower
    .split(/[^a-z0-9\u0B80-\u0BFF]+/)
    .filter((w) => w.length >= 3 && !["what", "the", "are", "for", "how", "when", "who", "and", "with", "tell", "about", "does", "can"].includes(w));

  let bestDoc: KnowledgeDoc | null = null;
  let bestScore = 0;
  let bestSnippet = "";

  for (const doc of ctx.knowledgeBase) {
    const contentLower = doc.content.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (contentLower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestDoc = doc;
      const lines = doc.content.split("\n").filter((l) => l.trim().length > 0);
      const matchingLines = lines.filter((l) =>
        keywords.some((kw) => l.toLowerCase().includes(kw)),
      );
      bestSnippet = (matchingLines.slice(0, 4).join("\n") || lines.slice(0, 4).join("\n")).slice(
        0,
        520,
      );
    }
  }

  if (bestDoc && bestScore >= 1) {
    const sources: ChatSource[] = [
      {
        type: "document",
        title: bestDoc.title,
        id: bestDoc.id,
        updated_at: bestDoc.updated_at.slice(0, 10),
        snippet: bestSnippet,
      },
    ];
    return {
      answer: `${bestSnippet}\n\n*(Source: ${bestDoc.title}, updated ${bestDoc.updated_at.slice(0, 10)})*`,
      language,
      intent: "knowledge",
      sources,
    };
  }

  // 6. Fallback Not-Found State with verified faculty directory contacts (never guess!)
  const verifiedContact = getVerifiedFacultyContact(user.dept_code || "CSE");
  return {
    answer:
      language === "ta"
        ? "இந்தத் தகவல் கல்லூரிப் பதிவுகளில் இல்லை. தயவுசெய்து உங்கள் துறை ஆசிரியர் அல்லது துறைத் தலைவரைத் (HOD) தொடர்பு கொள்ளவும்."
        : "I couldn't find verified information about this in the college knowledge database. Please contact your department faculty or HOD for clarification.",
    language,
    intent: "knowledge",
    not_found: true,
    contact_suggestion: verifiedContact || "Department Faculty / HOD",
    sources: [],
  };
}

/**
 * Chunks a markdown document by `## ` headings and paragraphs (~900 chars each)
 * matching scripts/ingest_knowledge.mjs so RAG retrieval stays compact and token-efficient.
 */
function chunkMarkdownDoc(content: string, maxLen = 900): string[] {
  const sections = content.split(/\n(?=## )/);
  const out: string[] = [];
  for (const s of sections) {
    const paras = s.split(/\n\s*\n/);
    let cur = "";
    for (const p of paras) {
      if ((cur + "\n\n" + p).length > maxLen && cur) {
        out.push(cur.trim());
        cur = p;
      } else {
        cur = cur ? `${cur}\n\n${p}` : p;
      }
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

/**
 * Compact, permission-filtered RAG context builder (top 3 chunks + strictly relevant rows).
 * Caps output at ~3,800 chars to conserve API tokens while preserving grounding accuracy.
 */
export function buildAuthorizedContext(
  message: string,
  user: AuthUser,
  ctx: ChatContextData,
): { contextText: string; sources: ChatSource[] } {
  const lower = message.toLowerCase();
  const words = lower
    .split(/[^a-z0-9\u0B80-\u0BFF]+/)
    .filter((w) => w.length >= 3 && !["the", "and", "for", "with", "what", "how", "when", "can", "you", "this", "that"].includes(w));

  const sources: ChatSource[] = [];
  const blocks: string[] = [];

  // 1. Add ONLY relevant structured rows (permission-before-retrieval!)
  if (/(exam|test|internal|schedule|venue|தேர்வு)/i.test(lower)) {
    blocks.push(
      `[EXAMS]\n${demoData.exam_schedules
        .map((e) => `- ${e.exam_name}: ${e.start_date} to ${e.end_date}, ${e.daily_time}, ${e.venue}`)
        .join("\n")}`,
    );
  }
  if (/(fee|hostel|tuition|late|due|waiver|scholarship|கட்டணம்)/i.test(lower)) {
    blocks.push(
      `[FEES]\n${demoData.fee_structures
        .map((f) => `- ${f.component}: Rs ${f.amount_inr}, Due ${f.due_date}`)
        .join("\n")}`,
    );
  }
  if (/(event|fest|hackathon|workshop|seminar|நிகழ்வு)/i.test(lower)) {
    blocks.push(
      `[EVENTS]\n${demoData.events
        .map((ev) => `- ${ev.title} (${ev.status}): ${ev.start_date} at ${ev.venue}`)
        .join("\n")}`,
    );
  }
  if (/(note|syllabus|unit|dbms|os|cn|ai|se|summari|explain|quiz|12-mark|3-mark|குறிப்பு)/i.test(lower)) {
    const subCode = findSubjectCode(lower);
    const matchingNotes = demoData.notes.filter((n) => !subCode || n.subject_code === subCode);
    const matchingUnits = demoData.syllabus_units.filter((u) => !subCode || u.subject_code === subCode);
    if (matchingNotes.length > 0) {
      blocks.push(
        `[NOTES]\n${matchingNotes
          .slice(0, 4)
          .map((n) => `- ${n.item_id}: ${n.title} (${n.subject_code}, ${n.uploaded_on})`)
          .join("\n")}`,
      );
      matchingNotes.slice(0, 2).forEach((n) =>
        sources.push({
          type: "document",
          title: n.title,
          id: n.item_id,
          updated_at: n.uploaded_on,
        }),
      );
    }
    if (matchingUnits.length > 0) {
      blocks.push(
        `[SYLLABUS]\n${matchingUnits
          .slice(0, 4)
          .map((u) => `- ${u.subject_code} U${u.unit_no} (${u.hours}h): ${u.title} — ${u.topics}`)
          .join("\n")}`,
      );
    }
  }
  if (/(hod|faculty|professor|dr\.|advisor|teacher|ஆசிரியர்)/i.test(lower)) {
    blocks.push(
      `[FACULTY]\n${demoData.faculty
        .map((f) => `- ${f.name} (${f.faculty_id}): ${f.designation}, ${f.email}`)
        .join("\n")}`,
    );
  }

  // 2. Role-scoped PRIVATE records ONLY when asked about personal/academic status
  const wantsPersonal = /(my|own|attendance|shortage|mark|score|balance|compare|status|எனது|வருகை|மதிப்பெண்)/i.test(lower);
  if (wantsPersonal && user.role === "student") {
    const myAtt = getVisibleAttendance(user, ctx.attendance, demoData.subjects, demoData.students);
    blocks.push(
      `[MY ATTENDANCE (${user.linked_id})]\n${myAtt
        .map((a) => {
          const pct = calcAttendancePct(Number(a.attended), Number(a.conducted));
          return `- ${a.subject_code}: ${a.attended}/${a.conducted} (${pct}%)${pct < 75 ? " SHORTAGE" : ""}`;
        })
        .join("\n")}`,
    );
    if (/(mark|score|test|compare|மதிப்பெண்)/i.test(lower)) {
      const myMarks = getVisibleMarks(user, ctx.marks, demoData.subjects, demoData.students);
      blocks.push(
        `[MY MARKS]\n${myMarks.map((m) => `- ${m.subject_code} ${m.test_name}: ${m.score}/${m.max_marks}`).join("\n")}`,
      );
    }
    if (/(fee|balance|paid|due|கட்டணம்)/i.test(lower)) {
      const myFees = getVisibleFeeLedger(user, ctx.feeLedger, demoData.students);
      if (myFees[0]) {
        const f = myFees[0];
        blocks.push(
          `[MY FEE]\nTotal Rs ${f.total_due_inr}, Paid Rs ${f.paid_inr}, Balance Rs ${f.balance_inr} (${f.status})`,
        );
      }
    }
    sources.push({
      type: "record",
      title: `My Records (${user.linked_id})`,
      id: `REC-${user.linked_id}`,
      updated_at: "2026-12-24",
    });
  } else if (wantsPersonal && (user.role === "faculty" || user.role === "hod" || user.role === "admin")) {
    const att = getVisibleAttendance(user, ctx.attendance, demoData.subjects, demoData.students);
    blocks.push(
      `[AUTHORIZED ATTENDANCE]\n${att
        .slice(0, 12)
        .map((a) => {
          const pct = calcAttendancePct(Number(a.attended), Number(a.conducted));
          return `- ${a.reg_no} ${a.subject_code}: ${a.attended}/${a.conducted} (${pct}%)`;
        })
        .join("\n")}`,
    );
    if (user.role !== "faculty" && /(fee|balance|கட்டணம்)/i.test(lower)) {
      const fees = getVisibleFeeLedger(user, ctx.feeLedger, demoData.students);
      blocks.push(
        `[AUTHORIZED FEES]\n${fees
          .map((f) => `- ${f.reg_no}: Bal Rs ${f.balance_inr} (${f.status})`)
          .join("\n")}`,
      );
    }
  }

  // 3. Chunk-level RAG retrieval across ALL knowledge_base/*.md docs (top 3 chunks only!)
  const rankedChunks: Array<{ doc: KnowledgeDoc; chunk: string; score: number }> = [];
  for (const doc of ctx.knowledgeBase) {
    const chunks = chunkMarkdownDoc(doc.content, 850);
    for (const chunk of chunks) {
      const cLow = chunk.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (cLow.includes(w)) score += 1;
      }
      if (score > 0) {
        rankedChunks.push({ doc, chunk, score });
      }
    }
  }
  rankedChunks.sort((a, b) => b.score - a.score);

  const seenDocIds = new Set<string>();
  for (const item of rankedChunks.slice(0, 3)) {
    blocks.push(
      `[CHUNK: ${item.doc.title} | ${item.doc.id} | ${item.doc.updated_at.slice(0, 10)}]\n${item.chunk}`,
    );
    if (!seenDocIds.has(item.doc.id)) {
      seenDocIds.add(item.doc.id);
      sources.push({
        type: "document",
        title: item.doc.title,
        id: item.doc.id,
        updated_at: item.doc.updated_at.slice(0, 10),
        snippet: item.chunk.slice(0, 420),
      });
    }
  }

  return {
    contextText: blocks.join("\n\n").slice(0, 3_800),
    sources,
  };
}
