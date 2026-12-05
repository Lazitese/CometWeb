import { describe, expect, it } from "vitest";
import {
  calculateDistanceMeters,
  cleanDisplayLocation,
  computeCombinedLocationFlag,
  evaluateLocationAgainstVenue,
  formatElapsedDuration,
  resolveMeetingStartTelemetry,
} from "../geo";

describe("Geo and venue helpers", () => {
  it("computes ~0m for identical points and reasonable meters for nearby points", () => {
    expect(calculateDistanceMeters(9.0222, 38.7468, 9.0222, 38.7468)).toBe(0);
    const dist = calculateDistanceMeters(9.0222, 38.7468, 9.0225, 38.7468);
    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(45);
  });

  it("cleans GPS artifacts from display strings", () => {
    expect(cleanDisplayLocation("አዲስ አበባ (±12m) [GPS] 9.0222° N")).toBe(
      "አዲስ አበባ",
    );
  });

  it("evaluates venue proximity for VERIFIED, OUT_OF_RANGE, GPS_UNAVAILABLE, and UNREGISTERED", () => {
    expect(
      evaluateLocationAgainstVenue({
        registeredLat: null,
        registeredLon: null,
        actualLat: 9.0222,
        actualLon: 38.7468,
      }),
    ).toMatchObject({ status: "UNREGISTERED", distanceMeters: null });

    expect(
      evaluateLocationAgainstVenue({
        registeredLat: 9.0222,
        registeredLon: 38.7468,
        registeredRadiusMeters: 120,
        actualLat: 9.0222,
        actualLon: 38.7468,
        actualAccuracy: 99999,
        source: "fallback",
      }),
    ).toMatchObject({ status: "GPS_UNAVAILABLE", distanceMeters: null });

    expect(
      evaluateLocationAgainstVenue({
        registeredLat: 9.0222,
        registeredLon: 38.7468,
        registeredRadiusMeters: 120,
        actualLat: 9.0226,
        actualLon: 38.7468,
        actualAccuracy: 15,
        source: "gps",
      }).status,
    ).toBe("VERIFIED");

    expect(
      evaluateLocationAgainstVenue({
        registeredLat: 9.0222,
        registeredLon: 38.7468,
        registeredRadiusMeters: 120,
        actualLat: 9.026,
        actualLon: 38.7468,
        actualAccuracy: 12,
        source: "gps",
      }).status,
    ).toBe("OUT_OF_RANGE");
  });

  it("combines start and submit flags prioritizing OUT_OF_RANGE > GPS_UNAVAILABLE > UNREGISTERED > VERIFIED", () => {
    expect(computeCombinedLocationFlag("VERIFIED", "VERIFIED")).toBe("VERIFIED");
    expect(computeCombinedLocationFlag("VERIFIED", "OUT_OF_RANGE")).toBe("OUT_OF_RANGE");
    expect(computeCombinedLocationFlag("GPS_UNAVAILABLE", "OUT_OF_RANGE")).toBe("OUT_OF_RANGE");
    expect(computeCombinedLocationFlag("VERIFIED", "GPS_UNAVAILABLE")).toBe("GPS_UNAVAILABLE");
    expect(computeCombinedLocationFlag("UNREGISTERED", "VERIFIED")).toBe("UNREGISTERED");
  });

  it("does not compare registered venue coordinates against themselves when start_location_latitude is null", () => {
    const res = resolveMeetingStartTelemetry({
      group: {
        registered_latitude: 9.0222,
        registered_longitude: 38.7468,
        registered_radius_meters: 120,
      },
      meeting: {
        latitude: 9.0222,
        longitude: 38.7468,
        start_location_latitude: null,
        start_location_longitude: null,
        start_location_status: "GPS_UNAVAILABLE",
      },
    });
    expect(res.startLatitude).toBeNull();
    expect(res.startLongitude).toBeNull();
    expect(res.startLocationStatus).toBe("GPS_UNAVAILABLE");
  });

  it("formats elapsed seconds as HH:MM:SS", () => {
    expect(formatElapsedDuration(0)).toBe("00:00:00");
    expect(formatElapsedDuration(3665)).toBe("01:01:05");
  });
});
