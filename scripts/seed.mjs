// Seeds CampusGPT demo data from ../csv into Supabase.
// Usage: node scripts/seed.mjs            (resets demo rows, then inserts)
//        node scripts/seed.mjs --no-reset (insert only; fails on duplicates)
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CSV_DIR = join(here, "..", "csv");
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_PASSWORD = "Demo@12345" } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (never ship this key to the browser).");
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const noReset = process.argv.includes("--no-reset");

// Minimal RFC-4180 CSV parser (handles quoted fields and "" escapes).
function parseCsv(text) {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      if (field !== "" || row.length) { row.push(field); rows.push(row); }
      row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] === "" || r[i] === undefined ? null : r[i]])));
}

const load = (name) => parseCsv(readFileSync(join(CSV_DIR, `${name}.csv`), "utf8"));

// Insert order respects foreign keys. Reset runs in reverse order.
const TABLES = [
  ["colleges", "colleges", "college_code"],
  ["departments", "departments", "dept_code"],
  ["faculty", "faculty", "faculty_id"],
  ["students", "students", "reg_no"],
  ["subjects", "subjects", "subject_code"],
  ["syllabus_units", "syllabus_units", "subject_code,unit_no"],
  ["timetable_slots", "timetable_slots", null],
  ["attendance_records", "attendance_records", "reg_no,subject_code,semester"],
  ["internal_marks", "internal_marks", "reg_no,subject_code,test_name"],
  ["fee_structures", "fee_structures", "fee_code"],
  ["fee_ledger", "fee_ledger", "reg_no,semester"],
  ["fee_payments", "fee_payments", "receipt_no"],
  ["leave_records", "leave_records", "leave_id"],
  ["assignments", "assignments", "assignment_code"],
  ["notes", "notes", "item_id"],
  ["exam_schedules", "exam_schedules", "exam_id"],
  ["events", "events", "event_id"],
  ["achievements", "achievements", "achievement_id"],
  ["announcements", "announcements", "announcement_id"],
  ["notifications", "notifications", "notification_id"],
];

async function resetDemo() {
  for (const [table] of [...TABLES].reverse()) {
    const { error } = await supabase.from(table).delete().eq("is_demo", true);
    if (error) throw new Error(`reset ${table}: ${error.message}`);
  }
  console.log("Reset: demo rows removed");
}

async function seedUsers() {
  const { data: list, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (listErr) throw listErr;
  for (const u of load("users")) {
    let authId = list.users.find((x) => x.email === u.email)?.id;
    if (!authId) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: u.email, password: DEMO_PASSWORD, email_confirm: true,
        user_metadata: { full_name: u.full_name, role: u.role },
      });
      if (error) throw new Error(`create auth user ${u.email}: ${error.message}`);
      authId = data.user.id;
    }
    const { error } = await supabase.from("users").upsert({
      id: authId, email: u.email, role: u.role, full_name: u.full_name, linked_id: u.linked_id, is_demo: true,
    });
    if (error) throw new Error(`users ${u.email}: ${error.message}`);
  }
  console.log(`Seeded ${load("users").length} demo logins (password from DEMO_PASSWORD)`);
}

async function main() {
  if (!noReset) await resetDemo();
  for (const [file, table, conflict] of TABLES) {
    const rows = load(file);
    if (!rows.length) continue;
    const q = conflict ? supabase.from(table).upsert(rows, { onConflict: conflict })
                       : supabase.from(table).insert(rows);
    const { error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    console.log(`Seeded ${table}: ${rows.length} rows`);
  }
  // Subjects and faculty reference each other only through faculty_id, so the
  // HOD link is set after both tables exist.
  const { error: hodErr } = await supabase.from("departments")
    .update({ hod_faculty_id: "FAC001" }).eq("dept_code", "CSE");
  if (hodErr) throw hodErr;
  await seedUsers();
  console.log("Done. Structured demo data is loaded. Next: node scripts/ingest_knowledge.mjs");
}

main().catch((e) => { console.error("Seed failed:", e.message); process.exit(1); });
