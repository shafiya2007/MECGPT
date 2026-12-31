export interface MarsTraceStep {
  agent: "Planner" | "Scout" | "Analyst" | "Scribe" | "Critic";
  status: "ok" | "skipped" | "empty" | "blocked" | "error";
  detail: string;
  ms: number;
}

export interface MarsCouncilResult {
  ok: boolean;
  route?: string;
  answer?: string;
  error?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  model?: string;
  keySlot?: number;
  traces: MarsTraceStep[];
}

export function runMarsCouncil(opts: {
  message: string;
  language: "en" | "ta";
  mode: string;
  contextText: string;
  history?: Array<{ role: string; content: string }>;
  callLlm: (
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    temperature: number,
    maxTokens: number,
  ) => Promise<{
    ok: boolean;
    answer?: string;
    error?: string;
    model?: string;
    keySlot?: number;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  }>;
  temperature?: number;
  maxTokens?: number;
  runCriticPass?: boolean;
}): Promise<MarsCouncilResult>;
