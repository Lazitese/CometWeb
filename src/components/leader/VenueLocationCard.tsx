import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle,
  Compass,
  Lock,
  LockOpen,
  PaperPlaneTilt,
  Warning,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import {
  DEFAULT_VENUE_RADIUS_METERS,
  MAX_REGISTER_GPS_ACCURACY_METERS,
  getBrowserCoordinates,
} from "@/lib/geo";
import { LeaderService } from "@/services/leaderService";

/**
 * Lets the active Family Leader register the permanent meeting venue coordinates
 * once (without requiring a location name) and submit Admin-reviewed change requests.
 */
export function VenueLocationCard() {
  const { currentGroup, refreshProfile } = useAuth();
  const { locale } = useI18n();
  const queryClient = useQueryClient();
  const isAm = locale === "am";

  const [capturing, setCapturing] = useState(false);
  const [showChangeForm, setShowChangeForm] = useState(false);
  const [reason, setReason] = useState("");

  const groupId = currentGroup?.id || "";

  const { data: latestRequest, refetch: refetchReq } = useQuery({
    queryKey: ["leader-location-request", groupId],
    enabled: Boolean(groupId),
    queryFn: () => LeaderService.getLatestLocationChangeRequest(groupId),
  });

  if (!currentGroup) return null;

  const isRegistered =
    currentGroup.registered_latitude != null &&
    currentGroup.registered_longitude != null;
  const isLocked = currentGroup.location_locked !== false && isRegistered;
  const radiusMeters =
    currentGroup.registered_radius_meters || DEFAULT_VENUE_RADIUS_METERS;
  const hasPendingReq = latestRequest?.status === "PENDING";

  const captureStrictVenueCoordinates = async () => {
    const coords = await getBrowserCoordinates({
      allowLowAccuracyFallback: false,
    });
    if (coords.source === "fallback") {
      throw new Error(
        isAm
          ? "ትክክለኛ የስልክ ጂፒኤስ አልተገኘም። እባክዎ የቦታ ፈቃድ አብርተው ከመሰብሰቢያ ቦታው በር አካባቢ ይሞክሩ።"
          : "Accurate GPS signal unavailable. Enable location services near the meeting entrance and try again.",
      );
    }
    if (coords.accuracy > MAX_REGISTER_GPS_ACCURACY_METERS) {
      throw new Error(
        isAm
          ? `የጂፒኤስ ትክክለኛነት (±${coords.accuracy}m) ዝቅተኛ ነው። እባክዎ በቂ ሲግናል ባለበት በር አካባቢ ሆነው እንደገና ይሞክሩ።`
          : `GPS accuracy (±${coords.accuracy}m) is too coarse (max ${MAX_REGISTER_GPS_ACCURACY_METERS}m). Step near the entrance and retry.`,
      );
    }
    return coords;
  };

  const handleRegisterLocation = async () => {
    setCapturing(true);
    try {
      const coords = await captureStrictVenueCoordinates();
      const res = await LeaderService.registerGroupLocation({
        groupId: currentGroup.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      });
      if (!res.success) {
        toast.error(res.error || "Failed to register venue location");
        return;
      }
      toast.success(
        isAm
          ? `ቋሚ የስብሰባ ቦታ ተመዝግቧል (±${coords.accuracy}m)።`
          : `Permanent meeting location registered (±${coords.accuracy}m).`,
      );
      await refreshProfile();
      await Promise.all([
        refetchReq(),
        queryClient.invalidateQueries({ queryKey: ["leader-dashboard", groupId] }),
      ]);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to capture GPS location",
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setCapturing(true);
    try {
      const coords = await captureStrictVenueCoordinates();
      const res = await LeaderService.requestLocationChange({
        groupId: currentGroup.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        reason,
      });
      if (!res.success) {
        toast.error(res.error || "Failed to submit change request");
        return;
      }
      toast.success(
        isAm
          ? "የቦታ ለውጥ ጥያቄ ለዋና አስተዳዳሪ ተልኳል!"
          : "Location change request sent to Super Admin!",
      );
      setReason("");
      setShowChangeForm(false);
      await refetchReq();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to capture new GPS coordinates",
      );
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-5 space-y-3.5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isRegistered
                ? isLocked
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-[#B87D0B] border border-amber-200"
                : "bg-[#E8F4FC] text-[#0077BE] border border-[#0077BE]/15"
            }`}
          >
            <Compass size={19} weight="bold" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-medium text-slate-900 font-heading">
              {isAm ? "ቋሚ የስብሰባ ቦታ" : "Registered Meeting Spot"}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              {!isRegistered
                ? isAm
                  ? "ስብሰባ የሚካሄድበት ቋሚ ቦታ ላይ ሆነው አንድ ጊዜ ይመዝግቡ (የቦታ ስም አያስፈልግም)"
                  : "Register GPS once while standing at your regular meeting place"
                : isLocked
                  ? isAm
                    ? `የተቆለፈ ቋሚ ቦታ · ${radiusMeters}ሜ ክልል ይፈቀዳል`
                    : `Locked venue · verified within ${radiusMeters}m`
                  : isAm
                    ? "አስተዳዳሪ የቦታ ለውጥ ፈቅዷል — አዲሱን ቦታ ይመዝግቡ"
                    : "Admin unlocked venue update — register new spot"}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
            isRegistered
              ? isLocked
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                : "bg-amber-50 text-[#B87D0B] border border-amber-200"
              : "bg-amber-50 text-[#B87D0B] border border-amber-200"
          }`}
        >
          {isRegistered ? (
            isLocked ? (
              <>
                <Lock size={12} weight="bold" />
                <span>{isAm ? "ተመዝግቧል" : "Locked"}</span>
              </>
            ) : (
              <>
                <LockOpen size={12} weight="bold" />
                <span>{isAm ? "ክፍት" : "Unlocked"}</span>
              </>
            )
          ) : (
            <>
              <Warning size={12} weight="fill" />
              <span>{isAm ? "አልተመዘገበም" : "Not set"}</span>
            </>
          )}
        </span>
      </div>

      {isRegistered && (
        <div className="rounded-xl bg-[#F5F8FC] border border-slate-900/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">
            {isAm ? "የተመዘገበ ኮርዲኔት" : "Coordinates"}
          </span>
          <span className="font-mono text-slate-900 font-medium tabular-nums">
            {Number(currentGroup.registered_latitude).toFixed(5)},{" "}
            {Number(currentGroup.registered_longitude).toFixed(5)}
          </span>
        </div>
      )}

      {latestRequest && (
        <div
          className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-start justify-between gap-2 ${
            latestRequest.status === "PENDING"
              ? "bg-amber-50/80 border-amber-200 text-amber-900"
              : latestRequest.status === "APPROVED"
                ? "bg-emerald-50/75 border-emerald-200 text-emerald-900"
                : "bg-slate-50 border-slate-200 text-slate-700"
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="font-medium">
              {latestRequest.status === "PENDING"
                ? isAm
                  ? "የቦታ ለውጥ ጥያቄ ለዋና አስተዳዳሪ ተልኳል (በመጠባበቅ ላይ)"
                  : "Location change request pending Super Admin approval"
                : latestRequest.status === "APPROVED"
                  ? isAm
                    ? "የቦታ ለውጥ ጥያቄ ጸድቋል"
                    : "Last change request approved"
                  : isAm
                    ? "የቀደመው ጥያቄ አልተፈቀደም"
                    : "Last change request rejected"}
            </div>
            <div className="text-[11px] opacity-80 font-mono tabular-nums">
              {Number(latestRequest.requested_latitude).toFixed(5)},{" "}
              {Number(latestRequest.requested_longitude).toFixed(5)}
              {latestRequest.review_notes ? ` · ${latestRequest.review_notes}` : ""}
            </div>
          </div>
          {latestRequest.status === "APPROVED" && (
            <CheckCircle size={16} weight="fill" className="text-emerald-700 shrink-0" />
          )}
        </div>
      )}

      {/* Action Buttons */}
      {(!isRegistered || !isLocked) ? (
        <button
          type="button"
          onClick={handleRegisterLocation}
          disabled={capturing}
          className="w-full h-10 px-4 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {capturing ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <Compass size={16} weight="bold" />
              <span>
                {!isRegistered
                  ? isAm
                    ? "ቋሚ ቦታውን አሁን መዝግብ"
                    : "Register Venue Location Now"
                  : isAm
                    ? "አዲሱን ቦታ መዝግብ"
                    : "Register Updated Venue"}
              </span>
            </>
          )}
        </button>
      ) : !hasPendingReq ? (
        showChangeForm ? (
          <form onSubmit={handleSubmitChangeRequest} className="space-y-2.5 pt-1">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isAm
                  ? "የቦታ ለውጥ ምክንያት (አማራጭ)"
                  : "Reason for location change (optional)"
              }
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F8FC] focus:bg-white focus:border-[#0077BE] text-xs outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowChangeForm(false)}
                disabled={capturing}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
              >
                {isAm ? "ሰርዝ" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={capturing}
                className="h-9 px-3 rounded-lg bg-[#005894] hover:bg-[#004A7A] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {capturing ? (
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <PaperPlaneTilt size={14} weight="fill" />
                    <span>{isAm ? "ከአዲሱ ቦታ ላክ" : "Send Request"}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowChangeForm(true)}
            className="w-full h-9 px-3.5 rounded-xl border border-slate-900/12 bg-[#F5F8FC] hover:bg-[#E8F4FC] text-[#005894] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <PaperPlaneTilt size={14} weight="bold" />
            <span>
              {isAm
                ? "የስብሰባ ቦታ ለውጥ ጠይቅ (Request Location Change)"
                : "Request Venue Location Change"}
            </span>
          </button>
        )
      ) : null}
    </div>
  );
}
