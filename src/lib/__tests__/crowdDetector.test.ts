import { describe, expect, it } from "vitest";
import {
  buildFaceDetectionResult,
  evaluateHeadcountMatch,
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
});
