import { useRef, useState } from "react";
import { Eye, EyeSlash, Backspace } from "@phosphor-icons/react";
import { sanitizePinInput } from "@/lib/pin";

interface PinPadInputProps {
  value: string;
  onChange: (pin: string) => void;
  label?: string;
  showKeypad?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function PinPadInput({
  value,
  onChange,
  label,
  showKeypad = false,
  disabled = false,
  autoFocus = false,
}: PinPadInputProps) {
  const [visible, setVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDigitClick = (digit: string) => {
    if (disabled || value.length >= 4) return;
    onChange(sanitizePinInput(value + digit));
  };

  const handleBackspace = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  const digits = [value[0] || "", value[1] || "", value[2] || "", value[3] || ""];

  return (
    <div className="space-y-2.5">
      {label && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-700">{label}</span>
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="text-xs font-medium text-slate-500 hover:text-[#0077BE] inline-flex items-center gap-1 transition-colors"
          >
            {visible ? <EyeSlash size={15} /> : <Eye size={15} />}
            <span>{visible ? "ደብቅ" : "አሳይ"}</span>
          </button>
        </div>
      )}

      {/* Hidden real numeric input for desktop keyboard & mobile OS numeric keyboard */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="relative cursor-text"
      >
        <input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoFocus={autoFocus}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(sanitizePinInput(e.target.value))}
          onKeyDown={(e) => {
            if (
              e.key.length === 1 &&
              !/\d/.test(e.key) &&
              !e.ctrlKey &&
              !e.metaKey
            ) {
              e.preventDefault();
            }
          }}
          aria-label={label || "4-digit PIN"}
          className="absolute inset-0 opacity-0 w-full h-full cursor-text z-10"
        />

        <div className="grid grid-cols-4 gap-2.5">
          {digits.map((d, idx) => {
            const isActive = value.length === idx;
            const isFilled = d !== "";
            return (
              <div
                key={idx}
                className={`h-12 sm:h-14 rounded-xl border flex items-center justify-center text-lg font-medium tabular-nums transition-colors select-none ${
                  isFilled
                    ? "border-[#0077BE] bg-[#E8F4FC] text-[#0077BE]"
                    : isActive
                      ? "border-[#0077BE] bg-white ring-2 ring-[#0077BE]/15 text-slate-900"
                      : "border-slate-900/12 bg-[#F5F8FC] text-slate-400"
                }`}
              >
                {isFilled ? (visible ? d : "●") : ""}
              </div>
            );
          })}
        </div>
      </div>

      {showKeypad && (
        <div className="grid grid-cols-3 gap-2 pt-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
            <button
              key={num}
              type="button"
              disabled={disabled}
              onClick={() => handleDigitClick(num)}
              className="h-11 rounded-lg bg-[#F5F7FA] hover:bg-[#ECEFF4] border border-slate-900/[0.08] text-base font-medium tabular-nums text-slate-900 transition-colors disabled:opacity-50"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={() => onChange("")}
            className="h-11 rounded-lg bg-white hover:bg-[#F5F7FA] border border-slate-900/10 text-xs font-medium text-slate-600 transition-colors disabled:opacity-40"
          >
            አጽዳ
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleDigitClick("0")}
            className="h-11 rounded-lg bg-[#F5F7FA] hover:bg-[#ECEFF4] border border-slate-900/[0.08] text-base font-medium tabular-nums text-slate-900 transition-colors disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={handleBackspace}
            className="h-11 rounded-lg bg-white hover:bg-[#F5F7FA] border border-slate-900/10 flex items-center justify-center text-slate-700 transition-colors disabled:opacity-40"
            aria-label="Backspace"
          >
            <Backspace size={18} weight="bold" />
          </button>
        </div>
      )}
    </div>
  );
}
