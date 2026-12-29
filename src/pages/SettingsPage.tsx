import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Lock, Mic } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { isVoiceInputSupported, isVoiceOutputSupported } from "@/lib/voiceAdapter";
import { AiBackendSettings } from "@/components/ui/AiBackendSettings";
import type { DataRequestEntry, ThemeMode } from "@/types/domain";

export function SettingsPage() {
  const { i18n } = useTranslation();
  const {
    theme,
    language,
    notifPrefs,
    dataRequests,
    setTheme,
    setLanguage,
    toggleNotifPref,
    submitDataRequest,
  } = useAppStore();

  const [reqType, setReqType] = useState<DataRequestEntry["request_type"]>("correction");
  const [reqDesc, setReqDesc] = useState("");
  const [reqSent, setReqSent] = useState(false);

  const handleLang = (lang: "en" | "ta") => {
    setLanguage(lang);
    void i18n.changeLanguage(lang);
  };

  const handleDataRequest = (e: FormEvent) => {
    e.preventDefault();
    if (!reqDesc.trim()) return;
    submitDataRequest(reqType, reqDesc.trim());
    setReqDesc("");
    setReqSent(true);
    setTimeout(() => setReqSent(false), 3000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-on-surface">Settings &amp; Privacy</h1>
        <p className="text-xs text-on-surface-variant">
          Theme, bilingual language, voice support, notifications, and DPDP Act 2023 rights.
        </p>
      </div>

      {/* Theme & Language */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-on-surface">Theme</h2>
          <div className="mt-2 flex gap-2">
            {(["dark", "light", "system"] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  theme === mode
                    ? "bg-primary-container text-on-primary-container"
                    : "border border-outline-variant bg-surface-container-low text-on-surface-variant"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-on-surface">Language (English / தமிழ்)</h2>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => handleLang("en")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                language === "en"
                  ? "bg-primary-container text-on-primary-container"
                  : "border border-outline-variant bg-surface-container-low text-on-surface-variant"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => handleLang("ta")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                language === "ta"
                  ? "bg-primary-container text-on-primary-container"
                  : "border border-outline-variant bg-surface-container-low text-on-surface-variant"
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>
      </section>

      {/* AI Backend Provider (GroqCloud API Key) */}
      <AiBackendSettings />

      {/* Voice Capability */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5 text-xs">
        <div className="flex items-center gap-2">
          <Mic className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-on-surface">Voice Input &amp; Read-Aloud</h2>
        </div>
        <p className="mt-2 text-on-surface-variant">
          Speech Recognition: <strong>{isVoiceInputSupported() ? "Supported" : "Not supported in this browser"}</strong>
          {" · "}
          Speech Synthesis: <strong>{isVoiceOutputSupported() ? "Supported" : "Not supported in this browser"}</strong>
        </p>
        <p className="mt-1 text-on-surface-variant">
          Dictated text always appears in the composer for review before sending (FR-VCE-02).
        </p>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <h2 className="text-sm font-semibold text-on-surface">Notification Preferences</h2>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          Fee due and examination notifications cannot be muted (FR-NTF-04).
        </p>
        <div className="mt-3 space-y-2">
          {Object.entries(notifPrefs).map(([category, enabled]) => {
            const locked = category === "fees" || category === "exams";
            return (
              <div
                key={category}
                className="flex items-center justify-between rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs"
              >
                <span className="capitalize font-medium text-on-surface flex items-center gap-1.5">
                  {locked && <Lock className="h-3 w-3 text-warning" aria-hidden="true" />}
                  {category}
                </span>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => toggleNotifPref(category)}
                  className={`rounded-full px-3 py-1 font-semibold ${
                    enabled
                      ? "bg-success-container text-on-success-container"
                      : "bg-surface-container-high text-on-surface-variant"
                  } ${locked ? "opacity-75 cursor-not-allowed" : ""}`}
                >
                  {locked ? "Required" : enabled ? "Enabled" : "Muted"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* DPDP Data Request & Grievance Form */}
      <section className="rounded-md border border-outline-variant bg-surface-container p-5">
        <h2 className="text-sm font-semibold text-on-surface">
          DPDP Act 2023 — Data Rights &amp; Grievance Request
        </h2>
        <form onSubmit={handleDataRequest} className="mt-3 space-y-3 text-xs">
          <select
            value={reqType}
            onChange={(e) => setReqType(e.target.value as DataRequestEntry["request_type"])}
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
          >
            <option value="correction">Request Data Correction</option>
            <option value="access">Request Data Copy</option>
            <option value="erasure">Request Erasure</option>
            <option value="grievance">Raise Privacy Grievance</option>
          </select>
          <textarea
            rows={3}
            required
            value={reqDesc}
            onChange={(e) => setReqDesc(e.target.value)}
            placeholder="Describe your request..."
            className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-on-surface"
          />
          {reqSent && <p className="text-success font-medium">Request submitted to Admin Office.</p>}
          <button
            type="submit"
            className="rounded-md bg-primary-container px-4 py-2 font-semibold text-on-primary-container"
          >
            Submit Request
          </button>
        </form>
        {dataRequests.length > 0 && (
          <div className="mt-4 space-y-1.5 text-xs">
            {dataRequests.map((r) => (
              <div key={r.id} className="rounded bg-surface-container-low px-3 py-2">
                <span className="font-mono text-tertiary">{r.request_type}</span> — {r.description}{" "}
                <span className="text-warning">({r.status})</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
