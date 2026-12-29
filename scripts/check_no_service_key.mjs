// Fails CI if browser-facing code or Vite env references SUPABASE_SERVICE_ROLE_KEY or OPENAI_API_KEY.
// Enforces SRS NFR-SEC-06.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const FORBIDDEN = ["SUPABASE_SERVICE_ROLE_KEY", "VITE_SUPABASE_SERVICE_ROLE_KEY", "VITE_OPENAI_API_KEY", "OPENAI_API_KEY", "service_role"];
const TARGETS = ["src", "index.html", ".env.example"];
const violations = [];

function scan(p) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const entry of readdirSync(p)) scan(join(p, entry));
    return;
  }
  if (!/\.(ts|tsx|js|jsx|html|css|json)$/.test(p)) return;
  const content = readFileSync(p, "utf8");
  for (const token of FORBIDDEN) {
    if (content.includes(token)) {
      violations.push(`${p}: contains forbidden reference "${token}"`);
    }
  }
}

for (const t of TARGETS) {
  if (t === ".env.example") continue; // comments explicitly warn against adding secrets
  scan(t);
}

if (violations.length) {
  console.error("Secret check failed:\n" + violations.join("\n"));
  process.exit(1);
}

console.log("Secret check OK: no privileged keys referenced in browser code.");
