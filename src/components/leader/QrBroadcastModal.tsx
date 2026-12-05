import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ShieldCheck, Stop, X } from "@phosphor-icons/react";
import {
  LeaderService,
  type DynamicTokenResponse,
  type LeaderMeeting,
} from "@/services/leaderService";

interface QrBroadcastModalProps {
  open: boolean;
  meeting: LeaderMeeting | null;
  verifiedCount: number;
  totalCount: number;
  onClose: () => void;
  onRequestEndMeeting: () => void;
}

export function QrBroadcastModal({
  open,
  meeting,
  verifiedCount,
  totalCount,
  onClose,
  onRequestEndMeeting,
}: QrBroadcastModalProps) {
  const [phase, setPhase] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [tokenData, setTokenData] = useState<DynamicTokenResponse | null>(null);
  const [countdown, setCountdown] = useState(25);
  const [generating, setGenerating] = useState(false);

  const fetchToken = useCallback(async () => {
    if (!meeting) return;
    setGenerating(true);
    const res = await LeaderService.generateDynamicToken(meeting.id, phase);
    setGenerating(false);
    if (res.tokenData) {
      setTokenData(res.tokenData);
      setCountdown(25);
    }
  }, [meeting, phase]);

  useEffect(() => {
    if (!open || !meeting) return;
    fetchToken();
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchToken();
          return 25;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [open, meeting, fetchToken]);

  if (!open || !meeting) return null;

  const qrPayload = tokenData
    ? JSON.stringify({
        type: "attendance",
        meetingId: meeting.id,
        token: tokenData.token,
        phase,
        exp: tokenData.expires_at,
      })
    : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1D33]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Solid Navy Header */}
        <div className="bg-[#0B1D33] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <h3 className="text-base font-medium font-heading">
              የስብሰባ መገኘት QR ኮድ
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 pb-safe sm:pb-6">
          {/* Phase Toggle */}
          <div className="grid grid-cols-2 gap-1 bg-[#F5F7FA] p-1 rounded-lg border border-slate-900/[0.08]">
            <button
              type="button"
              onClick={() => setPhase("CHECK_IN")}
              className={`h-9 rounded-md text-xs font-medium transition-colors ${
                phase === "CHECK_IN"
                  ? "bg-[#113B7B] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              የመግቢያ (Check-in)
            </button>
            <button
              type="button"
              onClick={() => setPhase("CHECK_OUT")}
              className={`h-9 rounded-md text-xs font-medium transition-colors ${
                phase === "CHECK_OUT"
                  ? "bg-[#113B7B] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              የመውጫ (Check-out)
            </button>
          </div>

          {/* QR Code Frame */}
          <div className="flex flex-col items-center justify-center bg-[#F5F7FA] border border-slate-900/[0.08] rounded-xl p-5">
            {generating && !tokenData ? (
              <div className="w-[210px] h-[210px] flex flex-col items-center justify-center gap-3">
                <span className="w-7 h-7 border-2 border-slate-300 border-t-[#113B7B] rounded-full animate-spin" />
                <span className="text-xs text-slate-500">ኮድ በማመንጨት ላይ</span>
              </div>
            ) : qrPayload ? (
              <div className="p-3 bg-white rounded-xl border border-slate-900/[0.08]">
                <QRCodeSVG
                  value={qrPayload}
                  size={210}
                  fgColor="#0B1D33"
                  bgColor="#FFFFFF"
                  level="M"
                />
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2 bg-emerald-50/75 border border-emerald-200 rounded-xl py-2.5 px-3.5 text-xs font-medium text-emerald-800 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={15} weight="fill" className="text-emerald-700" />
              <span>ተለዋዋጭ ኮድ ({countdown}s)</span>
            </span>
            <span className="font-medium text-slate-900">
              {verifiedCount} / {totalCount}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onRequestEndMeeting}
              className="h-10 px-4 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-600 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Stop size={15} weight="bold" />
              <span>ስብሰባ አጠናቅ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white font-medium text-xs transition-colors"
            >
              ዝጋ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
