import { useCallback, useEffect, useState } from "react";
import {
  ArrowsClockwise,
  CaretRight,
  CheckCircle,
  Compass,
  Play,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { LeaderService, type LeaderMeeting } from "@/services/leaderService";
import type { DiscussionTopic } from "@/services/reportService";
import {
  evaluateLocationAgainstVenue,
  getBrowserCoordinates,
  type GeoErrorCode,
  type VenueDistanceEvaluation,
} from "@/lib/geo";
import {
  AttachmentFileIcon,
  TopicDocumentModal,
} from "@/components/leader/TopicDocumentModal";

interface StartMeetingModalProps {
  open: boolean;
  topic?: DiscussionTopic | null;
  draftMeeting?: LeaderMeeting | null;
  allowCustom?: boolean;
  onClose: () => void;
  onStarted: () => void;
}

interface CapturedCoords {
  latitude: number;
  longitude: number;
  accuracy: number;
  source: "gps" | "wifi" | "fallback";
  errorCode?: GeoErrorCode;
}

export function StartMeetingModal({
  open,
  topic,
  draftMeeting,
  allowCustom = false,
  onClose,
  onStarted,
}: StartMeetingModalProps) {
  const { currentGroup, member, refreshProfile } = useAuth();
  const { locale } = useI18n();
  const [coords, setCoords] = useState<CapturedCoords | null>(null);
  const [venueEval, setVenueEval] = useState<VenueDistanceEvaluation | null>(
    null,
  );
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [starting, setStarting] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customAgenda, setCustomAgenda] = useState("");
  const [customType, setCustomType] = useState<"SCHEDULED" | "EXTRA">(
    "SCHEDULED",
  );

  const isAm = locale === "am";
  const isCustomMode = Boolean(allowCustom && !draftMeeting && !topic);
  const activeItem = draftMeeting || topic || (isCustomMode ? true : null);
  const activeItemKey = draftMeeting?.id || topic?.id || (isCustomMode ? "custom" : "");
  const groupId = currentGroup?.id || "";

  const detectLocationNow = useCallback(async (forceFresh = false) => {
    setDetectingLoc(true);
    try {
      const c = await getBrowserCoordinates({
        allowLowAccuracyFallback: true,
        forceFresh,
      });
      setCoords(c);
    } finally {
      setDetectingLoc(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !currentGroup) return;
    if (isCustomMode) {
      setCustomTitle(
        `${currentGroup.name} - ${isAm ? "ሳምንታዊ መደበኛ ስብሰባ" : "Family Session"}`,
      );
      setCustomAgenda("");
      setCustomType("SCHEDULED");
    }
  }, [open, isCustomMode, currentGroup?.name, isAm]);

  useEffect(() => {
    if (!open) {
      setCoords(null);
      setVenueEval(null);
      return;
    }
    if (!activeItemKey || !groupId) return;

    if (currentGroup?.registered_latitude == null) {
      void refreshProfile();
    }
    void detectLocationNow(false);
    // Re-run only when modal opens or selected meeting/group identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeItemKey, groupId]);

  useEffect(() => {
    if (!open || !currentGroup || !coords) return;
    setVenueEval(
      evaluateLocationAgainstVenue({
        registeredLat: currentGroup.registered_latitude,
        registeredLon: currentGroup.registered_longitude,
        registeredRadiusMeters: currentGroup.registered_radius_meters,
        actualLat: coords.latitude,
        actualLon: coords.longitude,
        actualAccuracy: coords.accuracy,
        source: coords.source,
      }),
    );
  }, [
    open,
    coords,
    currentGroup,
  ]);

  if (!open || !activeItem) return null;

  const displayTitle = isCustomMode
    ? customTitle
    : draftMeeting?.title || topic?.title || "";
  const displayAgenda = isCustomMode
    ? customAgenda
    : (draftMeeting?.agenda ?? topic?.description ?? "");
  const displayDocUrl = draftMeeting?.document_url ?? topic?.document_url ?? null;
  const displayDocName = draftMeeting?.document_name ?? topic?.document_name ?? null;
  const displayDocMime =
    draftMeeting?.document_mime_type ?? topic?.document_mime_type ?? null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGroup || !member) return;
    if (isCustomMode && !customTitle.trim()) {
      toast.error(isAm ? "እባክዎ የስብሰባ ርዕስ ያስገቡ" : "Meeting title is required");
      return;
    }
    setStarting(true);

    try {
      const hasValidCoords =
        coords && coords.source !== "fallback" && coords.accuracy < 5000;
      const liveCoords = hasValidCoords
        ? coords
        : await getBrowserCoordinates({
            allowLowAccuracyFallback: true,
            forceFresh: true,
          });

      const res = draftMeeting
        ? await LeaderService.activateDraftMeeting({
            meetingId: draftMeeting.id,
            latitude: liveCoords.latitude,
            longitude: liveCoords.longitude,
            accuracy: liveCoords.accuracy,
            source: liveCoords.source,
            registeredLat: currentGroup.registered_latitude,
            registeredLon: currentGroup.registered_longitude,
            registeredRadiusMeters: currentGroup.registered_radius_meters,
          })
        : await LeaderService.startMeeting({
            groupId: currentGroup.id,
            leaderId: member.id,
            title: displayTitle.trim(),
            agenda: displayAgenda.trim() || "የሳምንቱ አጀንዳ እና የመገኘት ማረጋገጫ",
            latitude: liveCoords.latitude,
            longitude: liveCoords.longitude,
            accuracy: liveCoords.accuracy,
            source: liveCoords.source,
            registeredLat: currentGroup.registered_latitude,
            registeredLon: currentGroup.registered_longitude,
            registeredRadiusMeters: currentGroup.registered_radius_meters,
            meetingType: isCustomMode ? customType : "SCHEDULED",
            topicId: topic?.id,
          });

      if (res.error) {
        toast.error(res.error);
      } else if (res.meetingId) {
        if (res.startLocationStatus === "OUT_OF_RANGE") {
          toast.warning(
            isAm
              ? `ስብሰባው ተጀምሯል፤ ነገር ግን ከተመዘገበው ቦታ ${res.startDistanceMeters ?? ""}ሜ ርቀው ስለሆነ ለአስተዳዳሪ Flag ተደርጓል።`
              : `Meeting started, flagged (${res.startDistanceMeters ?? ""}m away from registered venue).`,
          );
        } else if (res.startLocationStatus === "GPS_UNAVAILABLE") {
          toast.warning(
            isAm
              ? "ስብሰባው ተጀምሯል፤ ጂፒኤስ ስላልተገኘ ለአስተዳዳሪ Flag ተደርጓል።"
              : "Meeting started (flagged: GPS unavailable).",
          );
        } else {
          toast.success(
            isAm
              ? "ስብሰባው በተሳካ ሁኔታ ተጀምሯል — የስብሰባ ሰዓት ቆጠራ ጀምሯል!"
              : "Official meeting started — timer running!",
          );
        }
        onStarted();
      }
    } finally {
      setStarting(false);
    }
  };

  const isVerified = venueEval?.status === "VERIFIED";

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Prosperity Royal Blue Header */}
          <div className="bg-[#005894] text-white px-5 py-4 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0086D1] border border-white/20 text-white flex items-center justify-center shrink-0">
                <Play size={18} weight="fill" />
              </div>
              <div>
                <h3 className="text-base font-medium font-heading">
                  {isCustomMode
                    ? isAm
                      ? "አዲስ ስብሰባ ጀምር"
                      : "Start New Session"
                    : isAm
                      ? "ይፋዊ ስብሰባ አስጀምር"
                      : "Start Official Session"}
                </h3>
                <p className="text-xs text-sky-100/80 mt-0.5">
                  {isAm
                    ? "ሰዓቱ ከመጀመሪያ እስከ ሪፖርት መላኪያ ድረስ ይቆጠራል"
                    : "Timer tracks from start until report submission"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <form
            onSubmit={handleConfirm}
            className="p-5 sm:p-6 space-y-4 pb-safe sm:pb-6"
          >
            {isCustomMode ? (
              <div className="bg-[#F5F8FC] border border-slate-900/[0.06] rounded-xl p-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {isAm ? "የስብሰባ ርዕስ *" : "Meeting Title *"}
                  </label>
                  <input
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder={
                      isAm ? "የውይይት አጀንዳ ርዕስ..." : "Session title..."
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-900 outline-none focus:border-[#005894]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {isAm ? "አጀንዳ / ማስታወሻ" : "Agenda Notes"}
                  </label>
                  <textarea
                    rows={2}
                    value={customAgenda}
                    onChange={(e) => setCustomAgenda(e.target.value)}
                    placeholder={
                      isAm
                        ? "ዋና የመወያያ ነጥቦች (አማራጭ)..."
                        : "Key discussion points (optional)..."
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-[#005894]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {isAm ? "የስብሰባ አይነት" : "Session Type"}
                  </label>
                  <select
                    value={customType}
                    onChange={(e) =>
                      setCustomType(e.target.value as "SCHEDULED" | "EXTRA")
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-[#005894]"
                  >
                    <option value="SCHEDULED">
                      {isAm ? "መደበኛ ስብሰባ" : "Regular Scheduled"}
                    </option>
                    <option value="EXTRA">
                      {isAm ? "ልዩ / ተጨማሪ ስብሰባ" : "Extra Session"}
                    </option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="bg-[#F5F8FC] border border-slate-900/[0.06] rounded-xl p-4 space-y-3">
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    {isAm ? "የውይይት ርዕስ" : "Official Topic"}
                  </div>
                  <div className="text-sm font-medium text-slate-900">
                    {displayTitle}
                  </div>
                </div>

                {displayAgenda && (
                  <div>
                    <div className="text-xs text-slate-500 mb-1">
                      {isAm ? "አጀንዳ ነጥቦች" : "Agenda Notes"}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {displayAgenda}
                    </p>
                  </div>
                )}

                {displayDocUrl && (
                  <button
                    type="button"
                    onClick={() => setDocOpen(true)}
                    className="w-full min-w-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#E8F4FC] hover:bg-[#D6ECFA] border border-[#0077BE]/15 text-xs font-medium text-[#005F99] text-left transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1 basis-[160px]">
                      <AttachmentFileIcon
                        documentUrl={displayDocUrl}
                        documentName={displayDocName}
                        size={16}
                        weight="fill"
                        className="shrink-0"
                      />
                      <span className="truncate">
                        {displayDocName ||
                          (isAm ? "የስብሰባው ሰነድ" : "Briefing document")}
                      </span>
                    </span>
                    <span className="shrink-0 underline ml-auto sm:ml-0">
                      {isAm ? "ሰነድ ክፈት" : "View doc"}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Venue Distance Verification Card (no text location name) */}
            <div
              className={`flex items-start gap-3 rounded-xl p-3.5 border ${
                detectingLoc
                  ? "bg-slate-50 border-slate-200"
                  : isVerified
                    ? "bg-emerald-50/75 border-emerald-200"
                    : "bg-amber-50/85 border-amber-200"
              }`}
            >
              <Compass
                size={20}
                className={`shrink-0 mt-0.5 ${
                  detectingLoc
                    ? "text-slate-500"
                    : isVerified
                      ? "text-emerald-700"
                      : "text-[#B87D0B]"
                }`}
                weight="bold"
              />
              <div className="flex-1 min-w-0">
                <div
                  className={`text-xs font-medium ${
                    detectingLoc
                      ? "text-slate-700"
                      : isVerified
                        ? "text-emerald-900"
                        : "text-amber-950"
                  }`}
                >
                  {isAm
                    ? "የተመዘገበ የስብሰባ ቦታ ማረጋገጫ"
                    : "Registered Venue Verification"}
                </div>
                <div
                  className={`text-xs mt-0.5 leading-snug tabular-nums ${
                    detectingLoc
                      ? "text-slate-500"
                      : isVerified
                        ? "text-emerald-800"
                        : "text-amber-900"
                  }`}
                >
                  {detectingLoc
                    ? isAm
                      ? "ከተመዘገበው ቦታ ያለውን ርቀት በማረጋገጥ ላይ..."
                      : "Checking distance to registered venue..."
                    : venueEval?.status === "VERIFIED"
                      ? isAm
                        ? `ቦታው ተረጋግጧል (${venueEval.distanceMeters}ሜ / ${venueEval.radiusMeters}ሜ ክልል ውስጥ)`
                        : `Location verified (${venueEval.distanceMeters}m within ${venueEval.radiusMeters}m)`
                      : venueEval?.status === "OUT_OF_RANGE"
                        ? isAm
                          ? `ማስጠንቀቂያ፦ ከተመዘገበው ቦታ ${venueEval.distanceMeters}ሜ ርቀዋል (${venueEval.radiusMeters}ሜ ይፈቀዳል) — ለአስተዳዳሪ Flag ይሆናል።`
                          : `Outside registered spot (${venueEval.distanceMeters}m vs ${venueEval.radiusMeters}m max) — will be flagged for Admin.`
                        : venueEval?.status === "UNREGISTERED"
                          ? isAm
                            ? "ቋሚ ቦታ ገና አልተመዘገበም (Flagged) — ስብሰባውን መጀመር ይችላሉ፤ ነገር ግን ቋሚ ቦታ መመዝገብ ይመከራል።"
                            : "Venue not registered yet — session will start flagged for Admin."
                          : coords?.errorCode === "PERMISSION_DENIED"
                            ? isAm
                              ? "የቦታ ፈቃድ ተከልክሏል — በብራውዘር ውስጥ Location Allow ያድርጉና 'ቦታ እንደገና አረጋግጥ' ይጫኑ።"
                              : "Location permission denied — allow Location in browser settings and re-verify."
                            : coords &&
                                coords.source !== "fallback" &&
                                coords.accuracy >= 5000
                              ? isAm
                                ? `የመሳሪያው ጂፒኤስ ትክክለኛነት ዝቅተኛ ነው (±${coords.accuracy}ሜ — የኮምፒውተር/Wi-Fi ግምት)። ትክክለኛ ማረጋገጫ ለማግኘት በስልክ ጂፒኤስ ይክፈቱ (ስብሰባው በFlag መጀመር ይቻላል)።`
                                : `Device accuracy is too coarse (±${coords.accuracy}m — desktop/network estimate). Use phone GPS for verified check-in (session can still start flagged).`
                              : isAm
                                ? "የጂፒኤስ ሲግናል አልተገኘም — ከመሰብሰቢያው በር አካባቢ ሆነው 'ቦታ እንደገና አረጋግጥ' ይጫኑ (በFlag መጀመር ይቻላል)።"
                                : "GPS signal unavailable — step near the entrance and tap Verify location again (session can still start flagged)."}
                </div>
                {!detectingLoc && (
                  <button
                    type="button"
                    onClick={() => void detectLocationNow(true)}
                    className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      isVerified
                        ? "bg-white/80 hover:bg-white border-emerald-200 text-emerald-800"
                        : "bg-white/90 hover:bg-white border-amber-300 text-amber-900"
                    }`}
                  >
                    <ArrowsClockwise size={12} weight="bold" />
                    <span>{isAm ? "ቦታ እንደገና አረጋግጥ" : "Verify location again"}</span>
                  </button>
                )}
              </div>
              {detectingLoc ? (
                <span className="w-4 h-4 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin shrink-0 mt-0.5" />
              ) : isVerified ? (
                <CheckCircle
                  size={18}
                  className="text-emerald-700 shrink-0 mt-0.5"
                  weight="fill"
                />
              ) : (
                <Warning
                  size={18}
                  className="text-[#B87D0B] shrink-0 mt-0.5"
                  weight="fill"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={starting || detectingLoc}
              className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] active:scale-[0.985] text-white font-medium text-sm flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 disabled:opacity-50"
            >
              {starting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>
                    {isAm ? "ስብሰባውን አረጋግጥና ጀምር" : "Confirm & Start Session"}
                  </span>
                  <CaretRight size={15} weight="bold" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <TopicDocumentModal
        doc={
          docOpen && displayDocUrl
            ? {
                title: displayTitle,
                documentUrl: displayDocUrl,
                documentName: displayDocName,
                documentMimeType: displayDocMime,
              }
            : null
        }
        onClose={() => setDocOpen(false)}
      />
    </>
  );
}
