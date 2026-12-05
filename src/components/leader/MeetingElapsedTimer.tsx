import { useEffect, useState } from "react";
import { Clock } from "@phosphor-icons/react";
import { formatElapsedDuration } from "@/lib/geo";

interface MeetingElapsedTimerProps {
  startedAt?: string | null;
  label?: string;
  className?: string;
}

/**
 * Live ticking HH:MM:SS timer counting continuously from meeting start until report submission.
 */
export function MeetingElapsedTimer({
  startedAt,
  label,
  className = "",
}: MeetingElapsedTimerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (!startedAt) return 0;
    return Math.max(
      0,
      Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000),
    );
  });

  useEffect(() => {
    if (!startedAt) {
      setElapsedSeconds(0);
      return;
    }

    const startMs = new Date(startedAt).getTime();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();

    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  if (!startedAt) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono tabular-nums ${className}`}
    >
      <Clock size={14} weight="bold" className="shrink-0" />
      {label && <span className="font-sans">{label}</span>}
      <span>{formatElapsedDuration(elapsedSeconds)}</span>
    </span>
  );
}
