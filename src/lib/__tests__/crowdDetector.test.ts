import { describe, expect, it } from "vitest";
import {
  evaluateHeadcountMatch,
  mergeFaceAndPersonBoxes,
} from "../crowdDetector";

describe("Crowd detector headcount fusion and +-2 tolerance", () => {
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

  it("deduplicates a face inside a person bounding box and preserves unmatched faces/bodies", () => {
    const faces = [
      // Inside person 0's upper torso/head region
      { box: { originX: 115, originY: 55, width: 30, height: 30 }, confidence: 0.9 },
      // Seated occluded person showing face only
      { box: { originX: 300, originY: 120, width: 28, height: 28 }, confidence: 0.85 },
    ];
    const persons = [
      // Person 0 matching face 0
      { box: { originX: 90, originY: 40, width: 80, height: 180 }, confidence: 0.88 },
      // Turned away person showing body only
      { box: { originX: 450, originY: 60, width: 75, height: 170 }, confidence: 0.72 },
    ];

    const res = mergeFaceAndPersonBoxes(faces, persons);
    expect(res.faceCount).toBe(2);
    expect(res.bodyCount).toBe(2);
    expect(res.combinedCount).toBe(3);
    expect(res.overlays.map((o) => o.source)).toEqual(["BOTH", "FACE", "BODY"]);
  });
});
