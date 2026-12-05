import { supabase } from "./supabase";

export interface MeetingLocationInfo {
  latitude: number;
  longitude: number;
  accuracy: number;
  city: string;
  subcity: string;
  woreda: string;
  kebele: string;
  village: string;
  specificArea: string;
  fullAmharicAddress: string;
  locationName: string;
  timestamp: string;
  timestampEpoch: number;
  source: "gps" | "wifi" | "fallback";
}

const SUBCITY_MAP: Record<string, string> = {
  "akaki kaliti": "አቃቂ ቃሊቲ ክፍለ ከተማ",
  "akaki kality": "አቃቂ ቃሊቲ ክፍለ ከተማ",
  "nefas silk": "ንፋስ ስልክ ላፍቶ ክፍለ ከተማ",
  "nifas silk": "ንፋስ ስልክ ላፍቶ ክፍለ ከተማ",
  "nifas silk-lafto": "ንፋስ ስልክ ላፍቶ ክፍለ ከተማ",
  bole: "ቦሌ ክፍለ ከተማ",
  kirkos: "ቂርቆስ ክፍለ ከተማ",
  yeka: "የካ ክፍለ ከተማ",
  arada: "አራዳ ክፍለ ከተማ",
  "addis ketema": "አዲስ ከተማ ክፍለ ከተማ",
  lideta: "ልደታ ክፍለ ከተማ",
  gulele: "ጉለሌ ክፍለ ከተማ",
  gulale: "ጉለሌ ክፍለ ከተማ",
  "kolfe keranio": "ኮልፌ ቀራኒዮ ክፍለ ከተማ",
  kolfe: "ኮልፌ ቀራኒዮ ክፍለ ከተማ",
  "lemi kura": "ለሚ ኩራ ክፍለ ከተማ",
};

const CACHE_TTL_MS = 15_000;
let cachedLocation: MeetingLocationInfo | null = null;
let cacheTimestamp = 0;

// Coordinate-grid cache (~110m resolution) avoids duplicate Edge Function calls across sessions
const geocodeGridCache = new Map<
  string,
  { subcity: string; woreda: string; kebele: string; city: string }
>();

export const DEFAULT_VENUE_RADIUS_METERS = 120;
export const MAX_REGISTER_GPS_ACCURACY_METERS = 150;

export type LocationCheckStatus =
  | "VERIFIED"
  | "OUT_OF_RANGE"
  | "GPS_UNAVAILABLE"
  | "UNREGISTERED";

export interface VenueDistanceEvaluation {
  status: LocationCheckStatus;
  distanceMeters: number | null;
  radiusMeters: number;
}

export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3;
  const toRad = (deg: number) => deg * (Math.PI / 180);
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evaluates a live GPS reading against a family group's registered permanent venue.
 */
export function evaluateLocationAgainstVenue(params: {
  registeredLat?: number | string | null;
  registeredLon?: number | string | null;
  registeredRadiusMeters?: number | null;
  actualLat?: number | null;
  actualLon?: number | null;
  actualAccuracy?: number | null;
  source?: "gps" | "wifi" | "fallback";
}): VenueDistanceEvaluation {
  const radiusMeters = params.registeredRadiusMeters || DEFAULT_VENUE_RADIUS_METERS;
  const regLat =
    params.registeredLat != null && params.registeredLat !== ""
      ? Number(params.registeredLat)
      : NaN;
  const regLon =
    params.registeredLon != null && params.registeredLon !== ""
      ? Number(params.registeredLon)
      : NaN;

  if (!Number.isFinite(regLat) || !Number.isFinite(regLon)) {
    return { status: "UNREGISTERED", distanceMeters: null, radiusMeters };
  }

  if (
    params.source === "fallback" ||
    params.actualLat == null ||
    params.actualLon == null ||
    !Number.isFinite(params.actualLat) ||
    !Number.isFinite(params.actualLon) ||
    (params.actualAccuracy != null && params.actualAccuracy >= 5000)
  ) {
    return { status: "GPS_UNAVAILABLE", distanceMeters: null, radiusMeters };
  }

  const dist =
    Math.round(
      calculateDistanceMeters(
        regLat,
        regLon,
        params.actualLat,
        params.actualLon,
      ) * 10,
    ) / 10;

  return {
    status: dist <= radiusMeters ? "VERIFIED" : "OUT_OF_RANGE",
    distanceMeters: dist,
    radiusMeters,
  };
}

/**
 * Combines start-of-meeting and report-submit venue check statuses into a single flag.
 */
export function computeCombinedLocationFlag(
  startStatus?: LocationCheckStatus | string | null,
  submitStatus?: LocationCheckStatus | string | null,
): LocationCheckStatus {
  const s1 = startStatus || "UNREGISTERED";
  const s2 = submitStatus || "UNREGISTERED";
  if (s1 === "OUT_OF_RANGE" || s2 === "OUT_OF_RANGE") return "OUT_OF_RANGE";
  if (s1 === "GPS_UNAVAILABLE" || s2 === "GPS_UNAVAILABLE") {
    return "GPS_UNAVAILABLE";
  }
  if (s1 === "UNREGISTERED" || s2 === "UNREGISTERED") return "UNREGISTERED";
  return "VERIFIED";
}

/**
 * Resolves a meeting's start GPS telemetry without comparing registered venue coords to themselves.
 */
export function resolveMeetingStartTelemetry(params: {
  group?: {
    registered_latitude?: number | null;
    registered_longitude?: number | null;
    registered_radius_meters?: number | null;
  } | null;
  meeting: {
    latitude?: number | null;
    longitude?: number | null;
    start_location_latitude?: number | null;
    start_location_longitude?: number | null;
    start_location_distance_meters?: number | null;
    start_location_status?: LocationCheckStatus | string | null;
  };
}): {
  startLatitude: number | null;
  startLongitude: number | null;
  startDistanceMeters: number | null;
  startLocationStatus: LocationCheckStatus | string;
} {
  const startLat =
    params.meeting.start_location_latitude ??
    (params.group?.registered_latitude == null
      ? (params.meeting.latitude ?? null)
      : null);
  const startLon =
    params.meeting.start_location_longitude ??
    (params.group?.registered_longitude == null
      ? (params.meeting.longitude ?? null)
      : null);

  const evaluated = evaluateLocationAgainstVenue({
    registeredLat: params.group?.registered_latitude,
    registeredLon: params.group?.registered_longitude,
    registeredRadiusMeters: params.group?.registered_radius_meters,
    actualLat: startLat,
    actualLon: startLon,
  });

  return {
    startLatitude: startLat,
    startLongitude: startLon,
    startDistanceMeters:
      params.meeting.start_location_distance_meters ?? evaluated.distanceMeters,
    startLocationStatus:
      params.meeting.start_location_status || evaluated.status,
  };
}

/**
 * Formats elapsed meeting seconds as HH:MM:SS.
 */
export function formatElapsedDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600)
    .toString()
    .padStart(2, "0");
  const m = Math.floor((safe % 3600) / 60)
    .toString()
    .padStart(2, "0");
  const s = (safe % 60).toString().padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function cleanDisplayLocation(
  raw?: string | null,
  fallback = "አዲስ አበባ • አቃቂ ቃሊቲ ክፍለ ከተማ",
): string {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/\[.*?\]/g, "")
    .replace(/\(.*?\b\d+\.\d+.*?\)/g, "")
    .replace(/\b\d+\.\d+°\s*[NE]\b/gi, "")
    .replace(/±\d+m/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function mapSubcityAmharic(raw?: string | null): string {
  if (!raw) return "";
  const lower = raw.toLowerCase().trim();
  for (const [k, v] of Object.entries(SUBCITY_MAP)) {
    if (lower.includes(k)) return v;
  }
  return raw.trim();
}

export type GeoErrorCode =
  | "PERMISSION_DENIED"
  | "POSITION_UNAVAILABLE"
  | "TIMEOUT"
  | "UNSUPPORTED";

export async function getBrowserCoordinates(params?: {
  allowLowAccuracyFallback?: boolean;
  forceFresh?: boolean;
}): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  source: "gps" | "wifi" | "fallback";
  errorCode?: GeoErrorCode;
}> {
  const highMaxAge = params?.forceFresh ? 0 : 5000;
  const lowMaxAge = params?.forceFresh ? 0 : 30000;

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return {
      latitude: 9.0222,
      longitude: 38.7468,
      accuracy: 99999,
      timestamp: Date.now(),
      source: "fallback",
      errorCode: "UNSUPPORTED",
    };
  }

  let detectedError: GeoErrorCode | undefined;

  const mapGeoError = (err: GeolocationPositionError): GeoErrorCode => {
    if (err.code === 1) return "PERMISSION_DENIED";
    if (err.code === 3) return "TIMEOUT";
    return "POSITION_UNAVAILABLE";
  };

  // Sample via watchPosition so mobile GPS chips can refine past an initial coarse cell-tower fix
  const highPos = await new Promise<GeolocationPosition | null>((resolve) => {
    let best: GeolocationPosition | null = null;
    let settled = false;
    let watchId: number | null = null;
    const windowMs = params?.forceFresh ? 7500 : 5500;

    const finish = (pos: GeolocationPosition | null) => {
      if (settled) return;
      settled = true;
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          // ignore
        }
      }
      clearTimeout(timer);
      resolve(pos);
    };

    const timer = setTimeout(() => finish(best), windowMs);

    if (typeof navigator.geolocation.watchPosition === "function") {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (
            !best ||
            (pos.coords.accuracy || 99999) < (best.coords.accuracy || 99999)
          ) {
            best = pos;
          }
          // Return immediately once a genuinely accurate GPS lock arrives
          if ((pos.coords.accuracy || 99999) <= 65) {
            finish(best);
          }
        },
        (err) => {
          detectedError = mapGeoError(err);
          if (detectedError === "PERMISSION_DENIED") {
            finish(null);
          } else if (best) {
            finish(best);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 9000,
          maximumAge: highMaxAge,
        },
      );
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => finish(pos),
        (err) => {
          detectedError = mapGeoError(err);
          finish(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 9000,
          maximumAge: highMaxAge,
        },
      );
    }
  });

  if (highPos?.coords) {
    return {
      latitude: highPos.coords.latitude,
      longitude: highPos.coords.longitude,
      accuracy: Math.round(highPos.coords.accuracy || 10),
      timestamp: highPos.timestamp || Date.now(),
      source: "gps",
    };
  }

  if (
    params?.allowLowAccuracyFallback !== false &&
    detectedError !== "PERMISSION_DENIED"
  ) {
    const lowPos = await new Promise<GeolocationPosition | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        resolve,
        (err) => {
          detectedError = detectedError || mapGeoError(err);
          resolve(null);
        },
        {
          enableHighAccuracy: false,
          timeout: 4500,
          maximumAge: lowMaxAge,
        },
      );
    });

    if (lowPos?.coords) {
      return {
        latitude: lowPos.coords.latitude,
        longitude: lowPos.coords.longitude,
        accuracy: Math.round(lowPos.coords.accuracy || 50),
        timestamp: lowPos.timestamp || Date.now(),
        source: "wifi",
      };
    }
  }

  return {
    latitude: 9.0222,
    longitude: 38.7468,
    accuracy: 99999,
    timestamp: Date.now(),
    source: "fallback",
    errorCode: detectedError || "POSITION_UNAVAILABLE",
  };
}

export async function getPreciseLocation(params?: {
  defaultWoreda?: string;
  forceFresh?: boolean;
}): Promise<MeetingLocationInfo> {
  const now = Date.now();
  if (
    !params?.forceFresh &&
    cachedLocation &&
    now - cacheTimestamp < CACHE_TTL_MS
  ) {
    return cachedLocation;
  }

  const coords = await getBrowserCoordinates({ allowLowAccuracyFallback: true });
  const gridKey = `${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`;

  let subcity = "አዲስ አበባ";
  let woreda = params?.defaultWoreda || "";
  let kebele = "";
  let city = "አዲስ አበባ";

  const cachedGrid = geocodeGridCache.get(gridKey);
  if (cachedGrid) {
    subcity = cachedGrid.subcity || subcity;
    woreda = cachedGrid.woreda || woreda;
    kebele = cachedGrid.kebele || kebele;
    city = cachedGrid.city || city;
  } else if (coords.source !== "fallback") {
    try {
      const { data } = await supabase.functions.invoke("resolve-location", {
        body: { latitude: coords.latitude, longitude: coords.longitude },
      });
      if (data) {
        if (data.subCity) subcity = mapSubcityAmharic(data.subCity);
        if (data.woreda) woreda = String(data.woreda);
        if (data.kebele) kebele = String(data.kebele);
        if (data.city && !String(data.city).toLowerCase().includes("addis")) {
          city = String(data.city);
        }
        geocodeGridCache.set(gridKey, { subcity, woreda, kebele, city });
      }
    } catch {
      // Fallback cleanly without hammering external public APIs from 50k browsers
    }
  }

  const parts = [city];
  if (subcity && subcity !== city) parts.push(subcity);
  if (woreda && woreda !== "0") parts.push(woreda);

  const fullAmharicAddress = parts.join("፣ ");
  const info: MeetingLocationInfo = {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    city,
    subcity,
    woreda,
    kebele,
    village: "",
    specificArea: woreda,
    fullAmharicAddress,
    locationName: fullAmharicAddress,
    timestamp: new Date(coords.timestamp).toISOString(),
    timestampEpoch: coords.timestamp,
    source: coords.source,
  };

  cachedLocation = info;
  cacheTimestamp = Date.now();
  return info;
}
