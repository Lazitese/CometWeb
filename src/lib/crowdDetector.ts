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

let faceDetectorPromise: Promise<FaceDetector | null> | null = null;

async function resolveWithLocalOrCdn(
  localPath: string,
  cdnUrl: string,
): Promise<string> {
  try {
    const res = await fetch(localPath, { method: "HEAD" });
    if (res.ok) return localPath;
  } catch {
    // fallback to CDN
  }
  return cdnUrl;
}

export async function getFaceDetector(): Promise<FaceDetector | null> {
  if (!faceDetectorPromise) {
    faceDetectorPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");

      const faceModelPath = await resolveWithLocalOrCdn(
        "/mediapipe/models/blaze_face_short_range.tflite",
        "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
      );

      try {
        return await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: faceModelPath, delegate: "GPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.45,
        });
      } catch {
        try {
          return await FaceDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: faceModelPath, delegate: "CPU" },
            runningMode: "IMAGE",
            minDetectionConfidence: 0.45,
          });
        } catch {
          return null;
        }
      }
    })();
  }

  return faceDetectorPromise;
}

export async function detectCrowdInFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
): Promise<CrowdDetectionResult> {
  const faceDetector = await getFaceDetector();

  if (!faceDetector) {
    throw new Error("AI face detector failed to initialize");
  }

  const faces: Array<{ box: BoundingBox; confidence: number }> = [];
  const faceOut = faceDetector.detect(source);
  for (const d of faceOut.detections || []) {
    if (d.boundingBox) {
      faces.push({
        box: {
          originX: d.boundingBox.originX,
          originY: d.boundingBox.originY,
          width: d.boundingBox.width,
          height: d.boundingBox.height,
        },
        confidence: d.categories?.[0]?.score ?? 0.6,
      });
    }
  }

  return buildFaceDetectionResult(faces);
}
