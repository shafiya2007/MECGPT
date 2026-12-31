import { afterEach, describe, expect, it, vi } from "vitest";
import { isVoiceInputSupported, startVoiceDictation } from "./voiceAdapter";

class MockSpeechRecognition {
  lang = "";
  interimResults = false;
  continuous = false;
  maxAlternatives = 1;
  onresult: ((e: { resultIndex?: number; results: Array<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  static lastInstance: MockSpeechRecognition | null = null;
  static throwOnStart = false;

  constructor() {
    MockSpeechRecognition.lastInstance = this;
  }

  start() {
    if (MockSpeechRecognition.throwOnStart) {
      throw new Error("InvalidStateError");
    }
  }

  stop() {
    this.onend?.();
  }

  abort() {
    this.onerror?.({ error: "aborted" });
    this.onend?.();
  }
}

afterEach(() => {
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  MockSpeechRecognition.lastInstance = null;
  MockSpeechRecognition.throwOnStart = false;
});

describe("voiceAdapter live dictation", () => {
  it("reports unsupported browser gracefully", () => {
    expect(isVoiceInputSupported()).toBe(false);
    const onErr = vi.fn();
    const stop = startVoiceDictation("en", vi.fn(), onErr, vi.fn());
    expect(stop).toBeNull();
    expect(onErr).toHaveBeenCalledWith(expect.stringMatching(/not supported/i));
  });

  it("handles interim + final results and multiple sentences without duplicates", () => {
    (window as unknown as { SpeechRecognition: typeof MockSpeechRecognition }).SpeechRecognition =
      MockSpeechRecognition;

    const results: Array<{ text: string; isFinal: boolean }> = [];
    const onEnd = vi.fn();
    const stop = startVoiceDictation(
      "en",
      (text, isFinal) => results.push({ text, isFinal }),
      vi.fn(),
      onEnd,
    );

    const rec = MockSpeechRecognition.lastInstance!;
    expect(rec.lang).toBe("en-IN");
    expect(rec.continuous).toBe(true);
    expect(rec.interimResults).toBe(true);

    // Interim word
    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "What is my" } }],
    });
    // Finalized sentence 1
    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "What is my attendance" } }],
    });
    // Duplicate replay event (same final text) — must not re-emit duplicate
    rec.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "What is my attendance" } }],
    });
    // Consecutive sentence 2 interim
    rec.onresult?.({
      resultIndex: 1,
      results: [
        { isFinal: true, 0: { transcript: "What is my attendance" } },
        { isFinal: false, 0: { transcript: "in operating systems" } },
      ],
    });
    // Consecutive sentence 2 final
    rec.onresult?.({
      resultIndex: 1,
      results: [
        { isFinal: true, 0: { transcript: "What is my attendance" } },
        { isFinal: true, 0: { transcript: "in operating systems" } },
      ],
    });

    expect(results).toEqual([
      { text: "What is my", isFinal: false },
      { text: "What is my attendance", isFinal: true },
      { text: "What is my attendance in operating systems", isFinal: false },
      { text: "What is my attendance in operating systems", isFinal: true },
    ]);

    stop?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("handles permission denial and synchronous start() errors cleanly", () => {
    (window as unknown as { SpeechRecognition: typeof MockSpeechRecognition }).SpeechRecognition =
      MockSpeechRecognition;

    const onErr = vi.fn();
    startVoiceDictation("ta", vi.fn(), onErr, vi.fn());
    const rec = MockSpeechRecognition.lastInstance!;
    expect(rec.lang).toBe("ta-IN");

    rec.onerror?.({ error: "not-allowed" });
    expect(onErr).toHaveBeenCalledWith(expect.stringMatching(/permission denied/i));

    const onEnd2 = vi.fn();
    const onErr2 = vi.fn();
    MockSpeechRecognition.throwOnStart = true;
    const stop2 = startVoiceDictation("en", vi.fn(), onErr2, onEnd2);
    expect(stop2).toBeNull();
    expect(onErr2).toHaveBeenCalledWith(expect.stringMatching(/Unable to start/i));
    expect(onEnd2).toHaveBeenCalledTimes(1);
  });
});
