// Fails CI if any key in src/locales/en.json is missing from src/locales/ta.json (or vice versa).
// Enforces SRS NFR-LOC-01.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const enPath = resolve("src/locales/en.json");
const taPath = resolve("src/locales/ta.json");

if (!existsSync(enPath) || !existsSync(taPath)) {
  console.error("Missing locale files:", { enPath, taPath });
  process.exit(1);
}

function flatten(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flatten(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys;
}

const en = new Set(flatten(JSON.parse(readFileSync(enPath, "utf8"))));
const ta = new Set(flatten(JSON.parse(readFileSync(taPath, "utf8"))));

const missingInTa = [...en].filter((k) => !ta.has(k));
const missingInEn = [...ta].filter((k) => !en.has(k));

if (missingInTa.length || missingInEn.length) {
  if (missingInTa.length) console.error("Missing in ta.json:", missingInTa);
  if (missingInEn.length) console.error("Missing in en.json:", missingInEn);
  process.exit(1);
}

console.log(`i18n parity OK: ${en.size} keys match in en.json and ta.json.`);
