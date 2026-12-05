export interface SpeechRecognitionAlternativeLike {
  transcript?: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike | undefined;
}

export interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function appendVoiceTranscript(
  currentValue: string,
  spokenChunk: string,
): string {
  const cleanChunk = spokenChunk.trim().replace(/\s+/g, " ");
  if (!cleanChunk) return currentValue;
  const existing = currentValue.trimEnd();
  if (!existing) return cleanChunk;
  return `${existing} ${cleanChunk}`;
}

/**
 * Extracts final and interim speech segments starting from `resultIndex`,
 * accepting zero-confidence finals (common in Chrome/Edge `am-ET`) while
 * advancing `nextResultIndex` and skipping consecutive duplicate finals.
 */
export function extractSpeechResults(
  results: SpeechRecognitionResultListLike,
  resultIndex = 0,
  previousFinal = "",
): {
  finalText: string;
  interimText: string;
  lastFinal: string;
  nextResultIndex: number;
} {
  const start = Math.max(0, resultIndex);
  const finalParts: string[] = [];
  const interimParts: string[] = [];
  let lastFinal = previousFinal;
  let nextResultIndex = start;
  let sawInterim = false;

  for (let i = start; i < results.length; i++) {
    const result = results[i];
    const alt = result?.[0];
    const transcript = (alt?.transcript || "").trim().replace(/\s+/g, " ");

    if (result?.isFinal) {
      if (!sawInterim) {
        nextResultIndex = i + 1;
      }
      if (!transcript || transcript === lastFinal) {
        continue;
      }
      lastFinal = transcript;
      finalParts.push(transcript);
    } else {
      sawInterim = true;
      if (transcript) {
        interimParts.push(transcript);
      }
    }
  }

  return {
    finalText: finalParts.join(" ").trim(),
    interimText: interimParts.join(" ").trim(),
    lastFinal,
    nextResultIndex,
  };
}
