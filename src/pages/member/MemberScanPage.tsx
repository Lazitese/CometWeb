import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import {
  ArrowLeft,
  Camera,
  ClockCountdown,
  Compass,
  SealCheck,
  SignOut,
  Warning,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { getBrowserCoordinates } from "@/lib/geo";
import { MemberService } from "@/services/memberService";

const QR_CONTAINER_ID = "comet-member-qr-reader";

export function MemberScanPage() {
  const navigate = useNavigate();
  const { member, currentGroup } = useAuth();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);

  const [phase, setPhase] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [scanState, setScanState] = useState<
    "idle" | "verifying" | "active_session"
  >("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [locationStatus, setLocationStatus] = useState(
    "አካባቢ በመፈለግ ላይ (Finding GPS)...",
  );
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
    source: string;
  } | null>(null);

  const [joinedAt, setJoinedAt] = useState<Date | null>(null);
  const [elapsed, setElapsed] = useState("00:00:00");

  // Acquire browser GPS
  const refreshLocation = useCallback(async () => {
    setLocationStatus("የ GPS አካባቢ በመፈለግ ላይ...");
    const pos = await getBrowserCoordinates({ allowLowAccuracyFallback: true });
    setCoords(pos);
    if (pos.source === "gps") {
      setLocationStatus(`የ GPS አካባቢ ተረጋግጧል (±${pos.accuracy}m)`);
    } else if (pos.source === "wifi") {
      setLocationStatus(`አካባቢ ተገኝቷል (±${pos.accuracy}m)`);
    } else {
      setLocationStatus("GPS አልተገኘም (እባክዎ በስልክ GPS ያብሩ)");
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

  // Active session timer
  useEffect(() => {
    if (scanState !== "active_session" || !joinedAt) return;
    const timer = setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - joinedAt.getTime()) / 1000),
      );
      const h = Math.floor(diff / 3600)
        .toString()
        .padStart(2, "0");
      const m = Math.floor((diff % 3600) / 60)
        .toString()
        .padStart(2, "0");
      const s = (diff % 60).toString().padStart(2, "0");
      setElapsed(`${h}:${m}:${s}`);
    }, 1000);
    return () => clearInterval(timer);
  }, [scanState, joinedAt]);

  const handleDecodedQr = useCallback(
    async (rawText: string) => {
      if (processingRef.current || !member || !currentGroup) return;
      processingRef.current = true;
      setScanState("verifying");

      try {
        let payload: { token?: string; meetingId?: string; phase?: string };
        try {
          payload = JSON.parse(rawText);
        } catch {
          toast.error("የተሳሳተ የQR ኮድ ነው። (Invalid QR code)");
          setScanState("idle");
          processingRef.current = false;
          return;
        }

        const meetingInfo = await MemberService.getActiveOrUpcomingMeeting(
          currentGroup.id,
          member.id,
        );
        if (
          !meetingInfo?.meetingId ||
          (meetingInfo.status !== "ACTIVE" &&
            meetingInfo.status !== "CHECKOUT_PENDING")
        ) {
          toast.error(
            meetingInfo?.status === "UPCOMING"
              ? "ስብሰባው ተመድቧል ነገር ግን ገና በሰብሳቢው አልተጀመረም። (Scheduled — waiting for leader to start)"
              : "በአሁኑ ሰዓት የሚካሄድ ንቁ ስብሰባ የለም። (No active meeting)",
          );
          setScanState("idle");
          processingRef.current = false;
          return;
        }

        const loc =
          coords ||
          (await getBrowserCoordinates({ allowLowAccuracyFallback: true }));

        if (phase === "CHECK_IN") {
          const res = await MemberService.checkIn({
            meetingId: meetingInfo.meetingId,
            memberId: member.id,
            token: payload.token || rawText,
            latitude: loc.latitude,
            longitude: loc.longitude,
            accuracy: loc.accuracy,
            timestamp: loc.timestamp,
          });
          if (res.success) {
            toast.success("መግቢያዎ በተሳካ ሁኔታ ተረጋግጧል!");
            setJoinedAt(new Date());
            setScanState("active_session");
          } else {
            toast.error(res.error || "የመግቢያ ምዝገባ አልተሳካም (Check-in failed)");
            setScanState("idle");
          }
        } else {
          const res = await MemberService.checkOut({
            meetingId: meetingInfo.meetingId,
            memberId: member.id,
            token: payload.token || rawText,
            latitude: loc.latitude,
            longitude: loc.longitude,
            accuracy: loc.accuracy,
            timestamp: loc.timestamp,
          });
          if (res.success) {
            toast.success("የስብሰባ መውጫዎ በስኬት ተረጋግጧል!");
            navigate("/member/dashboard", { replace: true });
          } else {
            toast.error(res.error || "የመውጫ ምዝገባ አልተሳካም (Check-out failed)");
            setScanState("idle");
          }
        }
      } finally {
        processingRef.current = false;
      }
    },
    [member, currentGroup, coords, phase, navigate],
  );

  // Start / stop real browser QR camera
  useEffect(() => {
    if (scanState !== "idle") return;

    let cancelled = false;
    const scanner = new Html5Qrcode(QR_CONTAINER_ID);
    scannerRef.current = scanner;

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          if (!cancelled) {
            handleDecodedQr(decodedText);
          }
        },
        () => {
          // ignore per-frame miss
        },
      )
      .then(() => {
        if (!cancelled) setCameraError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "ካሜራ ለመጠቀም ፈቃድ ያስፈልጋል (HTTPS & Camera permission required)",
          );
        }
      });

    return () => {
      cancelled = true;
      if (scanner.isScanning) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => undefined);
      }
    };
  }, [scanState, handleDecodedQr]);

  if (scanState === "active_session") {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
        <div className="h-[3px] bg-emerald-600" />
        <div className="p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-700">
            <SealCheck size={36} weight="fill" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900 font-heading">
              ስብሰባውን ተቀላቅለዋል
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              ተሳትፎዎ በመመዝገብ ላይ ይገኛል። እባክዎ ስብሰባው እስኪያልቅ ይቆዩ።
            </p>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-5 flex flex-col items-center gap-1">
            <ClockCountdown size={22} className="text-[#0077BE]" weight="bold" />
            <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {elapsed}
            </div>
            <div className="text-xs text-slate-500">ያለፈው ጊዜ</div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPhase("CHECK_OUT");
              setScanState("idle");
            }}
            className="w-full h-12 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <SignOut size={18} weight="bold" />
            <span>የመውጫ QR ለመቃኘት</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="h-9 px-3 rounded-lg bg-white border border-slate-200/90 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft size={16} weight="bold" />
          <span>ተመለስ</span>
        </button>
        <h1 className="text-base sm:text-lg font-semibold text-slate-900 font-heading">
          {phase === "CHECK_IN" ? "መግቢያ QR ቅኝት" : "መውጫ QR ቅኝት"}
        </h1>
        <div className="w-16" />
      </div>

      {/* Camera Scanner Card */}
      <div className="bg-[#005894] rounded-2xl overflow-hidden shadow-xs border border-[#004878] p-4 sm:p-5 space-y-4 text-white">
        <div className="text-center text-xs font-medium text-sky-100">
          የሰብሳቢውን QR ኮድ በካሜራው ማዕቀፍ ውስጥ ያስተካክሉ
        </div>

        <div className="relative rounded-xl overflow-hidden bg-black min-h-[280px] sm:min-h-[320px] flex items-center justify-center border border-white/10">
          <div id={QR_CONTAINER_ID} className="w-full" />

          {scanState === "verifying" && (
            <div className="absolute inset-0 bg-[#005894]/90 flex flex-col items-center justify-center gap-3 z-10">
              <span className="w-7 h-7 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="text-sm font-medium">ማረጋገጫ በሂደት ላይ</span>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center gap-3 z-10">
              <Camera size={36} className="text-[#E5B84B]" />
              <p className="text-sm font-semibold">ካሜራ ለመጠቀም ፈቃድ ያስፈልጋል</p>
              <p className="text-xs text-slate-300 max-w-xs">{cameraError}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 bg-white/[0.06] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {coords?.source === "fallback" ? (
              <Warning size={15} className="text-[#E5B84B] shrink-0" />
            ) : (
              <Compass
                size={15}
                className="text-emerald-400 shrink-0"
                weight="regular"
              />
            )}
            <span className="truncate tabular-nums">{locationStatus}</span>
          </div>
          <button
            type="button"
            onClick={refreshLocation}
            className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold shrink-0 transition-colors"
          >
            አድስ
          </button>
        </div>
      </div>
    </div>
  );
}
