import { describe, expect, it } from "vitest";
import {
  buildFaceDetectionResult,
  computeOverlappingTiles,
  evaluateHeadcountMatch,
  isPlausibleHumanFace,
  mergeFaceDetectionsNms,
} from "../crowdDetector";

describe("Face-only detector headcount and +-2 tolerance", () => {
  it("treats differences of 0, 1, and 2 as MATCHED and >=3 as MISMATCH_FLAGGED", () => {
    expect(evaluateHeadcountMatch(20, 20)).toMatchObject({
      difference: 0,
      withinTolerance: true,
      status: "MATCHED",
    });
    expect(evaluateHeadcountMatch(18, 20)).toMatchObject({
      difference: 2,
      withinTolerance: true,
      status: "MATCHED",
    });
    expect(evaluateHeadcountMatch(22, 20)).toMatchObject({
      difference: 2,
      withinTolerance: true,
      status: "MATCHED",
    });
    expect(evaluateHeadcountMatch(23, 20)).toMatchObject({
      difference: 3,
      withinTolerance: false,
      status: "MISMATCH_FLAGGED",
    });
  });

  it("counts detected faces accurately as face-only overlays", () => {
    const faces = [
      { box: { originX: 115, originY: 55, width: 30, height: 30 }, confidence: 0.9 },
      { box: { originX: 300, originY: 120, width: 28, height: 28 }, confidence: 0.85 },
      { box: { originX: 440, originY: 100, width: 32, height: 32 }, confidence: 0.78 },
    ];

    const res = buildFaceDetectionResult(faces);
    expect(res.faceCount).toBe(3);
    expect(res.combinedCount).toBe(3);
    expect(res.overlays.every((o) => o.source === "FACE")).toBe(true);
  });

  it("generates overlapping tiles (including 3x2 crowd mode) and merges seam-duplicate faces once via NMS", () => {
    const tiles = computeOverlappingTiles(1280, 720, "horizontal");
    expect(tiles).toHaveLength(2);
    expect(tiles[0].x).toBe(0);
    expect(tiles[0].width).toBeGreaterThan(640);
    expect(tiles[1].x).toBeLessThan(640);

    const quad = computeOverlappingTiles(1920, 1080, "quad");
    expect(quad).toHaveLength(4);

    const crowd = computeOverlappingTiles(1920, 1080, "crowd");
    expect(crowd).toHaveLength(6);

    const merged = mergeFaceDetectionsNms([
      // Duplicate detection of same distant seam face from full-frame + tile
      { box: { originX: 620, originY: 200, width: 40, height: 42 }, confidence: 0.82 },
      { box: { originX: 624, originY: 202, width: 36, height: 38 }, confidence: 0.65 },
      // Distinct adjacent person sitting beside them
      { box: { originX: 690, originY: 204, width: 38, height: 40 }, confidence: 0.78 },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0].confidence).toBe(0.82);
    expect(merged[1].confidence).toBe(0.78);
  });

  it("rejects hands/objects with invalid anatomy or low confidence while keeping valid distant faces", () => {
    // Valid distant back-row face in a 1920x1080 room (small box, valid eyes-nose-mouth)
    expect(
      isPlausibleHumanFace(
        {
          box: { originX: 900, originY: 220, width: 42, height: 44 },
          confidence: 0.53,
          keypoints: [
            { x: 912, y: 234 }, // right eye
            { x: 930, y: 235 }, // left eye
            { x: 921, y: 245 }, // nose
            { x: 921, y: 254 }, // mouth
          ],
        },
        1920,
        1080,
      ),
    ).toBe(true);

    // Close webcam face at 0.56 confidence is accepted
    expect(
      isPlausibleHumanFace(
        {
          box: { originX: 200, originY: 120, width: 280, height: 290 },
          confidence: 0.56,
          keypoints: [
            { x: 290, y: 210 },
            { x: 390, y: 212 },
            { x: 340, y: 270 },
            { x: 340, y: 330 },
          ],
        },
        720,
        540,
      ),
    ).toBe(true);

    // Hand/object false positive: low-confidence foreground box
    expect(
      isPlausibleHumanFace(
        {
          box: { originX: 400, originY: 500, width: 220, height: 210 },
          confidence: 0.42,
          keypoints: [
            { x: 460, y: 560 },
            { x: 540, y: 562 },
            { x: 500, y: 610 },
            { x: 500, y: 655 },
          ],
        },
        1920,
        1080,
      ),
    ).toBe(false);

    // Hand/object false positive: scrambled/inverted keypoints (mouth above eyes)
    expect(
      isPlausibleHumanFace(
        {
          box: { originX: 500, originY: 400, width: 120, height: 120 },
          confidence: 0.75,
          keypoints: [
            { x: 535, y: 470 }, // eyes below mouth
            { x: 575, y: 472 },
            { x: 555, y: 450 },
            { x: 555, y: 430 },
          ],
        },
        1920,
        1080,
      ),
    ).toBe(false);

    // Elongated arm/object aspect ratio rejected
    expect(
      isPlausibleHumanFace(
        {
          box: { originX: 100, originY: 100, width: 220, height: 80 },
          confidence: 0.85,
          keypoints: [
            { x: 160, y: 125 },
            { x: 240, y: 125 },
            { x: 200, y: 145 },
            { x: 200, y: 160 },
          ],
        },
        1920,
        1080,
      ),
    ).toBe(false);
  });
});
