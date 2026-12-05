import { FaceDetector, FilesetResolver } from "@mediapipe/tasks-vision";

export interface BoundingBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface DetectedFaceOverlay {
  box: BoundingBox;
  source: "FACE";
  confidence: number;
}

export interface CrowdDetectionResult {
  faceCount: number;
  combinedCount: number;
  overlays: DetectedFaceOverlay[];
}

export interface HeadcountMatchResult {
  detectedCount: number;
  recordedAttendanceCount: number;
  difference: number;
  withinTolerance: boolean;
  status: "MATCHED" | "MISMATCH_FLAGGED";
}

export const HEADCOUNT_TOLERANCE = 2;

export function evaluateHeadcountMatch(
  detectedCount: number,
  recordedAttendanceCount: number,
  tolerance = HEADCOUNT_TOLERANCE,
): HeadcountMatchResult {
  const safeDetected = Math.max(0, Math.round(detectedCount));
  const safeRecorded = Math.max(0, Math.round(recordedAttendanceCount));
  const difference = Math.abs(safeDetected - safeRecorded);
  const withinTolerance = difference <= tolerance;

  return {
    detectedCount: safeDetected,
    recordedAttendanceCount: safeRecorded,
    difference,
    withinTolerance,
    status: withinTolerance ? "MATCHED" : "MISMATCH_FLAGGED",
  };
}

/**
 * Formats raw face detections into normalized overlays for live camera display
 * and accurate face-only attendance counting.
 */
export function buildFaceDetectionResult(
  faces: Array<{ box: BoundingBox; confidence: number }>,
): CrowdDetectionResult {
  const overlays: DetectedFaceOverlay[] = faces.map((face) => ({
    box: face.box,
    source: "FACE",
    confidence: face.confidence,
  }));

  return {
    faceCount: overlays.length,
    combinedCount: overlays.length,
    overlays,
  };
}

let visionPromise: Promise<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>> | null = null;
let fullRangeModelPromise: Promise<string> | null = null;
let videoDetectorPromise: Promise<FaceDetector | null> | null = null;
let imageDetectorPromise: Promise<FaceDetector | null> | null = null;
let videoUsingCpuFallback = false;
let imageUsingCpuFallback = false;
let lastVideoTimestampMs = 0;
let reusableTileCanvas: HTMLCanvasElement | null = null;

export interface FaceDetectionBox {
  box: BoundingBox;
  confidence: number;
}

export interface FrameTile {
  x: number;
  y: number;
  width: number;
  height: number;
}

const FULL_RANGE_LOCAL_PATH = "/mediapipe/models/blaze_face_full_range.tflite";
const FULL_RANGE_CDN_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite";
const SHORT_RANGE_LOCAL_PATH = "/mediapipe/models/blaze_face_short_range.tflite";

const FACE_MIN_CONFIDENCE = 0.35;
const FACE_SUPPRESSION_THRESHOLD = 0.3;

async function resolveWithLocalOrCdn(
  localPath: string,
  fallbackPath: string,
): Promise<string> {
  try {
    const res = await fetch(localPath, { method: "HEAD" });
    if (res.ok) return localPath;
  } catch {
    // Fallback when local asset check fails.
  }
  return fallbackPath;
}

function getVisionFileset() {
  if (!visionPromise) {
    visionPromise = FilesetResolver.forVisionTasks("/mediapipe/wasm");
  }
  return visionPromise;
}

function getFullRangeModelPath() {
  if (!fullRangeModelPromise) {
    fullRangeModelPromise = (async () => {
      const hasLocalFull = await resolveWithLocalOrCdn(
        FULL_RANGE_LOCAL_PATH,
        "",
      );
      if (hasLocalFull) return hasLocalFull;
      return resolveWithLocalOrCdn(FULL_RANGE_CDN_URL, SHORT_RANGE_LOCAL_PATH);
    })();
  }
  return fullRangeModelPromise;
}

async function createDetector(
  runningMode: "VIDEO" | "IMAGE",
  forceCpu = false,
): Promise<FaceDetector | null> {
  const [vision, modelAssetPath] = await Promise.all([
    getVisionFileset(),
    getFullRangeModelPath(),
  ]);

  if (!forceCpu) {
    try {
      return await FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath, delegate: "GPU" },
        runningMode,
        minDetectionConfidence: FACE_MIN_CONFIDENCE,
        minSuppressionThreshold: FACE_SUPPRESSION_THRESHOLD,
      });
    } catch {
      // Fallback cleanly to WASM CPU when WebGL delegate fails.
    }
  }

  try {
    return await FaceDetector.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: "CPU" },
      runningMode,
      minDetectionConfidence: FACE_MIN_CONFIDENCE,
      minSuppressionThreshold: FACE_SUPPRESSION_THRESHOLD,
    });
  } catch {
    return null;
  }
}

export async function getVideoFaceDetector(): Promise<FaceDetector | null> {
  if (!videoDetectorPromise) {
    videoDetectorPromise = createDetector("VIDEO", videoUsingCpuFallback);
  }
  return videoDetectorPromise;
}

export async function getFaceDetector(): Promise<FaceDetector | null> {
  if (!imageDetectorPromise) {
    imageDetectorPromise = createDetector("IMAGE", imageUsingCpuFallback);
  }
  return imageDetectorPromise;
}

/**
 * Pre-warms WASM runtime, full-range model asset, and live VIDEO detector
 * in parallel with camera startup so first detection renders immediately.
 */
export async function warmupFaceDetector(): Promise<void> {
  await Promise.allSettled([getVideoFaceDetector(), getFaceDetector()]);
}

function mapDetections(
  detections:
    | Array<{
        boundingBox?: BoundingBox;
        categories?: Array<{ score?: number }>;
      }>
    | undefined,
  offsetX = 0,
  offsetY = 0,
): FaceDetectionBox[] {
  const faces: FaceDetectionBox[] = [];
  for (const d of detections || []) {
    if (!d.boundingBox) continue;
    faces.push({
      box: {
        originX: d.boundingBox.originX + offsetX,
        originY: d.boundingBox.originY + offsetY,
        width: d.boundingBox.width,
        height: d.boundingBox.height,
      },
      confidence: d.categories?.[0]?.score ?? 0.55,
    });
  }
  return faces;
}

/**
 * Builds overlapping square-ish crop windows so small, distant faces fit cleanly
 * inside BlazeFace Full Range's 192x192 tensor without downscaling loss.
 */
export function computeOverlappingTiles(
  width: number,
  height: number,
  mode: "horizontal" | "quad",
): FrameTile[] {
  if (width < 480 || height < 360) return [];

  if (mode === "horizontal") {
    if (width >= height) {
      const tileW = Math.round(width * 0.58);
      return [
        { x: 0, y: 0, width: tileW, height },
        { x: Math.max(0, width - tileW), y: 0, width: tileW, height },
      ];
    }
    const tileH = Math.round(height * 0.58);
    return [
      { x: 0, y: 0, width, height: tileH },
      { x: 0, y: Math.max(0, height - tileH), width, height: tileH },
    ];
  }

  const tileW = Math.round(width * 0.58);
  const tileH = Math.round(height * 0.58);
  const maxX = Math.max(0, width - tileW);
  const maxY = Math.max(0, height - tileH);
  return [
    { x: 0, y: 0, width: tileW, height: tileH },
    { x: maxX, y: 0, width: tileW, height: tileH },
    { x: 0, y: maxY, width: tileW, height: tileH },
    { x: maxX, y: maxY, width: tileW, height: tileH },
  ];
}

function computeBoxPairOverlap(a: BoundingBox, b: BoundingBox) {
  const x1 = Math.max(a.originX, b.originX);
  const y1 = Math.max(a.originY, b.originY);
  const x2 = Math.min(a.originX + a.width, b.originX + b.width);
  const y2 = Math.min(a.originY + a.height, b.originY + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const intersection = interW * interH;
  if (intersection <= 0) return { iou: 0, ioMin: 0 };

  const areaA = Math.max(1, a.width * a.height);
  const areaB = Math.max(1, b.width * b.height);
  const union = areaA + areaB - intersection;
  return {
    iou: union > 0 ? intersection / union : 0,
    ioMin: intersection / Math.min(areaA, areaB),
  };
}

/**
 * Merges detections across full-frame and overlapping crop tiles via NMS so
 * faces near tile seams or detected at multiple scales are counted once.
 */
export function mergeFaceDetectionsNms(
  faces: FaceDetectionBox[],
  iouThreshold = 0.35,
  ioMinThreshold = 0.65,
): FaceDetectionBox[] {
  if (faces.length <= 1) return faces;

  const sorted = [...faces].sort((a, b) => b.confidence - a.confidence);
  const kept: FaceDetectionBox[] = [];

  for (const candidate of sorted) {
    const overlapsExisting = kept.some((existing) => {
      const { iou, ioMin } = computeBoxPairOverlap(
        existing.box,
        candidate.box,
      );
      return iou >= iouThreshold || ioMin >= ioMinThreshold;
    });
    if (!overlapsExisting) {
      kept.push(candidate);
    }
  }

  return kept;
}

function getTileCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (!reusableTileCanvas) {
    reusableTileCanvas = document.createElement("canvas");
  }
  if (reusableTileCanvas.width !== width) reusableTileCanvas.width = width;
  if (reusableTileCanvas.height !== height) reusableTileCanvas.height = height;
  return reusableTileCanvas;
}

async function detectImageSafe(
  source: HTMLVideoElement | HTMLCanvasElement,
): Promise<FaceDetectionBox[]> {
  let detector = await getFaceDetector();
  if (!detector) {
    throw new Error("AI face detector failed to initialize");
  }

  try {
    return mapDetections(detector.detect(source).detections);
  } catch (err) {
    if (!imageUsingCpuFallback) {
      imageUsingCpuFallback = true;
      imageDetectorPromise = createDetector("IMAGE", true);
      detector = await imageDetectorPromise;
      if (detector) {
        return mapDetections(detector.detect(source).detections);
      }
    }
    throw err;
  }
}

export async function detectCrowdInVideoFrame(
  video: HTMLVideoElement,
  timestampMs = performance.now(),
): Promise<FaceDetectionBox[]> {
  let detector = await getVideoFaceDetector();
  if (!detector) {
    throw new Error("AI live face detector failed to initialize");
  }

  const safeTimestamp = Math.max(timestampMs, lastVideoTimestampMs + 1);
  lastVideoTimestampMs = safeTimestamp;

  try {
    return mapDetections(
      detector.detectForVideo(video, safeTimestamp).detections,
    );
  } catch (err) {
    if (!videoUsingCpuFallback) {
      videoUsingCpuFallback = true;
      videoDetectorPromise = createDetector("VIDEO", true);
      detector = await videoDetectorPromise;
      if (detector) {
        const retryTs = Math.max(performance.now(), lastVideoTimestampMs + 1);
        lastVideoTimestampMs = retryTs;
        return mapDetections(
          detector.detectForVideo(video, retryTs).detections,
        );
      }
    }
    throw err;
  }
}

export async function detectTiledRegions(
  source: HTMLVideoElement | HTMLCanvasElement,
  mode: "horizontal" | "quad",
): Promise<FaceDetectionBox[]> {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const tiles = computeOverlappingTiles(srcWidth, srcHeight, mode);
  if (tiles.length === 0) return [];

  const collected: FaceDetectionBox[] = [];
  for (const tile of tiles) {
    const tileCanvas = getTileCanvas(tile.width, tile.height);
    if (!tileCanvas) break;
    const ctx = tileCanvas.getContext("2d");
    if (!ctx) continue;

    ctx.clearRect(0, 0, tile.width, tile.height);
    ctx.drawImage(
      source,
      tile.x,
      tile.y,
      tile.width,
      tile.height,
      0,
      0,
      tile.width,
      tile.height,
    );
    const tileFaces = await detectImageSafe(tileCanvas);
    for (const face of tileFaces) {
      collected.push({
        confidence: face.confidence,
        box: {
          originX: face.box.originX + tile.x,
          originY: face.box.originY + tile.y,
          width: face.box.width,
          height: face.box.height,
        },
      });
    }
  }
  return collected;
}

export async function detectCrowdInFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
  options: { multiScale?: "none" | "horizontal" | "quad" } = {},
): Promise<CrowdDetectionResult> {
  const { multiScale = "quad" } = options;
  const baseFaces = await detectImageSafe(source);
  const tileFaces =
    multiScale === "none" ? [] : await detectTiledRegions(source, multiScale);
  const merged = mergeFaceDetectionsNms([...baseFaces, ...tileFaces]);
  return buildFaceDetectionResult(merged);
}
