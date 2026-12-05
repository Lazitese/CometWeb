import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  SealCheck,
  Sun,
  UsersThree,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  buildFaceDetectionResult,
  detectCrowdInFrame,
  detectCrowdInVideoFrame,
  detectTiledRegions,
  evaluateHeadcountMatch,
  HEADCOUNT_TOLERANCE,
  mergeFaceDetectionsNms,
  warmupFaceDetector,
  type CrowdDetectionResult,
  type FaceDetectionBox,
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
 * Full-screen live camera face verification modal.
 * - Live WebRTC video only (no file upload), using MediaPipe face-only detection.
 * - Displays lighting recommendation ("recommended in light area") before & during capture.
 * - Verifies +-2 headcount tolerance against recorded attendance and uploads evidence.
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
  const [retryTick, setRetryTick] = useState(0);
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

  const drawFaceBoxesOnCanvas = useCallback(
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
        const color = "#00A3FF";

        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(
          item.box.originX,
          item.box.originY,
          item.box.width,
          item.box.height,
        );

        ctx.fillStyle = "#005894";
        ctx.fillRect(
          item.box.originX,
          Math.max(0, item.box.originY - 22),
          36,
          22,
        );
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

  // Lock background scroll and allow Escape to dismiss cleanly
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !uploading) {
        stopCamera();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, uploading, stopCamera, onClose]);

  // Reset stale capture state each time modal opens
  useEffect(() => {
    if (!open) return;
    setCapturedDataUrl(null);
    setCapturedBlob(null);
    setCapturedMatch(null);
    setCapturedDetection(null);
    setLiveDetection(null);
    setCameraError(null);
  }, [open]);

  // Pre-warm AI face models immediately when modal opens
  useEffect(() => {
    if (!open) return;
    void warmupFaceDetector();
  }, [open]);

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
            width: { ideal: 1920 },
            height: { ideal: 1080 },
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
  }, [open, facingMode, retryTick, capturedDataUrl, stopCamera]);

  // Fast adaptive live detection: continuous VIDEO pass (~110ms) + periodic horizontal tile scan for distant faces
  useEffect(() => {
    if (!open || capturedDataUrl || cameraError) return;

    let stopped = false;
    let busy = false;
    let rafId = 0;
    let lastInferenceAt = 0;
    let lastTileScanAt = 0;
    let cachedTileFaces: FaceDetectionBox[] = [];

    const tick = async (now: number) => {
      if (stopped) return;
      rafId = window.requestAnimationFrame(tick);

      if (busy || now - lastInferenceAt < 110) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      busy = true;
      lastInferenceAt = now;
      try {
        const videoFaces = await detectCrowdInVideoFrame(
          video,
          performance.now(),
        );
        if (stopped) return;

        if (now - lastTileScanAt >= 320) {
          lastTileScanAt = now;
          try {
            cachedTileFaces = await detectTiledRegions(video, "horizontal");
          } catch {
            cachedTileFaces = [];
          }
        }

        if (stopped) return;
        const freshTiles =
          now - lastTileScanAt <= 420 ? cachedTileFaces : [];
        const merged = mergeFaceDetectionsNms([...videoFaces, ...freshTiles]);
        const result = buildFaceDetectionResult(merged);

        setModelsReady(true);
        setLiveDetection(result);
        drawFaceBoxesOnCanvas(
          overlayCanvasRef.current,
          video.videoWidth,
          video.videoHeight,
          result,
        );
      } catch {
        // Ignore transient frame errors while model initializes
      } finally {
        busy = false;
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      stopped = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [open, capturedDataUrl, cameraError, drawFaceBoxesOnCanvas]);

  if (!open) return null;

  const handleCaptureLiveFrame = async () => {
    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    if (
      !video ||
      !canvas ||
      !streamRef.current?.active ||
      video.readyState < 2
    ) {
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
      const detection = await detectCrowdInFrame(canvas, {
        multiScale: "crowd",
      });
      const match = evaluateHeadcountMatch(
        detection.faceCount,
        recordedAttendanceCount,
        HEADCOUNT_TOLERANCE,
      );

      // Export clean live JPEG blob (before drawing overlay boxes onto saved preview)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      if (!blob) {
        toast.error("ፎቶውን ማዘጋጀት አልተቻለም።");
        return;
      }

      drawFaceBoxesOnCanvas(canvas, width, height, detection);
      setCapturedDataUrl(canvas.toDataURL("image/jpeg", 0.9));
      setCapturedBlob(blob);
      setCapturedDetection(detection);
      setCapturedMatch(match);
      stopCamera();
    } catch {
      toast.error("በፎቶው ውስጥ ያሉ ፊቶችን መቁጠር አልተቻለም። እባክዎ በድጋሚ ይሞክሩ።");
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
        combinedCount: capturedDetection.faceCount,
        tolerance: HEADCOUNT_TOLERANCE,
        model: "mediapipe-blaze-face-full-range",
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
        ? "የፊት ቆጠራ እና መገኘት ተዛምዷል (±2)!"
        : "ፎቶው ተቀምጧል (ልዩነቱ ለአስተዳዳሪ ይላካል)",
    );
    onVerified(res.proof);
  };

  const liveCount = liveDetection?.faceCount ?? 0;
  const liveMatch = evaluateHeadcountMatch(
    liveCount,
    recordedAttendanceCount,
    HEADCOUNT_TOLERANCE,
  );
  const activeMatch = capturedMatch ?? liveMatch;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live full-screen face detection camera"
      className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden"
    >
      {/* Top Full-Screen HUD Header */}
      <div className="bg-[#005894]/95 backdrop-blur-md border-b border-white/15 px-4 py-3 space-y-2.5 shrink-0">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0077BE] border border-white/20 flex items-center justify-center shrink-0">
              <UsersThree size={18} weight="bold" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-medium font-heading truncate">
                የቀጥታ የፊት ቆጠራ ካሜራ (Face Detection)
              </h3>
              <p className="text-[11px] text-sky-100/80 truncate">
                ±2 ልዩነት ተቀባይነት አለው · ፊት ብቻ የሚለይ ቀጥታ ካሜራ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!capturedDataUrl && !cameraError && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) =>
                    m === "environment" ? "user" : "environment",
                  )
                }
                className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowsClockwise size={15} weight="bold" />
                <span className="hidden sm:inline">ካሜራ ቀይር</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close camera"
              className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X size={17} weight="bold" />
            </button>
          </div>
        </div>

        {/* Readable Lighting Recommendation + Live Counter Strip */}
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="rounded-lg bg-[#F5C451]/20 border border-[#F5C451]/50 px-3 py-1.5 flex items-center gap-2 text-xs text-amber-100">
            <Sun size={16} weight="fill" className="text-[#F5C451] shrink-0" />
            <span className="font-medium leading-snug">
              በቂ ብርሃን ባለበት ቦታ ይጠቀሙ (Recommended in a well-lit area) — የሁሉም ተሳታፊዎች ፊት በግልጽ መታየቱን ያረጋግጡ
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0 tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/20 font-medium">
              ፊት (AI): {capturedMatch ? capturedMatch.detectedCount : liveCount}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/20 font-medium">
              መገኘት: {recordedAttendanceCount}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg font-medium border ${
                activeMatch.withinTolerance
                  ? "bg-emerald-500/25 border-emerald-300/40 text-emerald-100"
                  : "bg-amber-500/25 border-amber-300/40 text-amber-100"
              }`}
            >
              {activeMatch.withinTolerance
                ? `ተዛምዷል (±${activeMatch.difference})`
                : `ልዩነት ${activeMatch.difference}`}
            </span>
          </div>
        </div>
      </div>

      {/* Edge-to-Edge Full-Screen Live Camera Viewport */}
      <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
        {cameraError ? (
          <div className="p-6 text-center text-white space-y-3 max-w-sm">
            <Warning size={40} className="text-[#F5C451] mx-auto" />
            <p className="text-sm font-medium">{cameraError}</p>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="h-10 px-5 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-xs font-medium transition-colors"
            >
              እንደገና ሞክር
            </button>
          </div>
        ) : capturedDataUrl ? (
          <img
            src={capturedDataUrl}
            alt="Captured live face verification"
            className="w-full h-full object-contain bg-slate-950"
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
            <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#005894]/90 border border-white/20 text-white text-xs font-medium px-3 py-1.5 rounded-lg tabular-nums">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              <span>
                {modelsReady
                  ? `Live · AI ፊት: ${liveCount}`
                  : "AI የፊት መለያ ሞዴል በመጫን ላይ..."}
              </span>
            </div>
          </>
        )}
        <canvas ref={captureCanvasRef} className="hidden" />
      </div>

      {/* Bottom Full-Screen Action Controls */}
      <div className="bg-[#005894]/95 backdrop-blur-md border-t border-white/15 px-4 py-3.5 pb-safe shrink-0">
        <div className="max-w-3xl mx-auto">
          {capturedMatch ? (
            <div className="space-y-3">
              <div
                className={`rounded-xl p-3.5 border flex items-start gap-3 ${
                  capturedMatch.withinTolerance
                    ? "bg-emerald-950/60 border-emerald-400/40 text-emerald-100"
                    : "bg-amber-950/60 border-amber-400/40 text-amber-100"
                }`}
              >
                {capturedMatch.withinTolerance ? (
                  <SealCheck
                    size={22}
                    className="text-emerald-300 shrink-0"
                    weight="fill"
                  />
                ) : (
                  <Warning
                    size={22}
                    className="text-[#F5C451] shrink-0"
                    weight="fill"
                  />
                )}
                <div className="text-xs leading-relaxed">
                  <div className="font-medium text-sm mb-0.5 text-white">
                    {capturedMatch.withinTolerance
                      ? "የተሳታፊዎች ፊት ቆጠራ በትክክል ተዛምዷል (±2)"
                      : `ማስጠንቀቂያ: የሰው ብዛት ልዩነት (${capturedMatch.difference}) ከ±2 በላይ ነው`}
                  </div>
                  <p className="tabular-nums text-sky-100/90">
                    በAI ፊት ቆጠራ <b>{capturedMatch.detectedCount}</b> ፊቶች ታይተዋል፤
                    በመገኘት ደግሞ <b>{capturedMatch.recordedAttendanceCount}</b> ተመዝግቧል።
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={uploading}
                  className="h-11 px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <ArrowsClockwise size={16} weight="bold" />
                  <span>እንደገና አንሳ</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAndUpload}
                  disabled={uploading}
                  className={`h-11 px-4 rounded-xl font-medium text-sm text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                    capturedMatch.withinTolerance
                      ? "bg-emerald-600 hover:bg-emerald-500"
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
              className="w-full h-12 rounded-xl bg-white hover:bg-sky-50 text-[#005894] font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
            >
              <Camera size={20} weight="fill" />
              <span>ቀጥታ ፎቶ አንሳ እና ፊቶችን ቁጠር (Capture & Count Faces)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
