export const defaultPlacementStore: {
  listCompanies(actor: unknown): unknown[];
  addCompany(actor: unknown, payload: unknown): unknown;
  updateCompany(actor: unknown, id: string, payload: unknown): unknown;
  deleteCompany(actor: unknown, id: string): unknown;
  listQuestions(actor: unknown, filters?: Record<string, string | undefined>): unknown[];
  findCachedQuestions(opts: Record<string, unknown>): unknown[];
  saveQuestions(actor: unknown, items: unknown[], source?: string): unknown[];
  updateQuestion(actor: unknown, id: string, patch: unknown): unknown;
  deleteQuestion(actor: unknown, id: string): unknown;
  saveResume(actor: unknown, opts: { filename: string; extractedText: string; analysis: unknown }): unknown;
  listResumes(actor: unknown): unknown[];
  deleteResume(actor: unknown, id: string): unknown;
  recordAttempt(actor: unknown, payload: unknown): unknown;
  listAttempts(actor: unknown): unknown[];
  submitAptitudeAttempt(actor: unknown, payload: unknown, scoreFn: unknown): { duplicate: boolean; attempt: unknown };
  getPerformanceSummary(actor: unknown): Record<string, unknown>;
  listAuditLogs(actor: unknown, limit?: number): unknown[];
};
