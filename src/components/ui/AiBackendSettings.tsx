import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldAlert,
  Trash2,
  Zap,
} from "lucide-react";

interface GroqStatus {
  configured: boolean;
  model: string;
  maskedKey: string;
  maskedBackupKey: string;
}

interface LimitsConfig {
  requestsPerMinute: number;
  dailyRequestCap: number;
  dailyTokenCap: number;
}

interface UsageStats {
  dayKey: string;
  requestsToday: number;
  cacheHitsToday: number;
  blockedToday: number;
  promptTokensToday: number;
  completionTokensToday: number;
  totalTokensToday: number;
  lastKeySlot: number;
  lastModel: string;
  cacheEntries: number;
}

interface AiConfigStatus {
  configured: boolean;
  primary: "groq";
  temperature: number;
  limits: LimitsConfig;
  usage: UsageStats;
  groq: GroqStatus;
}

const GROQ_MODELS = [
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile (Recommended)" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant (Fastest)" },
  { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B (32k Context)" },
  { id: "gemma2-9b-it", label: "Gemma 2 9B Instruct" },
];

export function AiBackendSettings() {
  const [status, setStatus] = useState<AiConfigStatus>({
    configured: false,
    primary: "groq",
    temperature: 0.3,
    limits: { requestsPerMinute: 10, dailyRequestCap: 100, dailyTokenCap: 80000 },
    usage: {
      dayKey: "",
      requestsToday: 0,
      cacheHitsToday: 0,
      blockedToday: 0,
      promptTokensToday: 0,
      completionTokensToday: 0,
      totalTokensToday: 0,
      lastKeySlot: 0,
      lastModel: "",
      cacheEntries: 0,
    },
    groq: { configured: false, model: GROQ_MODELS[0].id, maskedKey: "", maskedBackupKey: "" },
  });

  const [groqKey, setGroqKey] = useState("");
  const [groqBackupKey, setGroqBackupKey] = useState("");
  const [groqModel, setGroqModel] = useState(GROQ_MODELS[0].id);

  const [rpm, setRpm] = useState(10);
  const [dailyReqs, setDailyReqs] = useState(100);
  const [dailyTokens, setDailyTokens] = useState(80000);
  const [temperature, setTemperature] = useState(0.3);

  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const applyStatus = (data: AiConfigStatus) => {
    setStatus(data);
    setGroqModel(data.groq.model);
    setRpm(data.limits.requestsPerMinute);
    setDailyReqs(data.limits.dailyRequestCap);
    setDailyTokens(data.limits.dailyTokenCap);
    setTemperature(data.temperature);
  };

  const loadStatus = async () => {
    try {
      const res = await fetch("/api/ai/config");
      if (!res.ok) return;
      applyStatus((await res.json()) as AiConfigStatus);
    } catch {
      // static build without dev proxy
    }
  };

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveGroq = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("save-groq");
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: groqKey.trim(),
          backupApiKey: groqBackupKey.trim(),
          model: groqModel.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error ?? "Failed to save GroqCloud settings." });
      } else {
        applyStatus(data as AiConfigStatus);
        setGroqKey("");
        setGroqBackupKey("");
        setFeedback({
          ok: true,
          msg: "GroqCloud keys & model saved securely on backend!",
        });
      }
    } catch {
      setFeedback({ ok: false, msg: "Could not reach backend proxy (/api/ai/config)." });
    } finally {
      setBusy(null);
    }
  };

  const saveLimits = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("limits");
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          temperature: Number(temperature),
          limits: {
            requestsPerMinute: Number(rpm),
            dailyRequestCap: Number(dailyReqs),
            dailyTokenCap: Number(dailyTokens),
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        applyStatus(data as AiConfigStatus);
        setFeedback({ ok: true, msg: "Rate limits, token budget & temperature updated." });
      } else {
        setFeedback({ ok: false, msg: data.error ?? "Failed to update limits." });
      }
    } finally {
      setBusy(null);
    }
  };

  const testGroq = async () => {
    setBusy("test-groq");
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/test", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setFeedback({
          ok: true,
          msg: `GroqCloud Key #${data.slot} verified (${data.model})!`,
        });
      } else {
        setFeedback({ ok: false, msg: data.error ?? "Connection test failed." });
      }
    } catch {
      setFeedback({ ok: false, msg: "Connection test failed." });
    } finally {
      setBusy(null);
    }
  };

  const removeSlot = async (slot: 1 | 2) => {
    setBusy(`del-${slot}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/ai/config", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot }),
      });
      if (res.ok) {
        applyStatus((await res.json()) as AiConfigStatus);
        setFeedback({ ok: true, msg: `Removed GroqCloud Key Slot ${slot}.` });
      }
    } finally {
      setBusy(null);
    }
  };

  const tokenPct = Math.min(
    100,
    Math.round((status.usage.totalTokensToday / Math.max(1, status.limits.dailyTokenCap)) * 100),
  );

  return (
    <section className="rounded-md border border-outline-variant bg-surface-container p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-on-surface">
            AI RAG Backend — GroqCloud (Primary, 2 Key Slots + Whisper)
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            status.configured
              ? "bg-success-container text-on-success-container"
              : "bg-warning-container text-on-warning-container"
          }`}
        >
          {status.configured ? (
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
          )}
          {status.configured ? `Live Groq RAG (Temp ${status.temperature})` : "Demo Mode (No key set)"}
        </span>
      </div>

      {/* Live Token Usage & Rate Limit Telemetry */}
      <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <Activity className="h-4 w-4 text-tertiary" aria-hidden="true" />
            <span>Today&apos;s Token Usage &amp; Savings ({status.usage.dayKey || "today"})</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="text-[11px] font-semibold text-primary hover:underline"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded bg-surface-container p-2.5">
            <span className="text-on-surface-variant">Requests</span>
            <p className="mt-0.5 font-mono font-bold text-on-surface tabular-nums">
              {status.usage.requestsToday} / {status.limits.dailyRequestCap}
            </p>
          </div>
          <div className="rounded bg-surface-container p-2.5">
            <span className="text-on-surface-variant">Tokens Used</span>
            <p className="mt-0.5 font-mono font-bold text-primary tabular-nums">
              {status.usage.totalTokensToday.toLocaleString()}
            </p>
          </div>
          <div className="rounded bg-surface-container p-2.5">
            <span className="text-on-surface-variant">Cache Hits (0 tok)</span>
            <p className="mt-0.5 font-mono font-bold text-success tabular-nums">
              {status.usage.cacheHitsToday}
            </p>
          </div>
          <div className="rounded bg-surface-container p-2.5">
            <span className="text-on-surface-variant">Rate-Blocked</span>
            <p className="mt-0.5 font-mono font-bold text-warning tabular-nums">
              {status.usage.blockedToday}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-on-surface-variant font-mono">
            <span>Daily token budget: {tokenPct}% used</span>
            <span>{status.limits.dailyTokenCap.toLocaleString()} max</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
            <div
              className={`h-full transition-all ${
                tokenPct >= 85 ? "bg-error" : tokenPct >= 60 ? "bg-warning" : "bg-primary-container"
              }`}
              style={{ width: `${tokenPct}%` }}
            />
          </div>
        </div>
      </div>

      {feedback && (
        <p className={`text-xs font-medium ${feedback.ok ? "text-success" : "text-error"}`}>
          {feedback.msg}
        </p>
      )}

      {/* GroqCloud Key Form (2 Key Slots + Editable Model) */}
      <form
        onSubmit={(e) => void saveGroq(e)}
        className="rounded-md border border-outline-variant bg-surface-container-low p-4 space-y-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-on-surface">
            GroqCloud API Keys (Auto-Failover: Key #1 → Key #2)
          </h3>
          <span className="text-[11px] text-on-surface-variant">
            Stored strictly on backend (<code className="font-mono text-primary">.groq.local.json</code>)
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {/* Slot 1 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-on-surface-variant font-medium">Key Slot 1 (Primary)</span>
              <span className="font-mono text-on-surface-variant flex items-center gap-1">
                {status.groq.maskedKey || "Not set"}
                {status.groq.maskedKey && (
                  <button
                    type="button"
                    aria-label="Remove Groq key 1"
                    onClick={() => void removeSlot(1)}
                    className="text-error hover:opacity-80"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
              <KeyRound className="h-3.5 w-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
              <input
                type="password"
                autoComplete="off"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder={status.groq.maskedKey ? "Replace Key 1..." : "gsk_..."}
                className="w-full bg-transparent font-mono text-on-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Slot 2 */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-on-surface-variant font-medium">Key Slot 2 (Backup)</span>
              <span className="font-mono text-on-surface-variant flex items-center gap-1">
                {status.groq.maskedBackupKey || "Not set"}
                {status.groq.maskedBackupKey && (
                  <button
                    type="button"
                    aria-label="Remove Groq key 2"
                    onClick={() => void removeSlot(2)}
                    className="text-error hover:opacity-80"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
              <KeyRound className="h-3.5 w-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
              <input
                type="password"
                autoComplete="off"
                value={groqBackupKey}
                onChange={(e) => setGroqBackupKey(e.target.value)}
                placeholder={status.groq.maskedBackupKey ? "Replace Key 2..." : "gsk_... (backup)"}
                className="w-full bg-transparent font-mono text-on-surface focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Editable Groq Model ID */}
        <div>
          <label
            htmlFor="groq-model-input"
            className="block text-[11px] font-medium text-on-surface-variant mb-1"
          >
            Groq Model ID (pick a preset or type any model slug manually)
          </label>
          <input
            id="groq-model-input"
            list="groq-model-presets"
            type="text"
            value={groqModel}
            onChange={(e) => setGroqModel(e.target.value)}
            placeholder="e.g. llama-3.3-70b-versatile"
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface placeholder:text-on-surface-variant/60"
          />
          <datalist id="groq-model-presets">
            {GROQ_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </datalist>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="submit"
            disabled={busy === "save-groq"}
            className="inline-flex items-center gap-1.5 rounded bg-primary-container px-4 py-2 font-semibold text-on-primary-container hover:opacity-90"
          >
            {busy === "save-groq" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save GroqCloud Settings
          </button>
          {status.groq.configured && (
            <button
              type="button"
              disabled={busy === "test-groq"}
              onClick={() => void testGroq()}
              className="inline-flex items-center gap-1.5 rounded border border-outline-variant bg-surface-container-high px-3 py-2 font-semibold text-on-surface hover:border-primary"
            >
              {busy === "test-groq" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Test Connection
            </button>
          )}
        </div>
      </form>

      {/* Rate Limits & Temperature Controls */}
      <form
        onSubmit={(e) => void saveLimits(e)}
        className="grid gap-3 rounded-md border border-outline-variant bg-surface-container-low p-4 text-xs sm:grid-cols-5 items-end"
      >
        <div>
          <label className="block font-medium text-on-surface-variant mb-1">Temperature</label>
          <input
            type="number"
            min={0}
            max={1}
            step={0.1}
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface"
          />
        </div>
        <div>
          <label className="block font-medium text-on-surface-variant mb-1">Req / Min</label>
          <input
            type="number"
            min={1}
            max={120}
            value={rpm}
            onChange={(e) => setRpm(Number(e.target.value))}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface"
          />
        </div>
        <div>
          <label className="block font-medium text-on-surface-variant mb-1">Daily Req Cap</label>
          <input
            type="number"
            min={1}
            max={10000}
            value={dailyReqs}
            onChange={(e) => setDailyReqs(Number(e.target.value))}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface"
          />
        </div>
        <div>
          <label className="block font-medium text-on-surface-variant mb-1">Daily Token Cap</label>
          <input
            type="number"
            min={1000}
            step={1000}
            value={dailyTokens}
            onChange={(e) => setDailyTokens(Number(e.target.value))}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 font-mono text-on-surface"
          />
        </div>
        <button
          type="submit"
          disabled={busy === "limits"}
          className="rounded bg-primary-container px-3 py-1.5 font-semibold text-on-primary-container"
        >
          Save Limits
        </button>
      </form>
    </section>
  );
}
