export function scoreAptitudeAnswers(
  storedQuestions: unknown[],
  selectedAnswers?: Record<string, number>,
): Record<string, unknown>;

export function generateAptitudeSet(opts: {
  store: unknown;
  actor: unknown;
  topic?: string;
  difficulty?: string;
  count?: number;
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;

export function assistCoding(opts: {
  problem?: string;
  code?: string;
  language?: string;
  mode?: string;
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;

export function executeCodeInSandbox(opts: {
  code?: string;
  language?: string;
  stdin?: string;
}): Promise<Record<string, unknown>>;

export function startMockInterview(opts: {
  roleTitle?: string;
  difficulty?: string;
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;

export function evaluateInterviewAnswer(opts: {
  question?: string;
  answer?: string;
  roleTitle?: string;
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;

export function analyzeResume(opts: {
  resumeText?: string;
  targetRole?: string;
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;

export function generatePlacementRecommendations(opts: {
  academicContext: Record<string, unknown>;
  verifiedCompanies: unknown[];
  attempts: unknown[];
  callLlm: (msgs: Array<{ role: "system" | "user" | "assistant"; content: string }>, temp: number, maxTok: number) => Promise<{ ok: boolean; text?: string; error?: string }>;
}): Promise<Record<string, unknown>>;
