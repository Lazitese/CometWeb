import { describe, expect, it } from "vitest";
import {
  appendVoiceTranscript,
  extractSpeechResults,
  type SpeechRecognitionResultListLike,
} from "../speech";

describe("appendVoiceTranscript", () => {
  it("inserts clean spoken Amharic text into empty field", () => {
    expect(appendVoiceTranscript("", "  ዛሬ   ስብሰባ  ተካሂዷል  ")).toBe(
      "ዛሬ ስብሰባ ተካሂዷል",
    );
  });

  it("appends with a single separating space after existing content", () => {
    expect(
      appendVoiceTranscript("የአባላት ተሳትፎ ጥሩ ነበር", "ሁሉም ተወያይተዋል"),
    ).toBe("የአባላት ተሳትፎ ጥሩ ነበር ሁሉም ተወያይተዋል");
  });

  it("ignores blank voice chunks", () => {
    expect(appendVoiceTranscript("ነባር ጽሑፍ", "   ")).toBe("ነባር ጽሑፍ");
  });
});

describe("extractSpeechResults", () => {
  it("reads from resultIndex and suppresses Android duplicate final utterances", () => {
    const mockResults: SpeechRecognitionResultListLike = {
      length: 4,
      0: { isFinal: true, length: 1, 0: { transcript: "የድሮ ቃል", confidence: 0.9 } },
      1: { isFinal: true, length: 1, 0: { transcript: "ሰላም", confidence: 0.92 } },
      2: { isFinal: true, length: 1, 0: { transcript: "ሰላም", confidence: 0.92 } },
      3: { isFinal: false, length: 1, 0: { transcript: "እንዴት", confidence: 0.7 } },
    };

    const extracted = extractSpeechResults(mockResults, 1, "");
    expect(extracted.finalText).toBe("ሰላም");
    expect(extracted.interimText).toBe("እንዴት");
    expect(extracted.lastFinal).toBe("ሰላም");
  });

  it("ignores zero-confidence ghost final results", () => {
    const mockResults: SpeechRecognitionResultListLike = {
      length: 1,
      0: { isFinal: true, length: 1, 0: { transcript: "ghost", confidence: 0 } },
    };

    const extracted = extractSpeechResults(mockResults, 0, "");
    expect(extracted.finalText).toBe("");
    expect(extracted.lastFinal).toBe("");
  });
});
