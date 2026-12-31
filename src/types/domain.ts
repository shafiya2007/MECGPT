export type UserRole = "guest" | "student" | "faculty" | "hod" | "admin";
export type Language = "en" | "ta";
export type ThemeMode = "light" | "dark" | "system";
export type IntentType = "structured" | "knowledge" | "mixed" | "refused" | "casual" | "pdf_rag";

export interface UploadedPdfDoc {
  id: string;
  userId: string;
  sessionId?: string | null;
  filename: string;
  contentHash: string;
  pageCount: number;
  chunkCount: number;
  needsOcr: boolean;
  status: "processing" | "ready" | "needs_ocr" | "failed";
  embeddingModel: string;
  createdAt: string;
  updatedAt: string;
  metadata?: {
    sizeBytes?: number;
    totalChars?: number;
    avgTokensPerChunk?: number;
  };
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  linked_id: string;
  dept_code: string;
  is_demo: boolean;
}

export interface ChatSource {
  type: "record" | "document" | "notice" | "event";
  title: string;
  id: string;
  updated_at: string;
  snippet?: string;
}

export interface ChatRequest {
  session_id?: string;
  message: string;
  language: Language;
  voice_input?: boolean;
}

export interface ChatResponse {
  answer: string;
  language: Language;
  intent: IntentType;
  sources: ChatSource[];
  requires_login?: boolean;
  not_found?: boolean;
  suggested_followups?: string[];
  contact_suggestion?: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  language: Language;
  intent?: IntentType;
  sources?: ChatSource[];
  requires_login?: boolean;
  not_found?: boolean;
  contact_suggestion?: string;
  suggested_followups?: string[];
  rating?: "helpful" | "not_helpful";
  voice_input?: boolean;
  ai_provider?: "groq" | "demo";
  ai_model?: string;
  ai_key_slot?: number;
  ai_cached?: boolean;
  ai_tokens?: number;
  ai_error?: string;
  agent_trace?: Array<{
    agent: "Planner" | "Scout" | "Analyst" | "Scribe" | "Critic";
    status: "ok" | "skipped" | "empty" | "blocked" | "error";
    detail: string;
    ms: number;
  }>;
  created_at: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface StudentRecord {
  reg_no: string;
  dept_code: string;
  name: string;
  email: string;
  batch_year: string;
  section: string;
  semester: string;
  status: string;
  hostel_block: string;
  transport_route: string;
  is_demo: string;
}

export interface FacultyRecord {
  faculty_id: string;
  dept_code: string;
  name: string;
  email: string;
  designation: string;
  class_advisor_for: string;
  phone_masked: string;
  is_demo: string;
}

export interface SubjectRecord {
  subject_code: string;
  dept_code: string;
  name: string;
  credits: string;
  type: string;
  faculty_id: string;
  semester: string;
  is_demo: string;
}

export interface SyllabusUnitRecord {
  subject_code: string;
  unit_no: string;
  title: string;
  topics: string;
  hours: string;
  is_demo: string;
}

export interface TimetableSlotRecord {
  class_section: string;
  day: string;
  period_no: string;
  start_time: string;
  end_time: string;
  subject_code: string;
  activity: string;
  batch: string;
  room: string;
  is_demo: string;
}

export interface AttendanceRecord {
  reg_no: string;
  subject_code: string;
  semester: string;
  attended: string;
  conducted: string;
  as_of_date: string;
  is_demo: string;
}

export interface InternalMarkRecord {
  reg_no: string;
  subject_code: string;
  test_name: string;
  max_marks: string;
  score: string;
  is_demo: string;
}

export interface FeeStructureRecord {
  fee_code: string;
  component: string;
  amount_inr: string;
  due_date: string;
  applies_to: string;
  semester: string;
  is_demo: string;
}

export interface FeeLedgerRecord {
  reg_no: string;
  semester: string;
  total_due_inr: string;
  paid_inr: string;
  balance_inr: string;
  status: string;
  notes: string;
  is_demo: string;
}

export interface FeePaymentRecord {
  receipt_no: string;
  reg_no: string;
  paid_on: string;
  amount_inr: string;
  mode: string;
  is_demo: string;
}

export interface LeaveRecord {
  leave_id: string;
  reg_no: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  days: string;
  status: string;
  approved_by_faculty_id: string;
  reason?: string;
  is_demo: string;
}

export interface AssignmentRecord {
  assignment_code: string;
  subject_code: string;
  title: string;
  deadline: string;
  total_students: string;
  submissions: string;
  is_demo: string;
}

export interface NoteRecord {
  item_id: string;
  item_type: string;
  title: string;
  subject_code: string;
  uploaded_by: string;
  uploaded_on: string;
  file_name: string;
  is_demo: string;
}

export interface ExamScheduleRecord {
  exam_id: string;
  exam_name: string;
  start_date: string;
  end_date: string;
  daily_time: string;
  venue: string;
  applies_to: string;
  is_demo: string;
}

export interface EventRecord {
  event_id: string;
  title: string;
  event_type: string;
  organizer: string;
  start_date: string;
  end_date: string;
  status: string;
  venue: string;
  is_demo: string;
}

export interface AchievementRecord {
  achievement_id: string;
  reg_no: string;
  achievement: string;
  event_id: string;
  rank_position: string;
  achieved_on: string;
  is_demo: string;
}

export interface AnnouncementRecord {
  announcement_id: string;
  posted_on: string;
  title: string;
  audience: string;
  posted_by: string;
  is_demo: string;
}

export interface NotificationRecord {
  notification_id: string;
  trigger: string;
  recipient_type: string;
  recipient_id: string;
  channel: string;
  message: string;
  scheduled_for: string;
  read?: boolean;
  is_demo: string;
}

export interface KnowledgeDoc {
  id: string;
  file: string;
  source_path: string;
  title: string;
  updated_at: string;
  content: string;
  visibility?: "public" | "students" | "faculty" | "hod" | "admin";
  status?: "queued" | "indexing" | "ready" | "needs_ocr" | "failed";
  version?: number;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string;
  actor_name: string;
  action: "INSERT" | "UPDATE" | "DELETE" | "EXPORT" | "AUTH_EVENT";
  table_name: string;
  record_key: string;
  summary: string;
  created_at: string;
}

export interface DataRequestEntry {
  id: string;
  user_id: string;
  request_type: "correction" | "erasure" | "grievance" | "access";
  description: string;
  status: "open" | "in_review" | "resolved";
  created_at: string;
}

export interface AppSettings {
  attendanceThresholdPct: number;
  condonationMinPct: number;
  internalMaxMarks: number;
  latePenaltyPct: number;
  feeDueDate: string;
  lateFeePerDayInr: number;
  medicalCertDays: number;
  meritWaiverAvgPct: number;
  meritWaiverPct: number;
  chatRetentionMonths: number;
}
