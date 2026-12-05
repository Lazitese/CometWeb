import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  SealCheck,
  UsersThree,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  detectCrowdInFrame,
  evaluateHeadcountMatch,
  HEADCOUNT_TOLERANCE,
  type CrowdDetectionResult,
  type HeadcountMatchResult,
} from "@/lib/crowdDetector";
import {
  LeaderService,
  type LiveCrowdProofResult,
} from "@/services/leaderService";

interface LiveCrowdCameraModalProps {
  open: boolean;
  meetingId: string;
  groupId: string;
  recordedAttendanceCount: number;
  onClose: () => void;
  onVerified: (proof: LiveCrowdProofResult) => void;
}

/**
 * STRICT LIVE CAMERA CROWD VERIFICATION
 * - No <input type="file"> or image upload exists in this component.
 * - Streams live WebRTC video, runs browser-local MediaPipe Face + Person detection,
 *   captures a frozen live frame, verifies +-2 tolerance against attendance, and uploads.
 */
export function LiveCrowdCameraModal({
  open,
  meetingId,
  groupId,
  recordedAttendanceCount,
  onClose,
  onVerified,
}: LiveCrowdCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment",
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelsReady, setModelsReady] = useState(false);
  const [liveDetection, setLiveDetection] =
    useState<CrowdDetectionResult | null>(null);

  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedMatch, setCapturedMatch] =
    useState<HeadcountMatchResult | null>(null);
  const [capturedDetection, setCapturedDetection] =
    useState<CrowdDetectionResult | null>(null);
  const [uploading, setUploading] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const drawBoxesOnCanvas = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      width: number,
      height: number,
      detection: CrowdDetectionResult,
    ) => {
      if (!canvas || width === 0 || height === 0) return;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      detection.overlays.forEach((item, index) => {
        const color =
          item.source === "BOTH"
            ? "#10B981"
            : item.source === "FACE"
              ? "#0284C7"
              : "#F59E0B";

        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(
          item.box.originX,
          item.box.originY,
          item.box.width,
          item.box.height,
        );

        ctx.fillStyle = color;
        ctx.fillRect(item.box.originX, Math.max(0, item.box.originY - 22), 34, 22);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText(
          `#${index + 1}`,
          item.box.originX + 6,
          Math.max(15, item.box.originY - 6),
        );
      });
    },
    [],
  );

  // Start live WebRTC stream
  useEffect(() => {
    if (!open || capturedDataUrl) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startStream() {
      setCameraError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError(
            "የካሜራ መዳረሻ አልተገኘም። እባክዎ ድረ-ገጹን በHTTPS ላይ ይክፈቱ።",
          );
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (err: unknown) {
        setCameraError(
          err instanceof Error
            ? `ካሜራ መክፈት አልተቻለም: ${err.message}`
            : "የካሜራ ፈቃድ አልተሰጠም (Camera permission required)",
        );
      }
    }

    startStream();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, capturedDataUrl, stopCamera]);

  // Continuous live frame face + body detection preview
  useEffect(() => {
    if (!open || capturedDataUrl || cameraError) return;

    let stopped = false;
    let busy = false;

    const interval = setInterval(async () => {
      if (stopped || busy) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      busy = true;
      try {
        const result = await detectCrowdInFrame(video);
        if (!stopped) {
          setModelsReady(true);
          setLiveDetection(result);
          drawBoxesOnCanvas(
            overlayCanvasRef.current,
            video.videoWidth,
            video.videoHeight,
            result,
          );
        }
      } catch {
        // Ignore transient frame errors while model initializes
      } finally {
        busy = false;
      }
    }, 550);

    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [open, capturedDataUrl, cameraError, drawBoxesOnCanvas]);

  if (!open) return null;

  const handleCaptureLiveFrame = async () => {
    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    if (!video || !canvas || !streamRef.current?.active || video.readyState < 2) {
      toast.error("ቀጥታ ካሜራው ዝግጁ አይደለም።");
      return;
    }

    const width = video.videoWidth;
    const height = video.videoHeight;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    try {
      const detection = await detectCrowdInFrame(canvas);
      const match = evaluateHeadcountMatch(
        detection.combinedCount,
        recordedAttendanceCount,
        HEADCOUNT_TOLERANCE,
      );

      // Export clean live JPEG blob (before drawing overlay boxes onto saved evidence)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (!blob) {
        toast.error("ፎቶውን ማዘጋጀት አልተቻለም።");
        return;
      }

      // Draw boxes on a preview copy for visual inspection
      drawBoxesOnCanvas(canvas, width, height, detection);
      setCapturedDataUrl(canvas.toDataURL("image/jpeg", 0.9));
      setCapturedBlob(blob);
      setCapturedDetection(detection);
      setCapturedMatch(match);
      stopCamera();
    } catch {
      toast.error("በፎቶው ውስጥ ያሉ ሰዎችን መቁጠር አልተቻለም። እባክዎ በድጋሚ ይሞክሩ።");
    }
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
    setCapturedBlob(null);
    setCapturedMatch(null);
    setCapturedDetection(null);
  };

  const handleConfirmAndUpload = async () => {
    if (!capturedBlob || !capturedMatch || !capturedDetection) return;
    setUploading(true);

    const res = await LeaderService.uploadLiveCrowdProof({
      meetingId,
      groupId,
      imageBlob: capturedBlob,
      detectedCount: capturedMatch.detectedCount,
      recordedAttendanceCount: capturedMatch.recordedAttendanceCount,
      difference: capturedMatch.difference,
      matchStatus: capturedMatch.status,
      metadata: {
        faceCount: capturedDetection.faceCount,
        bodyCount: capturedDetection.bodyCount,
        combinedCount: capturedDetection.combinedCount,
        tolerance: HEADCOUNT_TOLERANCE,
        model: "mediapipe-face+person",
        captureSource: "LIVE_CAMERA_ONLY",
      },
    });

    setUploading(false);

    if (res.error || !res.proof) {
      toast.error(res.error || "የማረጋገጫ ፎቶውን መጫን አልተቻለም");
      return;
    }

    toast.success(
      capturedMatch.withinTolerance
        ? "የሰው ብዛት እና መገኘት ተዛምዷል (±2)!"
        : "ፎቶው ተቀምጧል (ልዩነቱ ለአስተዳዳሪ ይላካል)",
    );
    onVerified(res.proof);
  };

  const liveCount = liveDetection?.combinedCount ?? 0;
  const liveMatch = evaluateHeadcountMatch(
    liveCount,
    recordedAttendanceCount,
    HEADCOUNT_TOLERANCE,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#005894]/65 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise">
        {/* Solid Brand Navy Header */}
        <div className="bg-[#005894] text-white px-5 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0077BE] border border-white/15 flex items-center justify-center shrink-0">
              <UsersThree size={18} weight="bold" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-medium font-heading truncate">
                የቀጥታ ካሜራ የተሳታፊዎች ቆጠራ
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                በቀጥታ ካሜራ ብቻ ሰዎችን ይቁጠሩ (±2 ልዩነት ተቀባይነት አለው)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 pb-safe sm:pb-6">
          {/* Counter Comparison Bar */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-[#F5F7FA] border border-slate-900/[0.08] p-3 text-center">
              <div className="text-[11px] text-slate-500">በAI የተቆጠሩ</div>
              <div className="text-2xl font-medium text-[#0077BE] font-heading tabular-nums mt-0.5">
                {capturedMatch ? capturedMatch.detectedCount : liveCount}
              </div>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] border border-slate-900/[0.08] p-3 text-center">
              <div className="text-[11px] text-slate-500">በመገኘት የተመዘገቡ</div>
              <div className="text-2xl font-medium text-slate-900 font-heading tabular-nums mt-0.5">
                {recordedAttendanceCount}
              </div>
            </div>
            <div
              className={`rounded-xl border p-3 text-center ${
                (capturedMatch ? capturedMatch.withinTolerance : liveMatch.withinTolerance)
                  ? "bg-emerald-50/75 border-emerald-200 text-emerald-800"
                  : "bg-[#FEF8EC] border-amber-200 text-[#B87D0B]"
              }`}
            >
              <div className="text-[11px]">ማዛመጃ (±2)</div>
              <div className="text-sm font-medium tabular-nums mt-1">
                {(capturedMatch
                  ? capturedMatch.withinTolerance
                  : liveMatch.withinTolerance)
                  ? `ተዛምዷል (${capturedMatch ? capturedMatch.difference : liveMatch.difference})`
                  : `ልዩነት ${capturedMatch ? capturedMatch.difference : liveMatch.difference}`}
              </div>
            </div>
          </div>

          {/* Camera Viewport or Captured Frozen Frame */}
          <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-900/15">
            {cameraError ? (
              <div className="p-6 text-center text-white space-y-3 max-w-sm">
                <Warning size={36} className="text-[#E5B84B] mx-auto" />
                <p className="text-sm font-medium">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => m)}
                  className="h-9 px-4 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors"
                >
                  እንደገና ሞክር
                </button>
              </div>
            ) : capturedDataUrl ? (
              <img
                src={capturedDataUrl}
                alt="Captured live verification"
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <canvas
                  ref={overlayCanvasRef}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
                <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#005894]/85 text-white text-[11px] font-medium px-3 py-1.5 rounded-lg tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-red-500" />
                  <span>
                    Live ·{" "}
                    {modelsReady
                      ? `AI Face/Body: ${liveCount}`
                      : "AI ሞዴል በመጫን ላይ..."}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) =>
                      m === "environment" ? "user" : "environment",
                    )
                  }
                  className="absolute top-3 right-3 h-8 px-3 rounded-lg bg-[#005894]/85 hover:bg-[#005894] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <ArrowsClockwise size={14} weight="bold" />
                  <span>ካሜራ ቀይር</span>
                </button>
              </>
            )}
            <canvas ref={captureCanvasRef} className="hidden" />
          </div>

          {/* Match Banner & Actions */}
          {capturedMatch ? (
            <div className="space-y-3">
              <div
                className={`rounded-xl p-4 border flex items-start gap-3 ${
                  capturedMatch.withinTolerance
                    ? "bg-emerald-50/75 border-emerald-200 text-emerald-900"
                    : "bg-[#FEF8EC] border-amber-200 text-amber-950"
                }`}
              >
                {capturedMatch.withinTolerance ? (
                  <SealCheck
                    size={22}
                    className="text-emerald-700 shrink-0"
                    weight="fill"
                  />
                ) : (
                  <Warning
                    size={22}
                    className="text-[#B87D0B] shrink-0"
                    weight="fill"
                  />
                )}
                <div className="text-xs leading-relaxed">
                  <div className="font-medium text-sm mb-0.5">
                    {capturedMatch.withinTolerance
                      ? "የተሳታፊዎች ቁጥር በትክክል ተዛምዷል (±2)"
                      : `ማስጠንቀቂያ: የሰው ብዛት ልዩነት (${capturedMatch.difference}) ከ±2 በላይ ነው`}
                  </div>
                  <p className="tabular-nums">
                    በAI ፊት/ሰውነት ቆጠራ <b>{capturedMatch.detectedCount}</b> ሰዎች
                    ታይተዋል (ፊት: {capturedDetection?.faceCount ?? 0}፣ አካል:{" "}
                    {capturedDetection?.bodyCount ?? 0})፤ በመገኘት ደግሞ{" "}
                    <b>{capturedMatch.recordedAttendanceCount}</b> ተመዝግቧል።
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={uploading}
                  className="h-10 px-4 rounded-lg border border-slate-900/12 bg-white hover:bg-[#F5F7FA] text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <ArrowsClockwise size={16} weight="bold" />
                  <span>እንደገና አንሳ</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAndUpload}
                  disabled={uploading}
                  className={`h-10 px-4 rounded-lg font-medium text-sm text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                    capturedMatch.withinTolerance
                      ? "bg-emerald-700 hover:bg-emerald-800"
                      : "bg-[#B87D0B] hover:bg-[#996608]"
                  }`}
                >
                  {uploading ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <CheckCircle size={17} weight="fill" />
                      <span>
                        {capturedMatch.withinTolerance
                          ? "አረጋግጥ እና ወደ ሪፖርት ቀጥል"
                          : "ልዩነቱን በማሳወቅ ቀጥል"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleCaptureLiveFrame}
              disabled={Boolean(cameraError)}
              className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Camera size={18} weight="fill" />
              <span>ቀጥታ ፎቶ አንሳ እና ቁጠር</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
