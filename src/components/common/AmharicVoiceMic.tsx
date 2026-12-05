import { useCallback, useEffect, useRef, useState } from "react";
import { Microphone, Stop } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  extractSpeechResults,
  getSpeechRecognitionConstructor,
  type SpeechRecognitionInstance,
} from "@/lib/speech";

/**
 * Single active microphone controller using browser Web Speech API (`am-ET`)
 * powered free by Chrome/Android Google Speech or Microsoft Edge Speech.
 */
export function useAmharicDictation() {
  const [activeField, setActiveField] = useState<string | null>(null);
  const [interimText, setInterimText] = useState("");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeFieldRef = useRef<string | null>(null);
  const appendCallbackRef = useRef<((chunk: string) => void) | null>(null);
  const lastFinalRef = useRef("");
  const interimRef = useRef("");
  const nextResultIndexRef = useRef(0);
  const isSupported = Boolean(getSpeechRecognitionConstructor());

  const flushInterim = useCallback(() => {
    const pending = interimRef.current.trim();
    interimRef.current = "";
    setInterimText("");
    if (pending && pending !== lastFinalRef.current) {
      lastFinalRef.current = pending;
      appendCallbackRef.current?.(pending);
    }
  }, []);

  const stopRecognitionInstance = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore cleanup errors when recognition already ended.
        }
      }
    }
  }, []);

  const stopDictation = useCallback(() => {
    flushInterim();
    activeFieldRef.current = null;
    appendCallbackRef.current = null;
    lastFinalRef.current = "";
    nextResultIndexRef.current = 0;
    setActiveField(null);
    stopRecognitionInstance();
  }, [flushInterim, stopRecognitionInstance]);

  /**
   * Used when the user manually types into a field while its live preview is visible:
   * drops unfinalized interim buffer without re-appending since the DOM value already has it.
   */
  const cancelInterimAndStop = useCallback(() => {
    interimRef.current = "";
    setInterimText("");
    activeFieldRef.current = null;
    appendCallbackRef.current = null;
    lastFinalRef.current = "";
    nextResultIndexRef.current = 0;
    setActiveField(null);
    stopRecognitionInstance();
  }, [stopRecognitionInstance]);

  useEffect(() => {
    return () => {
      stopDictation();
    };
  }, [stopDictation]);

  const startSessionForField = useCallback(
    (fieldId: string) => {
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) {
        toast.error(
          "ይህ ብራውዘር በአማርኛ ድምፅ ወደ ጽሑፍ መቀየሪያን አይደግፍም። እባክዎ Chrome ወይም Edge ይጠቀሙ።",
        );
        stopDictation();
        return;
      }

      const rec = new Ctor();
      rec.lang = "am-ET";
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        if (activeFieldRef.current !== fieldId) return;
        const startIdx = Math.max(
          event.resultIndex ?? 0,
          nextResultIndexRef.current,
        );
        const extracted = extractSpeechResults(
          event.results,
          startIdx,
          lastFinalRef.current,
        );
        nextResultIndexRef.current = extracted.nextResultIndex;
        lastFinalRef.current = extracted.lastFinal;
        interimRef.current = extracted.interimText;
        setInterimText(extracted.interimText);
        if (extracted.finalText) {
          appendCallbackRef.current?.(extracted.finalText);
        }
      };

      rec.onerror = (event) => {
        const err = event?.error || "";
        if (err === "aborted" || err === "no-speech") {
          return;
        }
        if (err === "not-allowed" || err === "service-not-allowed") {
          toast.error("እባክዎ የማይክሮፎን ፈቃድ (Microphone permission) ይፍቀዱ።");
        } else if (err === "language-not-supported") {
          toast.error(
            "በዚህ መሳሪያ ላይ የአማርኛ ድምፅ መለያ (am-ET) አልተገኘም። እባክዎ Chrome ይጠቀሙ።",
          );
        } else if (err === "network") {
          toast.error("የአማርኛ ድምፅ መለያ ኢንተርኔት ይፈልጋል።");
        } else {
          toast.error("በድምፅ መጻፍ አልተቻለም — እባክዎ እንደገና ይሞክሩ።");
        }
        stopDictation();
      };

      rec.onend = () => {
        if (activeFieldRef.current !== fieldId) return;
        flushInterim();
        lastFinalRef.current = "";
        nextResultIndexRef.current = 0;
        try {
          rec.start();
        } catch {
          // Stop cleanly if browser disallows immediate auto-restart.
          stopDictation();
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        toast.error("ማይክሮፎኑን ማስጀመር አልተቻለም።");
        stopDictation();
      }
    },
    [flushInterim, stopDictation],
  );

  const toggleField = useCallback(
    (fieldId: string, onAppend: (chunk: string) => void) => {
      if (activeFieldRef.current === fieldId) {
        stopDictation();
        return;
      }

      stopDictation();
      activeFieldRef.current = fieldId;
      appendCallbackRef.current = onAppend;
      lastFinalRef.current = "";
      interimRef.current = "";
      nextResultIndexRef.current = 0;
      setActiveField(fieldId);
      setInterimText("");
      startSessionForField(fieldId);
    },
    [startSessionForField, stopDictation],
  );

  return {
    activeField,
    interimText,
    isSupported,
    toggleField,
    stopDictation,
    cancelInterimAndStop,
  };
}

interface VoiceFieldLabelProps {
  label: string;
  isListening: boolean;
  onToggle: () => void;
  disabled?: boolean;
  interimText?: string;
}

export function VoiceFieldLabel({
  label,
  isListening,
  onToggle,
  disabled = false,
  interimText,
}: VoiceFieldLabelProps) {
  return (
    <div className="mb-1.5 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-600">{label}</label>
        <button
          type="button"
          onClick={onToggle}
          disabled={disabled}
          aria-pressed={isListening}
          aria-label={
            isListening
              ? `${label} የድምፅ መቅጃ አቁም`
              : `${label} በአማርኛ በድምፅ ጻፍ`
          }
          title="በአማርኛ ድምፅ ወደ ጽሑፍ (am-ET)"
          className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
            isListening
              ? "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
              : "bg-slate-100 hover:bg-[#E8F4FC] text-[#005894] border-slate-200/90"
          }`}
        >
          {isListening ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />
              <Stop size={12} weight="fill" />
              <span>ያቁሙ</span>
            </>
          ) : (
            <>
              <Microphone size={13} weight="fill" />
              <span>በድምፅ (አማ)</span>
            </>
          )}
        </button>
      </div>

      {isListening && (
        <div className="text-[11px] text-[#005894] bg-[#E8F4FC]/70 border border-[#0077BE]/20 rounded-md px-2.5 py-1 flex items-center gap-1.5">
          <Microphone size={12} weight="fill" className="shrink-0 text-red-600" />
          <span className="truncate">
            {interimText
              ? `በመጻፍ ላይ: ${interimText}`
              : "በአማርኛ ይናገሩ... (Chrome / Edge ድምፅ መለያ)"}
          </span>
        </div>
      )}
    </div>
  );
}
