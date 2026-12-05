import {
  FaceDetector,
  FilesetResolver,
  ObjectDetector,
} from "@mediapipe/tasks-vision";

export interface BoundingBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface DetectedPersonOverlay {
  box: BoundingBox;
  source: "BOTH" | "FACE" | "BODY";
  confidence: number;
}

export interface CrowdDetectionResult {
  faceCount: number;
  bodyCount: number;
  combinedCount: number;
  overlays: DetectedPersonOverlay[];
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
 * Deduplicates face boxes and person/body boxes so each individual is counted once:
 * - If a face center lies inside (or within 15% horizontal / upper-body margin of) an
 *   unmatched person box, merge them into a single 'BOTH' detection.
 * - Occluded people showing only a face still count as 'FACE'.
 * - Turned/distant people showing only a body still count as 'BODY'.
 */
export function mergeFaceAndPersonBoxes(
  faces: Array<{ box: BoundingBox; confidence: number }>,
  persons: Array<{ box: BoundingBox; confidence: number }>,
): CrowdDetectionResult {
  const matchedPersonIndices = new Set<number>();
  const overlays: DetectedPersonOverlay[] = [];

  for (const face of faces) {
    const faceCenterX = face.box.originX + face.box.width / 2;
    const faceCenterY = face.box.originY + face.box.height / 2;

    let matchedIdx = -1;
    let bestArea = Infinity;

    for (let i = 0; i < persons.length; i++) {
      if (matchedPersonIndices.has(i)) continue;
      const p = persons[i].box;
      const padX = p.width * 0.15;
      const padTop = p.height * 0.1;

      const insideX =
        faceCenterX >= p.originX - padX &&
        faceCenterX <= p.originX + p.width + padX;
      const insideY =
        faceCenterY >= p.originY - padTop &&
        faceCenterY <= p.originY + p.height * 0.65;

      if (insideX && insideY) {
        const area = p.width * p.height;
        if (area < bestArea) {
          bestArea = area;
          matchedIdx = i;
        }
      }
    }

    if (matchedIdx !== -1) {
      matchedPersonIndices.add(matchedIdx);
      overlays.push({
        box: persons[matchedIdx].box,
        source: "BOTH",
        confidence: Math.max(face.confidence, persons[matchedIdx].confidence),
      });
    } else {
      overlays.push({
        box: face.box,
        source: "FACE",
        confidence: face.confidence,
      });
    }
  }

  for (let i = 0; i < persons.length; i++) {
    if (!matchedPersonIndices.has(i)) {
      overlays.push({
        box: persons[i].box,
        source: "BODY",
        confidence: persons[i].confidence,
      });
    }
  }

  return {
    faceCount: faces.length,
    bodyCount: persons.length,
    combinedCount: overlays.length,
    overlays,
  };
}

let detectorsPromise: Promise<{
  faceDetector: FaceDetector | null;
  objectDetector: ObjectDetector | null;
}> | null = null;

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

export async function getCrowdDetectors() {
  if (!detectorsPromise) {
    detectorsPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");

      const faceModelPath = await resolveWithLocalOrCdn(
        "/mediapipe/models/blaze_face_short_range.tflite",
        "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
      );

      const objectModelPath = await resolveWithLocalOrCdn(
        "/mediapipe/models/efficientdet_lite0.tflite",
        "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
      );

      const [faceRes, objectRes] = await Promise.allSettled([
        FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: faceModelPath, delegate: "GPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.45,
        }).catch(() =>
          FaceDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: faceModelPath, delegate: "CPU" },
            runningMode: "IMAGE",
            minDetectionConfidence: 0.45,
          }),
        ),
        ObjectDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: objectModelPath, delegate: "GPU" },
          runningMode: "IMAGE",
          scoreThreshold: 0.35,
          maxResults: 50,
          categoryAllowlist: ["person"],
        }).catch(() =>
          ObjectDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: objectModelPath, delegate: "CPU" },
            runningMode: "IMAGE",
            scoreThreshold: 0.35,
            maxResults: 50,
            categoryAllowlist: ["person"],
          }),
        ),
      ]);

      return {
        faceDetector: faceRes.status === "fulfilled" ? faceRes.value : null,
        objectDetector:
          objectRes.status === "fulfilled" ? objectRes.value : null,
      };
    })();
  }

  return detectorsPromise;
}

export async function detectCrowdInFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
): Promise<CrowdDetectionResult> {
  const { faceDetector, objectDetector } = await getCrowdDetectors();

  if (!faceDetector && !objectDetector) {
    throw new Error("AI vision models failed to initialize");
  }

  const faces: Array<{ box: BoundingBox; confidence: number }> = [];
  const persons: Array<{ box: BoundingBox; confidence: number }> = [];

  if (faceDetector) {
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
  }

  if (objectDetector) {
    const objOut = objectDetector.detect(source);
    for (const d of objOut.detections || []) {
      if (d.boundingBox) {
        persons.push({
          box: {
            originX: d.boundingBox.originX,
            originY: d.boundingBox.originY,
            width: d.boundingBox.width,
            height: d.boundingBox.height,
          },
          confidence: d.categories?.[0]?.score ?? 0.5,
        });
      }
    }
  }

  return mergeFaceAndPersonBoxes(faces, persons);
}
