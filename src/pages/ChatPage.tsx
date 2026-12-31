import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  Copy,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import {
  isAnyVoiceInputSupported,
  isVoiceInputSupported,
  isVoiceOutputSupported,
  speakText,
  startVoiceDictation,
  startVoiceNoteRecording,
  stopSpeaking,
} from "@/lib/voiceAdapter";
import { NotFoundCard, PermissionLock } from "@/components/ui/StateCards";
import { SourceViewerDrawer } from "@/components/ui/SourceViewerDrawer";
import { EditableAnswerView } from "@/components/ui/EditableAnswerView";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import type { ChatSource } from "@/types/domain";

const STARTER_PROMPTS: Record<string, string[]> = {
  student: [
    "Hi da",
    "வணக்கம்",
    "What is my attendance in OS?",
    "எனது OS வருகை எவ்வளவு?",
    "When is Internal Test 2?",
    "What is the hostel fee?",
    "Summarize the DBMS Unit III notes",
    "Show Priya's marks",
  ],
  faculty: [
    "Which students have attendance shortage in DBMS?",
    "When is Internal Test 2?",
    "Summarize the DBMS Unit III notes",
    "Who is the HOD of CSE?",
  ],
  hod: [
    "Which students have attendance shortage in DBMS?",
    "What is the fee balance for Sathish Kumar P?",
    "Who is the HOD of CSE?",
    "When is Internal Test 2?",
  ],
  admin: [
    "What is the fee balance for Sathish Kumar P?",
    "What is the hostel fee?",
    "When is Internal Test 2?",
    "Who is the HOD of CSE?",
  ],
  guest: [
    "Who is the HOD of CSE?",
    "When is Internal Test 2?",
    "What is the hostel fee?",
    "What is the policy on losing a bus pass?",
  ],
};

export function ChatPage() {
  const { t } = useTranslation();
  const {
    user,
    language,
    activeSessionId,
    messages,
    isThinking,
    sendMessage,
    rateMessage,
    uploadedPdfs,
    selectedPdfIds,
    pdfBusy,
    pdfStatus,
    pdfError,
    loadUploadedPdfs,
    uploadPdf,
    togglePdfSelection,
    deletePdf,
  } = useAppStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadUploadedPdfs();
  }, [user?.linked_id, loadUploadedPdfs]);

  const [input, setInput] = useState("");
  const [voiceUsed, setVoiceUsed] = useState(false);
  const [voiceState, setVoiceState] = useState<"idle" | "listening" | "recording" | "transcribing">("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<ChatSource | null>(null);
  const [backendStatus, setBackendStatus] = useState<string>("Checking AI backend...");
  const stopRef = useRef<(() => void) | null>(null);
  const baseInputRef = useRef("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/ai/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { configured?: boolean; groq?: { configured: boolean; model: string } } | null) => {
        if (!cfg || !cfg.configured) {
          setBackendStatus("Demo Mode (configure GroqCloud API key in Settings)");
        } else if (cfg.groq?.configured) {
          setBackendStatus(`Live AI: GroqCloud (${cfg.groq.model})`);
        }
      })
      .catch(() => setBackendStatus("Demo Mode"));
  }, []);

  const sessionMessages = activeSessionId
    ? messages.filter((m) => m.session_id === activeSessionId)
    : messages;

  const starters = STARTER_PROMPTS[user?.role ?? "guest"] ?? STARTER_PROMPTS.guest;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [sessionMessages.length, isThinking]);

  useEffect(() => {
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  const handleSubmit = async (e?: FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || isThinking) return;
    setInput("");
    const wasVoice = voiceUsed && !overrideText;
    setVoiceUsed(false);
    await sendMessage(text, wasVoice);
  };

  const toggleDictation = async () => {
    setVoiceError(null);

    if (voiceState === "listening" || voiceState === "recording") {
      stopRef.current?.();
      stopRef.current = null;
      if (voiceState === "listening") setVoiceState("idle");
      return;
    }

    if (voiceState === "transcribing") return;

    baseInputRef.current = input.trim();

    if (isVoiceInputSupported()) {
      setVoiceState("listening");
      const stopFn = startVoiceDictation(
        language,
        (transcript) => {
          // FR-VCE-02: Populate existing controlled composer so user can edit before sending (never auto-send)
          const prefix = baseInputRef.current;
          setInput(prefix ? `${prefix} ${transcript}` : transcript);
          setVoiceUsed(true);
        },
        (errMsg) => {
          setVoiceError(errMsg);
          setVoiceState("idle");
          stopRef.current = null;
        },
        () => {
          setVoiceState("idle");
          stopRef.current = null;
        },
      );
      stopRef.current = stopFn;
      return;
    }

    // Fallback: record audio voice note and transcribe via backend Groq Whisper
    const stopRec = await startVoiceNoteRecording(
      language,
      (text) => {
        const prefix = baseInputRef.current;
        setInput(prefix ? `${prefix} ${text}` : text);
        setVoiceUsed(true);
        setVoiceState("idle");
      },
      (status) => setVoiceState(status),
      (errMsg) => {
        setVoiceError(errMsg);
        setVoiceState("idle");
      },
    );
    stopRef.current = stopRec;
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSpeak = (id: string, content: string, lang: "en" | "ta") => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    speakText(content.replace(/\*\*/g, ""), lang, () => setSpeakingId(null));
  };

  return (
    <div className="flex h-full flex-col">
      {/* Live AI Backend Indicator */}
      <div className="flex items-center justify-between border-b border-outline-variant glass-panel-subtle px-4 py-1.5 text-[11px]">
        <span className="font-medium text-on-surface-variant">{backendStatus}</span>
        <span className="font-mono text-tertiary">6 KB Docs · 22 CSV Tables Grounded</span>
      </div>

      {/* Message Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {sessionMessages.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center px-2 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-container text-on-primary-container shadow-sm">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-4 max-w-md text-sm text-on-surface-variant">
                {language === "ta"
                  ? "கல்லூரி, PDF குறிப்புகள், திறன் மேம்பாடு அல்லது சாதாரண உரையாடல் — எதை வேண்டுமானாலும் தொடங்குங்கள்."
                  : "Ask about campus, drop a PDF to study with NotebookLM-style answers, or talk through a goal you want to build."}
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {starters.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSubmit(undefined, prompt)}
                    className="rounded-full border border-outline-variant bg-surface-container px-3.5 py-2 text-xs font-medium text-on-surface transition-colors hover:border-primary hover:text-primary"
                  >
                    {prompt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/60 bg-primary-container/10 px-3.5 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary-container/20"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{language === "ta" ? "PDF பதிவேற்று" : "Upload PDF"}</span>
                </button>
              </div>
            </div>
          ) : (
            sessionMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "user" ? (
                  <div className="max-w-[85%] rounded-xl bg-primary-container px-4 py-2.5 text-sm text-on-primary-container shadow-lg shadow-primary-container/25 border border-white/15 text-left break-words whitespace-pre-wrap">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full max-w-[92%] space-y-2.5 rounded-xl glass-panel p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        CampusGPT
                      </span>
                      {msg.intent && (
                        <div className="flex items-center gap-1.5">
                          {msg.ai_provider === "groq" && (
                            <span
                              title={`${msg.ai_model ?? "GroqCloud"}${msg.ai_key_slot ? ` (Key #${msg.ai_key_slot})` : ""}${msg.ai_tokens ? ` · ${msg.ai_tokens} tokens` : ""}`}
                              className="rounded-full bg-success-container px-2 py-0.5 font-mono text-[10px] font-semibold text-on-success-container"
                            >
                              Groq
                              {msg.ai_cached ? " · Cached" : msg.ai_tokens ? ` · ${msg.ai_tokens}t` : ""}
                            </span>
                          )}
                          <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-on-surface-variant">
                            {msg.intent}
                          </span>
                        </div>
                      )}
                    </div>

                    {msg.intent === "refused" ? (
                      <PermissionLock
                        title={msg.requires_login ? "Sign In Required" : "Request Refused"}
                        message={msg.content}
                      />
                    ) : msg.not_found ? (
                      <NotFoundCard message={msg.content} contact={msg.contact_suggestion} />
                    ) : (
                      <EditableAnswerView content={msg.content} isTamil={msg.language === "ta"} />
                    )}

                    {/* Subtle backend warning if live LLM failed and fell back to local verified records */}
                    {msg.ai_error && (
                      <p className="rounded border border-warning/40 bg-warning-container/20 px-2.5 py-1.5 text-[11px] text-warning">
                        AI fallback note: {msg.ai_error} (showing verified local college record)
                      </p>
                    )}

                    {/* MARS 5-Agent Council Trace (collapsible) */}
                    {msg.agent_trace && msg.agent_trace.length > 0 && (
                      <details className="rounded border border-outline-variant/60 bg-surface-container-low px-2.5 py-1.5 text-[11px]">
                        <summary className="cursor-pointer font-mono font-semibold text-primary">
                          MARS Council ({msg.agent_trace.map((s) => s.agent).join(" → ")})
                        </summary>
                        <div className="mt-1.5 space-y-1">
                          {msg.agent_trace.map((s) => (
                            <div key={s.agent} className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                              <span className="font-bold text-on-surface w-14">{s.agent}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 uppercase ${
                                  s.status === "ok"
                                    ? "bg-success-container text-on-success-container"
                                    : s.status === "blocked"
                                      ? "bg-error-container text-on-error-container"
                                      : "bg-surface-container-high text-on-surface-variant"
                                }`}
                              >
                                {s.status}
                              </span>
                              <span className="text-on-surface-variant flex-1">{s.detail}</span>
                              <span className="text-on-surface-variant/70">{s.ms}ms</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                    {/* Citations / Sources Row (FR-CHAT-07) */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="border-t border-outline-variant pt-2.5">
                        <p className="text-[11px] font-semibold text-on-surface-variant">
                          {t("chat.sources")}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.sources.map((src) => (
                            <button
                              key={src.id}
                              type="button"
                              onClick={() => setActiveSource(src)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-left text-[11px] text-on-surface hover:border-tertiary"
                            >
                              <FileText className="h-3 w-3 shrink-0 text-tertiary" aria-hidden="true" />
                              <span className="font-medium">{src.title}</span>
                              <span className="font-mono text-on-surface-variant">{src.id}</span>
                              <span className="text-on-surface-variant">· {src.updated_at}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Follow-up chips */}
                    {msg.suggested_followups && msg.suggested_followups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.suggested_followups.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => void handleSubmit(undefined, f)}
                            className="rounded-full border border-outline-variant px-2.5 py-1 text-[11px] text-on-surface-variant hover:border-primary hover:text-primary"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Message actions: Copy, Read Aloud, Ratings */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-on-surface-variant">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        aria-label={t("chat.copy")}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-surface-container-high hover:text-on-surface"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === msg.id ? t("chat.copied") : t("chat.copy")}</span>
                      </button>

                      {isVoiceOutputSupported() && (
                        <button
                          type="button"
                          onClick={() => handleSpeak(msg.id, msg.content, msg.language)}
                          aria-label={
                            speakingId === msg.id ? t("chat.stopReading") : t("chat.readAloud")
                          }
                          className="inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-surface-container-high hover:text-on-surface"
                        >
                          {speakingId === msg.id ? (
                            <VolumeX className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {speakingId === msg.id ? t("chat.stopReading") : t("chat.readAloud")}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => rateMessage(msg.id, "helpful")}
                        aria-label={t("chat.helpful")}
                        className={`rounded p-1 hover:bg-surface-container-high ${
                          msg.rating === "helpful" ? "text-success" : ""
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rateMessage(msg.id, "not_helpful")}
                        aria-label={t("chat.notHelpful")}
                        className={`rounded p-1 hover:bg-surface-container-high ${
                          msg.rating === "not_helpful" ? "text-error" : ""
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {isThinking && (
            <div className="flex items-center gap-2 rounded-md border border-outline-variant bg-surface-container px-4 py-3 text-xs text-on-surface-variant">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              <span>{t("chat.thinking")}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-outline-variant glass-panel-subtle px-4 py-3 space-y-2">
        {/* Uploaded PDF RAG Document Selector Bar */}
        {(uploadedPdfs.length > 0 || pdfBusy || pdfStatus || pdfError) && (
          <div className="mx-auto max-w-3xl space-y-1.5">
            {uploadedPdfs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-on-surface-variant mr-1">
                  PDF RAG:
                </span>
                {selectedPdfIds.length > 0 && (
                  <div className="flex flex-wrap gap-1 mr-1">
                    {["Study Cards", "Mind Map", "Quiz"].map((modeLabel) => (
                      <button
                        key={modeLabel}
                        type="button"
                        onClick={() =>
                          void handleSubmit(
                            undefined,
                            `Generate ${modeLabel} from the uploaded PDF`,
                          )
                        }
                        className="rounded-full border border-tertiary/50 bg-tertiary-container/15 px-2 py-0.5 text-[10px] font-semibold text-tertiary hover:bg-tertiary-container/30"
                      >
                        {modeLabel}
                      </button>
                    ))}
                  </div>
                )}
                {uploadedPdfs.map((doc) => {
                  const selected = selectedPdfIds.includes(doc.id);
                  return (
                    <div
                      key={doc.id}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        doc.needsOcr
                          ? "border-warning bg-warning-container/20 text-warning"
                          : selected
                            ? "border-primary bg-primary-container/20 text-primary font-semibold"
                            : "border-outline-variant bg-surface-container text-on-surface-variant"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={doc.needsOcr}
                        onClick={() => togglePdfSelection(doc.id)}
                        title={
                          doc.needsOcr
                            ? "Scanned PDF — OCR required"
                            : selected
                              ? "Active for PDF Q&A (click to deselect)"
                              : "Click to ask questions about this PDF"
                        }
                        className="inline-flex items-center gap-1 disabled:cursor-not-allowed"
                      >
                        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="max-w-[140px] truncate">{doc.filename}</span>
                        <span className="font-mono text-[10px] opacity-80">
                          {doc.needsOcr ? "OCR req." : `${doc.pageCount}p · ${doc.chunkCount}c`}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${doc.filename}`}
                        onClick={() => void deletePdf(doc.id)}
                        className="ml-0.5 rounded-full p-0.5 hover:bg-error-container hover:text-on-error-container"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {(pdfBusy || pdfStatus || pdfError) && (
              <div className="flex items-center gap-2 text-[11px]">
                {pdfBusy && <Loader2 className="h-3 w-3 animate-spin text-primary shrink-0" />}
                {pdfError ? (
                  <span className="text-error font-medium">{pdfError}</span>
                ) : (
                  <span className="text-success font-medium">{pdfStatus}</span>
                )}
              </div>
            )}
          </div>
        )}

        {(voiceState !== "idle" || voiceError) && (
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 text-[11px]">
            {voiceError ? (
              <span className="text-error font-medium">{voiceError}</span>
            ) : voiceState === "transcribing" ? (
              <span className="text-primary font-medium animate-pulse">
                Converting voice note to text...
              </span>
            ) : (
              <span className="text-primary font-medium animate-pulse">
                {voiceState === "listening"
                  ? language === "ta"
                    ? "கேட்கிறது... பேசுங்கள் (நிறுத்த மைக்கை அழுத்தவும்)"
                    : "Listening... speak now (click mic to stop)"
                  : "Recording voice note... click mic to stop & convert to text"}
              </span>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto flex max-w-3xl items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            aria-label="Upload PDF document"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadPdf(file);
              e.target.value = "";
            }}
          />
          <RichTextEditor
            compact
            value={input}
            onChange={setInput}
            placeholder={
              selectedPdfIds.length > 0
                ? "Ask anything about your selected PDF (or say hi, or ask about college)..."
                : t("chat.placeholder")
            }
            ariaLabel={t("chat.placeholder")}
            onSubmitShortcut={() => void handleSubmit()}
            rightSlot={
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload PDF for RAG Q&A"
                  aria-label="Upload PDF for RAG Q&A"
                  className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-primary disabled:opacity-50"
                >
                  {pdfBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </button>
                {isAnyVoiceInputSupported() && (
                  <button
                    type="button"
                    onClick={() => void toggleDictation()}
                    disabled={voiceState === "transcribing"}
                    aria-pressed={voiceState === "listening" || voiceState === "recording"}
                    aria-label={
                      voiceState === "listening" || voiceState === "recording"
                        ? t("chat.listening")
                        : t("chat.dictate")
                    }
                    title={
                      voiceState === "listening" || voiceState === "recording"
                        ? "Stop recording & keep text"
                        : "Convert voice note to text"
                    }
                    className={`rounded-md p-1.5 transition-colors disabled:opacity-50 ${
                      voiceState === "listening" || voiceState === "recording"
                        ? "bg-error-container text-on-error-container"
                        : "text-on-surface-variant hover:bg-surface-container-high hover:text-primary"
                    }`}
                  >
                    {voiceState === "listening" || voiceState === "recording" ? (
                      <MicOff className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            }
          />
          <button
            type="submit"
            disabled={!input.trim() || isThinking}
            aria-label={t("chat.send")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      <SourceViewerDrawer source={activeSource} onClose={() => setActiveSource(null)} />
    </div>
  );
}
