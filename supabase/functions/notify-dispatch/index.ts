// Supabase Edge Function: notify-dispatch
// Scheduled job (09:00 IST daily) generating minimal privacy-safe alerts (FR-NTF-02, FR-NTF-05).
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: settingRow } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "attendance_threshold_pct")
    .single();
  const threshold = Number(settingRow?.value ?? 75);

  const { data: attRows } = await supabase
    .from("attendance_records")
    .select("reg_no, subject_code, attended, conducted");

  const alerts = (attRows ?? []).filter((r) => {
    if (!r.conducted) return false;
    return (r.attended / r.conducted) * 100 < threshold;
  });

  // FR-NTF-05: Email/external bodies contain ONLY the minimum prompt to sign in (no marks/balances/attendance numbers)
  const notifications = alerts.map((a) => ({
    notification_id: `NTF-ATT-${a.subject_code}-${Date.now()}`,
    trigger: "attendance_shortage",
    recipient_type: "student",
    recipient_id: a.reg_no,
    channel: "in_app",
    message: `Action required: Please sign in to CampusGPT to review your attendance status for ${a.subject_code}.`,
    scheduled_for: new Date().toISOString(),
    is_demo: false,
  }));

  if (notifications.length > 0) {
    await supabase.from("notifications").insert(notifications);
  }

  return new Response(
    JSON.stringify({ queued: notifications.length, threshold }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
