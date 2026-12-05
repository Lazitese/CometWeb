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

export interface FaceKeypoint {
  x: number;
  y: number;
}

export interface FaceDetectionBox {
  box: BoundingBox;
  confidence: number;
  keypoints?: FaceKeypoint[];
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

const FACE_MIN_CONFIDENCE = 0.5;
const FACE_SUPPRESSION_THRESHOLD = 0.25;

/**
 * Validates that a candidate detection is a real human face (not a hand,
 * shadow, clothing fold, or background object) using size-aware confidence,
 * aspect ratio, and MediaPipe's 6 facial landmarks (eyes, nose, mouth).
 */
export function isPlausibleHumanFace(
  candidate: FaceDetectionBox,
  frameWidth: number,
  frameHeight: number,
): boolean {
  const { box, confidence, keypoints } = candidate;
  if (
    !Number.isFinite(box.width) ||
    !Number.isFinite(box.height) ||
    box.width < 14 ||
    box.height < 14
  ) {
    return false;
  }

  // Human faces (frontal to 3/4 profile) have a compact aspect ratio
  const aspect = box.width / box.height;
  if (aspect < 0.6 || aspect > 1.48) {
    return false;
  }

  // Size-aware confidence: close foreground hands/objects need higher score,
  // while small back-row faces in 11-35 person rooms are allowed down to 0.50
  // when their facial landmarks verify cleanly.
  const relWidth = frameWidth > 0 ? box.width / frameWidth : 0.1;
  const relHeight = frameHeight > 0 ? box.height / frameHeight : 0.1;
  if (relWidth > 0.72 || relHeight > 0.78) {
    return false;
  }

  const minConf =
    relWidth > 0.35 ? 0.72 : relWidth > 0.08 ? 0.58 : FACE_MIN_CONFIDENCE;
  if (confidence < minConf) {
    return false;
  }

  // Verify BlazeFace facial keypoints: [rightEye, leftEye, noseTip, mouthCenter, ...]
  if (!keypoints || keypoints.length < 4) {
    return confidence >= 0.65;
  }

  const [rightEye, leftEye, nose, mouth] = keypoints;
  const marginX = box.width * 0.16;
  const marginY = box.height * 0.16;
  const minX = box.originX - marginX;
  const maxX = box.originX + box.width + marginX;
  const minY = box.originY - marginY;
  const maxY = box.originY + box.height + marginY;

  for (const kp of [rightEye, leftEye, nose, mouth]) {
    if (
      !Number.isFinite(kp.x) ||
      !Number.isFinite(kp.y) ||
      kp.x < minX ||
      kp.x > maxX ||
      kp.y < minY ||
      kp.y > maxY
    ) {
      return false;
    }
  }

  const avgEyeY = (rightEye.y + leftEye.y) / 2;
  const eyeMouthDy = mouth.y - avgEyeY;
  if (eyeMouthDy < box.height * 0.14 || eyeMouthDy > box.height * 0.74) {
    return false;
  }

  // Eyes should be roughly level (rejects rotated/random hand shapes)
  if (Math.abs(rightEye.y - leftEye.y) > box.height * 0.35) {
    return false;
  }

  // Nose must lie vertically between eyes and mouth
  if (
    nose.y < avgEyeY - box.height * 0.06 ||
    nose.y > mouth.y + box.height * 0.06
  ) {
    return false;
  }

  // Eyes must have plausible horizontal separation (frontal or 3/4 profile)
  const eyeDistX = Math.abs(leftEye.x - rightEye.x);
  if (eyeDistX < box.width * 0.12 || eyeDistX > box.width * 0.92) {
    return false;
  }

  return true;
}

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

function mapAndFilterDetections(
  detections:
    | Array<{
        boundingBox?: BoundingBox;
        categories?: Array<{ score?: number }>;
        keypoints?: Array<{ x: number; y: number }>;
      }>
    | undefined,
  inputWidth: number,
  inputHeight: number,
  fullFrameWidth = inputWidth,
  fullFrameHeight = inputHeight,
  offsetX = 0,
  offsetY = 0,
): FaceDetectionBox[] {
  const faces: FaceDetectionBox[] = [];
  for (const d of detections || []) {
    if (!d.boundingBox) continue;
    const mappedKeypoints = d.keypoints?.map((kp) => ({
      x: kp.x * inputWidth + offsetX,
      y: kp.y * inputHeight + offsetY,
    }));
    const candidate: FaceDetectionBox = {
      box: {
        originX: d.boundingBox.originX + offsetX,
        originY: d.boundingBox.originY + offsetY,
        width: d.boundingBox.width,
        height: d.boundingBox.height,
      },
      confidence: d.categories?.[0]?.score ?? 0,
      keypoints: mappedKeypoints,
    };
    if (isPlausibleHumanFace(candidate, fullFrameWidth, fullFrameHeight)) {
      faces.push(candidate);
    }
  }
  return faces;
}

/**
 * Builds overlapping square-ish crop windows so small, distant faces in 11-35
 * person rooms fit cleanly inside BlazeFace Full Range's 192x192 tensor
 * without downscaling loss.
 */
export function computeOverlappingTiles(
  width: number,
  height: number,
  mode: "horizontal" | "quad" | "crowd",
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

  if (mode === "crowd" && width >= 960 && height >= 540 && width >= height) {
    // 3x2 overlapping grid for wide 11-35 person meeting rooms (front + back rows)
    const tileW = Math.round(width * 0.44);
    const tileH = Math.round(height * 0.58);
    const midX = Math.round((width - tileW) / 2);
    const maxX = Math.max(0, width - tileW);
    const maxY = Math.max(0, height - tileH);
    const xs = [0, midX, maxX];
    const ys = [0, maxY];
    const tiles: FrameTile[] = [];
    for (const y of ys) {
      for (const x of xs) {
        tiles.push({ x, y, width: tileW, height: tileH });
      }
    }
    return tiles;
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

  const cxA = a.originX + a.width / 2;
  const cyA = a.originY + a.height / 2;
  const cxB = b.originX + b.width / 2;
  const cyB = b.originY + b.height / 2;
  const centerDist = Math.hypot(cxA - cxB, cyA - cyB);
  const minDim = Math.max(1, Math.min(a.width, b.width, a.height, b.height));
  const sizeRatio =
    Math.max(a.width, b.width) / Math.max(1, Math.min(a.width, b.width));

  if (intersection <= 0) {
    return { iou: 0, ioMin: 0, centerDist, minDim, sizeRatio };
  }

  const areaA = Math.max(1, a.width * a.height);
  const areaB = Math.max(1, b.width * b.height);
  const union = areaA + areaB - intersection;
  return {
    iou: union > 0 ? intersection / union : 0,
    ioMin: intersection / Math.min(areaA, areaB),
    centerDist,
    minDim,
    sizeRatio,
  };
}

/**
 * Merges detections across full-frame and overlapping crop tiles via NMS +
 * center-distance deduplication so faces near tile seams or detected at
 * multiple scales are counted strictly once.
 */
export function mergeFaceDetectionsNms(
  faces: FaceDetectionBox[],
  iouThreshold = 0.3,
  ioMinThreshold = 0.58,
): FaceDetectionBox[] {
  if (faces.length <= 1) return faces;

  const sorted = [...faces].sort((a, b) => b.confidence - a.confidence);
  const kept: FaceDetectionBox[] = [];

  for (const candidate of sorted) {
    const overlapsExisting = kept.some((existing) => {
      const { iou, ioMin, centerDist, minDim, sizeRatio } = computeBoxPairOverlap(
        existing.box,
        candidate.box,
      );
      if (iou >= iouThreshold || ioMin >= ioMinThreshold) return true;
      // Same face shifted slightly across overlapping tile crops
      if (sizeRatio <= 2.2 && centerDist <= minDim * 0.42) return true;
      return false;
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
  fullFrameWidth?: number,
  fullFrameHeight?: number,
  offsetX = 0,
  offsetY = 0,
): Promise<FaceDetectionBox[]> {
  let detector = await getFaceDetector();
  if (!detector) {
    throw new Error("AI face detector failed to initialize");
  }

  const inputW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const inputH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const frameW = fullFrameWidth ?? inputW;
  const frameH = fullFrameHeight ?? inputH;

  try {
    return mapAndFilterDetections(
      detector.detect(source).detections,
      inputW,
      inputH,
      frameW,
      frameH,
      offsetX,
      offsetY,
    );
  } catch (err) {
    if (!imageUsingCpuFallback) {
      imageUsingCpuFallback = true;
      imageDetectorPromise = createDetector("IMAGE", true);
      detector = await imageDetectorPromise;
      if (detector) {
        return mapAndFilterDetections(
          detector.detect(source).detections,
          inputW,
          inputH,
          frameW,
          frameH,
          offsetX,
          offsetY,
        );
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
    return mapAndFilterDetections(
      detector.detectForVideo(video, safeTimestamp).detections,
      video.videoWidth,
      video.videoHeight,
    );
  } catch (err) {
    if (!videoUsingCpuFallback) {
      videoUsingCpuFallback = true;
      videoDetectorPromise = createDetector("VIDEO", true);
      detector = await videoDetectorPromise;
      if (detector) {
        const retryTs = Math.max(performance.now(), lastVideoTimestampMs + 1);
        lastVideoTimestampMs = retryTs;
        return mapAndFilterDetections(
          detector.detectForVideo(video, retryTs).detections,
          video.videoWidth,
          video.videoHeight,
        );
      }
    }
    throw err;
  }
}

export async function detectTiledRegions(
  source: HTMLVideoElement | HTMLCanvasElement,
  mode: "horizontal" | "quad" | "crowd",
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
    const tileFaces = await detectImageSafe(
      tileCanvas,
      srcWidth,
      srcHeight,
      tile.x,
      tile.y,
    );
    collected.push(...tileFaces);
  }
  return collected;
}

export async function detectCrowdInFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
  options: { multiScale?: "none" | "horizontal" | "quad" | "crowd" } = {},
): Promise<CrowdDetectionResult> {
  const { multiScale = "crowd" } = options;
  const baseFaces = await detectImageSafe(source);
  const tileFaces =
    multiScale === "none" ? [] : await detectTiledRegions(source, multiScale);
  const merged = mergeFaceDetectionsNms([...baseFaces, ...tileFaces]);
  return buildFaceDetectionResult(merged);
}
