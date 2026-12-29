import rawDemoData from "@/data/demoData.json";
import type {
  AchievementRecord,
  AnnouncementRecord,
  AppSettings,
  AssignmentRecord,
  AttendanceRecord,
  AuthUser,
  EventRecord,
  ExamScheduleRecord,
  FacultyRecord,
  FeeLedgerRecord,
  FeePaymentRecord,
  FeeStructureRecord,
  InternalMarkRecord,
  KnowledgeDoc,
  LeaveRecord,
  NoteRecord,
  NotificationRecord,
  StudentRecord,
  SubjectRecord,
  SyllabusUnitRecord,
  TimetableSlotRecord,
  UserRole,
} from "@/types/domain";

export interface DemoDataBundle {
  colleges: Array<{
    college_code: string;
    name: string;
    affiliation: string;
    city: string;
    state: string;
    website: string;
    is_demo: string;
  }>;
  departments: Array<{
    dept_code: string;
    college_code: string;
    name: string;
    established_year: string;
    hod_faculty_id: string;
    intake_per_year: string;
    is_demo: string;
  }>;
  faculty: FacultyRecord[];
  students: StudentRecord[];
  subjects: SubjectRecord[];
  syllabus_units: SyllabusUnitRecord[];
  timetable_slots: TimetableSlotRecord[];
  attendance_records: AttendanceRecord[];
  internal_marks: InternalMarkRecord[];
  fee_structures: FeeStructureRecord[];
  fee_ledger: FeeLedgerRecord[];
  fee_payments: FeePaymentRecord[];
  leave_records: LeaveRecord[];
  assignments: AssignmentRecord[];
  notes: NoteRecord[];
  exam_schedules: ExamScheduleRecord[];
  events: EventRecord[];
  achievements: AchievementRecord[];
  announcements: AnnouncementRecord[];
  notifications: NotificationRecord[];
  users: Array<{
    email: string;
    role: UserRole;
    full_name: string;
    linked_id: string;
    is_demo: string;
  }>;
  chat_test_questions: Array<{
    language: string;
    question: string;
    requester_role: string;
    requester_id: string;
    expected_intent: string;
    expected_behavior: string;
  }>;
  knowledge_base: KnowledgeDoc[];
}

export const demoData = rawDemoData as unknown as DemoDataBundle;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  attendanceThresholdPct: 75,
  condonationMinPct: 65,
  internalMaxMarks: 50,
  latePenaltyPct: 10,
  feeDueDate: "2027-01-15",
  lateFeePerDayInr: 100,
  medicalCertDays: 5,
  meritWaiverAvgPct: 85,
  meritWaiverPct: 10,
  chatRetentionMonths: 12,
};

export const DEMO_USERS: AuthUser[] = demoData.users.map((u, idx) => ({
  id: `demo-user-${idx + 1}`,
  email: u.email,
  role: u.role,
  full_name: u.full_name,
  linked_id: u.linked_id,
  dept_code: "CSE",
  is_demo: true,
}));

export const GUEST_USER: AuthUser = {
  id: "guest",
  email: "guest@shacollege.edu.in",
  role: "guest",
  full_name: "Guest Visitor",
  linked_id: "GUEST",
  dept_code: "",
  is_demo: true,
};

/** FR-STU-03: Attendance percentage rounded to 1 decimal place */
export function calcAttendancePct(attended: number, conducted: number): number {
  if (!conducted || conducted <= 0) return 0;
  return Math.round((attended / conducted) * 1000) / 10;
}

/** BR-01 & BR-02: Status label for attendance */
export function getAttendanceStatus(
  pct: number,
  threshold = 75,
  condonationMin = 65,
): "ok" | "condonation" | "critical" {
  if (pct >= threshold) return "ok";
  if (pct >= condonationMin) return "condonation";
  return "critical";
}

/** FR-STU-09: Inclusive day count between two ISO dates */
export function calcInclusiveDays(fromDate: string, toDate: string): number {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return 0;
  return Math.floor((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

/** NFR-PRV-04: Mask identifiers, emails, phone numbers, and fee amounts for logs */
export function maskIdentifier(value: string): string {
  if (!value) return "";
  if (value.includes("@")) {
    const [local, domain] = value.split("@");
    return `${local.slice(0, 2)}***@${domain}`;
  }
  if (value.length <= 4) return "****";
  return `${value.slice(0, 3)}***${value.slice(-2)}`;
}

export function formatINR(amount: number | string): string {
  const num = Number(amount);
  if (Number.isNaN(num)) return String(amount);
  return `₹${num.toLocaleString("en-IN")}`;
}

/** RLS simulation helpers matching Phase 1 SQL policies */
export function getVisibleStudents(
  user: AuthUser,
  students: StudentRecord[],
  faculty: FacultyRecord[],
): StudentRecord[] {
  if (user.role === "admin") return students;
  if (user.role === "hod") return students.filter((s) => s.dept_code === user.dept_code);
  if (user.role === "student") return students.filter((s) => s.reg_no === user.linked_id);
  if (user.role === "faculty") {
    const me = faculty.find((f) => f.faculty_id === user.linked_id);
    if (!me) return [];
    return students.filter((s) =>
      me.class_advisor_for ? me.class_advisor_for.includes(s.section) : s.dept_code === me.dept_code,
    );
  }
  return [];
}

export function getVisibleAttendance(
  user: AuthUser,
  records: AttendanceRecord[],
  subjects: SubjectRecord[],
  students: StudentRecord[],
): AttendanceRecord[] {
  if (user.role === "admin") return records;
  if (user.role === "student") return records.filter((r) => r.reg_no === user.linked_id);
  if (user.role === "faculty") {
    const assigned = new Set(
      subjects.filter((s) => s.faculty_id === user.linked_id).map((s) => s.subject_code),
    );
    return records.filter((r) => assigned.has(r.subject_code));
  }
  if (user.role === "hod") {
    const deptRegs = new Set(
      students.filter((s) => s.dept_code === user.dept_code).map((s) => s.reg_no),
    );
    return records.filter((r) => deptRegs.has(r.reg_no));
  }
  return [];
}

export function getVisibleMarks(
  user: AuthUser,
  records: InternalMarkRecord[],
  subjects: SubjectRecord[],
  students: StudentRecord[],
): InternalMarkRecord[] {
  if (user.role === "admin") return records;
  if (user.role === "student") return records.filter((r) => r.reg_no === user.linked_id);
  if (user.role === "faculty") {
    const assigned = new Set(
      subjects.filter((s) => s.faculty_id === user.linked_id).map((s) => s.subject_code),
    );
    return records.filter((r) => assigned.has(r.subject_code));
  }
  if (user.role === "hod") {
    const deptRegs = new Set(
      students.filter((s) => s.dept_code === user.dept_code).map((s) => s.reg_no),
    );
    return records.filter((r) => deptRegs.has(r.reg_no));
  }
  return [];
}

/** FR-FAC-06: Faculty CANNOT view student fee ledgers or payments */
export function getVisibleFeeLedger(
  user: AuthUser,
  ledger: FeeLedgerRecord[],
  students: StudentRecord[],
): FeeLedgerRecord[] {
  if (user.role === "admin") return ledger;
  if (user.role === "student") return ledger.filter((f) => f.reg_no === user.linked_id);
  if (user.role === "hod") {
    const deptRegs = new Set(
      students.filter((s) => s.dept_code === user.dept_code).map((s) => s.reg_no),
    );
    return ledger.filter((f) => deptRegs.has(f.reg_no));
  }
  return [];
}
