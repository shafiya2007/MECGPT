import type { Language } from "@/types/domain";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort?(): void;
  onstart?: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isAudioRecordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

export function isAnyVoiceInputSupported(): boolean {
  return isVoiceInputSupported() || isAudioRecordingSupported();
}

export function isVoiceOutputSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/**
 * Live browser dictation via Web Speech API (en-IN / ta-IN).
 * Emits both interim and final transcripts so the user sees text as they speak.
 */
export function startVoiceDictation(
  language: Language,
  onResult: (transcript: string, isFinal: boolean) => void,
  onError: (msg: string) => void,
  onEnd: () => void,
): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    onError("Speech recognition is not supported in this browser. Try Chrome or Edge.");
    return null;
  }

  const rec = new Ctor();
  rec.lang = language === "ta" ? "ta-IN" : "en-IN";
  rec.interimResults = true;
  rec.continuous = true;
  rec.maxAlternatives = 1;

  let stoppedByUser = false;
  let receivedAnyResult = false;
  let lastEmitted = "";

  // Rebuild transcript deterministically from event.results[0..length-1] so
  // interim and final chunks never duplicate or drop words across sentences.
  rec.onresult = (event) => {
    receivedAnyResult = true;
    const finalParts: string[] = [];
    const interimParts: string[] = [];

    for (let i = 0; i < event.results.length; i++) {
      const res = event.results[i];
      const chunk = (res?.[0]?.transcript ?? "").trim();
      if (!chunk) continue;
      if (res?.isFinal) {
        finalParts.push(chunk);
      } else {
        interimParts.push(chunk);
      }
    }

    const isFinal = interimParts.length === 0;
    const combined = [...finalParts, ...interimParts].join(" ").replace(/\s+/g, " ").trim();
    const emitKey = `${isFinal}:${combined}`;
    if (combined && emitKey !== lastEmitted) {
      lastEmitted = emitKey;
      onResult(combined, isFinal);
    }
  };

  rec.onerror = (event) => {
    const code = event.error || "unknown";
    // Ignore expected abort when the user manually clicks stop
    if (code === "aborted" && stoppedByUser) return;
    if (code === "not-allowed" || code === "service-not-allowed") {
      onError("Microphone permission denied. Please allow microphone access in your browser.");
    } else if (code === "audio-capture") {
      onError("No microphone detected. Check your audio input device.");
    } else if (code === "no-speech") {
      onError("No speech detected. Speak clearly and try again.");
    } else if (code === "network") {
      onError("Speech recognition network error. Chrome/Edge requires internet access for live dictation.");
    } else {
      onError(`Voice input error: ${code}`);
    }
  };

  rec.onend = () => {
    if (!stoppedByUser && !receivedAnyResult) {
      // Do not auto-send or loop; cleanly release mic UI
    }
    onEnd();
  };

  try {
    rec.start();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not start microphone.";
    onError(`Unable to start voice recognition: ${msg}`);
    onEnd();
    return null;
  }

  return () => {
    stoppedByUser = true;
    try {
      rec.stop();
    } catch {
      try {
        rec.abort?.();
      } catch {
        // ignore if already stopped
      }
    }
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Fallback voice-note recorder using MediaRecorder + backend Groq Whisper (/api/ai/transcribe).
 * Returns a stop() function that resolves once transcription finishes.
 */
export async function startVoiceNoteRecording(
  language: Language,
  onTranscribed: (text: string) => void,
  onStatus: (status: "recording" | "transcribing") => void,
  onError: (msg: string) => void,
): Promise<(() => void) | null> {
  if (!isAudioRecordingSupported()) {
    onError("Audio recording is not supported in this browser.");
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    onError("Microphone permission denied. Please allow microphone access in your browser.");
    return null;
  }

  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";

  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    if (chunks.length === 0) {
      onError("No audio captured. Please try again.");
      return;
    }
    onStatus("transcribing");
    try {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64,
          mimeType: blob.type || "audio/webm",
          language,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        onError(data.error ?? "Voice transcription failed.");
        return;
      }
      if (!data.text?.trim()) {
        onError("Could not detect clear speech in the voice note.");
        return;
      }
      onTranscribed(data.text.trim());
    } catch {
      onError("Failed to transcribe voice note via backend.");
    }
  };

  onStatus("recording");
  recorder.start();

  return () => {
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
  };
}

export function speakText(text: string, language: Language, onEnd?: () => void): void {
  if (!isVoiceOutputSupported()) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = language === "ta" ? "ta-IN" : "en-IN";
  utter.rate = 0.98;
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking(): void {
  if (isVoiceOutputSupported()) {
    window.speechSynthesis.cancel();
  }
}
