// Quick check after seeding: row counts and one attendance calculation.
import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
for (const t of ["students", "faculty", "subjects", "attendance_records", "internal_marks", "fee_ledger", "events", "notifications"]) {
  const { count } = await supabase.from(t).select("*", { count: "exact", head: true });
  console.log(t.padEnd(20), count);
}
const { data } = await supabase.from("attendance_records").select("attended,conducted").eq("reg_no", "DIT23CS001").eq("subject_code", "CS502").single();
console.log("Arun OS attendance:", ((data.attended / data.conducted) * 100).toFixed(1) + "% (expected 78.3%)");
