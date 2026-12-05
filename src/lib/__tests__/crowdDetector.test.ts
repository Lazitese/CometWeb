import { describe, expect, it } from "vitest";
import {
  buildFaceDetectionResult,
  computeOverlappingTiles,
  evaluateHeadcountMatch,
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

  it("generates overlapping tiles and merges seam-duplicate faces once via NMS", () => {
    const tiles = computeOverlappingTiles(1280, 720, "horizontal");
    expect(tiles).toHaveLength(2);
    expect(tiles[0].x).toBe(0);
    expect(tiles[0].width).toBeGreaterThan(640);
    expect(tiles[1].x).toBeLessThan(640);

    const quad = computeOverlappingTiles(1920, 1080, "quad");
    expect(quad).toHaveLength(4);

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
});
