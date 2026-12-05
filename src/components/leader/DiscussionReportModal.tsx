import {
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
  useEffect,
  useState,
} from "react";
import {
  Camera,
  CheckCircle,
  Compass,
  FloppyDisk,
  Microphone,
  SealCheck,
  ShieldCheck,
  UsersThree,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { LiveCrowdProofResult } from "@/services/leaderService";
import {
  DiscussionReportService,
  type DiscussionReportRecord,
  type DiscussionTopic,
} from "@/services/reportService";
import {
  evaluateLocationAgainstVenue,
  formatElapsedDuration,
  getBrowserCoordinates,
  type VenueDistanceEvaluation,
} from "@/lib/geo";
import { appendVoiceTranscript } from "@/lib/speech";
import {
  formatEthiopianDate,
  formatEthiopianYear,
} from "@/lib/ethiopianDate";
import {
  useAmharicDictation,
  VoiceFieldLabel,
} from "@/components/common/AmharicVoiceMic";
import { MeetingElapsedTimer } from "@/components/leader/MeetingElapsedTimer";

export interface DiscussionReportInitialData {
  groupId: string;
  groupName: string;
  woreda?: string;
  meetingId?: string;
  meetingTitle?: string;
  meetingAgenda?: string;
  topicId?: string;
  meetingStartedAt?: string | null;
  registeredLat?: number | null;
  registeredLon?: number | null;
  registeredRadiusMeters?: number | null;
  startLatitude?: number | null;
  startLongitude?: number | null;
  startDistanceMeters?: number | null;
  startLocationStatus?: string | null;
  leaderName: string;
  totalMembers: number;
  verifiedCount: number;
  absentCount: number;
  liveProof?: LiveCrowdProofResult | null;
  existingReport?: DiscussionReportRecord | null;
}

interface DiscussionReportModalProps {
  open: boolean;
  initialData: DiscussionReportInitialData | null;
  onClose: () => void;
  onSubmitted?: (report: DiscussionReportRecord) => void;
}

export function DiscussionReportModal({
  open,
  initialData,
  onClose,
  onSubmitted,
}: DiscussionReportModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submittedReport, setSubmittedReport] =
    useState<DiscussionReportRecord | null>(null);
  const {
    activeField: voiceActiveField,
    interimText: voiceInterimText,
    isSupported: voiceSupported,
    toggleField: toggleVoiceField,
    stopDictation,
    cancelInterimAndStop,
  } = useAmharicDictation();

  const [submitCoords, setSubmitCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    source: "gps" | "wifi" | "fallback";
  } | null>(null);
  const [submitVenueEval, setSubmitVenueEval] =
    useState<VenueDistanceEvaluation | null>(null);
  const [checkingSubmitLoc, setCheckingSubmitLoc] = useState(false);

  const [topics, setTopics] = useState<DiscussionTopic[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);

  const [subcity] = useState("አቃቂ ቃሊቲ");
  const [branch] = useState("የአቃቂ ቃሊቲ ክ/ከተማ ብልጽግና ፓርቲ ሴቶች ክንፍ ቅ/ፅ/ቤት");
  const [year] = useState(() => formatEthiopianYear(new Date()));
  const [institutionName, setInstitutionName] = useState("");
  const [agendaTopic, setAgendaTopic] = useState("");
  const [introduction, setIntroduction] = useState("");

  const [membersFemaleCount, setMembersFemaleCount] = useState(0);
  const [discussedFemaleCount, setDiscussedFemaleCount] = useState(0);
  const [notDiscussedFemaleCount, setNotDiscussedFemaleCount] = useState(0);

  const [mainIdeasStrengths, setMainIdeasStrengths] = useState("");
  const [mainIdeasWeaknesses, setMainIdeasWeaknesses] = useState("");
  const [questionsRaised, setQuestionsRaised] = useState("");
  const [conclusionAgreements, setConclusionAgreements] = useState("");
  const [dissentingOpinions, setDissentingOpinions] = useState("");
  const [trendPositive, setTrendPositive] = useState("");
  const [trendNegative, setTrendNegative] = useState("");
  const [summary, setSummary] = useState("");

  const [preparedBy, setPreparedBy] = useState("");
  const [responsibilityRole] = useState("የቤተሰብ ሰብሳቢ");
  const [reportDate, setReportDate] = useState(
    new Date().toISOString().split("T")[0],
  );

  useEffect(() => {
    if (!open) {
      stopDictation();
      return;
    }
    if (!initialData) return;

    setSubmittedReport(initialData.existingReport || null);
    setInstitutionName(initialData.woreda || initialData.groupName || "");
    setAgendaTopic(
      initialData.meetingTitle ||
        initialData.meetingAgenda ||
        "የሴቶች ሁለንተናዊ ተጠቃሚነት እና የኢኮኖሚ አቅም ግንባታ ውይይት",
    );
    setPreparedBy(initialData.leaderName || "የቤተሰብ ሰብሳቢ");
    setReportDate(new Date().toISOString().split("T")[0]);

    const total = initialData.totalMembers || 0;
    const verified = initialData.verifiedCount || 0;
    setMembersFemaleCount(total);
    setDiscussedFemaleCount(verified);
    setNotDiscussedFemaleCount(Math.max(0, total - verified));

    if (!initialData.existingReport) {
      setCheckingSubmitLoc(true);
      getBrowserCoordinates({ allowLowAccuracyFallback: true })
        .then((coords) => {
          setSubmitCoords(coords);
          setSubmitVenueEval(
            evaluateLocationAgainstVenue({
              registeredLat: initialData.registeredLat,
              registeredLon: initialData.registeredLon,
              registeredRadiusMeters: initialData.registeredRadiusMeters,
              actualLat: coords.latitude,
              actualLon: coords.longitude,
              actualAccuracy: coords.accuracy,
              source: coords.source,
            }),
          );
        })
        .finally(() => setCheckingSubmitLoc(false));
    }

    DiscussionReportService.getActiveTopics().then((res) => {
      setTopics(res);
      if (res.length > 0) {
        const matched = res.find(
          (t) =>
            t.id === initialData.topicId ||
            t.title.trim().toLowerCase() ===
              (initialData.meetingTitle || "").trim().toLowerCase(),
        );
        if (matched) {
          setSelectedTopicId(matched.id);
          setAgendaTopic(matched.title);
        } else {
          setSelectedTopicId(initialData.topicId || null);
        }
      } else {
        setSelectedTopicId(initialData.topicId || null);
      }
    });
  }, [open, initialData, stopDictation]);

  if (!open || !initialData) return null;

  const liveProof = initialData.liveProof;

  const resolveVoiceValue = (fieldId: string, committed: string) =>
    voiceActiveField === fieldId && voiceInterimText
      ? appendVoiceTranscript(committed, voiceInterimText)
      : committed;

  const voiceLabelProps = (
    fieldId: string,
    setter: Dispatch<SetStateAction<string>>,
  ) => ({
    isListening: voiceActiveField === fieldId,
    interimText: voiceActiveField === fieldId ? voiceInterimText : undefined,
    disabled: submitting,
    onToggle: () =>
      toggleVoiceField(fieldId, (chunk) =>
        setter((prev) => appendVoiceTranscript(prev, chunk)),
      ),
  });

  const voiceFieldProps = (
    fieldId: string,
    committedValue: string,
    setter: Dispatch<SetStateAction<string>>,
    baseClassName: string,
  ) => {
    const isListening = voiceActiveField === fieldId;
    return {
      value: resolveVoiceValue(fieldId, committedValue),
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (isListening) {
          cancelInterimAndStop();
        }
        setter(e.target.value);
      },
      className: `${baseClassName} ${
        isListening ? "border-[#0077BE] ring-2 ring-[#0077BE]/15" : ""
      }`.trim(),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalAgendaTopic = resolveVoiceValue("agendaTopic", agendaTopic);
    const finalPreparedBy = resolveVoiceValue("preparedBy", preparedBy);
    const finalInstitutionName = resolveVoiceValue(
      "institutionName",
      institutionName,
    );
    const finalIntroduction = resolveVoiceValue("introduction", introduction);
    const finalStrengths = resolveVoiceValue(
      "mainIdeasStrengths",
      mainIdeasStrengths,
    );
    const finalWeaknesses = resolveVoiceValue(
      "mainIdeasWeaknesses",
      mainIdeasWeaknesses,
    );
    const finalQuestions = resolveVoiceValue(
      "questionsRaised",
      questionsRaised,
    );
    const finalConclusions = resolveVoiceValue(
      "conclusionAgreements",
      conclusionAgreements,
    );
    const finalDissenting = resolveVoiceValue(
      "dissentingOpinions",
      dissentingOpinions,
    );
    const finalTrendPositive = resolveVoiceValue(
      "trendPositive",
      trendPositive,
    );
    const finalTrendNegative = resolveVoiceValue(
      "trendNegative",
      trendNegative,
    );
    const finalSummary = resolveVoiceValue("summary", summary);

    stopDictation();
    if (!finalAgendaTopic.trim()) {
      toast.error("እባክዎ የመወያያ አጀንዳ ወይም ርእስ ያስገቡ።");
      return;
    }
    if (!finalPreparedBy.trim()) {
      toast.error("እባክዎ ሪፖርቱን ያዘጋጀዉን አካል ስም ያስገቡ።");
      return;
    }

    setSubmitting(true);
    // Perform live location check right at report submission time
    const freshCoords =
      (await getBrowserCoordinates({ allowLowAccuracyFallback: true })) ||
      submitCoords;
    const freshEval = evaluateLocationAgainstVenue({
      registeredLat: initialData.registeredLat,
      registeredLon: initialData.registeredLon,
      registeredRadiusMeters: initialData.registeredRadiusMeters,
      actualLat: freshCoords?.latitude,
      actualLon: freshCoords?.longitude,
      actualAccuracy: freshCoords?.accuracy,
      source: freshCoords?.source,
    });
    setSubmitCoords(freshCoords);
    setSubmitVenueEval(freshEval);

    const res = await DiscussionReportService.submitReport({
      group_id: initialData.groupId,
      meeting_id: initialData.meetingId || null,
      topic_id: selectedTopicId || null,
      subcity,
      branch,
      year,
      institution_name: finalInstitutionName,
      agenda_topic: finalAgendaTopic,
      introduction: finalIntroduction,
      families_count: 1,
      families_discussed: discussedFemaleCount > 0 ? 1 : 0,
      families_not_discussed: discussedFemaleCount === 0 ? 1 : 0,
      members_male_count: 0,
      members_female_count: membersFemaleCount,
      members_total_count: membersFemaleCount,
      discussed_male_count: 0,
      discussed_female_count: discussedFemaleCount,
      discussed_total_count: discussedFemaleCount,
      not_discussed_male_count: 0,
      not_discussed_female_count: notDiscussedFemaleCount,
      not_discussed_total_count: notDiscussedFemaleCount,
      main_ideas_strengths: finalStrengths,
      main_ideas_weaknesses: finalWeaknesses,
      questions_raised: finalQuestions,
      conclusion_agreements: finalConclusions,
      dissenting_opinions: finalDissenting,
      trend_positive: finalTrendPositive,
      trend_negative: finalTrendNegative,
      summary: finalSummary,
      prepared_by: finalPreparedBy,
      responsibility_role: responsibilityRole,
      signature: liveProof
        ? `PIN_VERIFIED_CROWD_${liveProof.matchStatus}`
        : "PIN_VERIFIED",
      report_date: reportDate,
      status: "SUBMITTED",
      live_verification_photo_url: liveProof?.photoUrl || null,
      detected_headcount: liveProof?.detectedCount ?? null,
      recorded_attendance_count:
        liveProof?.recordedAttendanceCount ?? discussedFemaleCount,
      headcount_difference: liveProof?.difference ?? null,
      headcount_match_status: liveProof?.matchStatus ?? "NOT_CAPTURED",
      headcount_captured_at: liveProof?.capturedAt ?? null,
      headcount_metadata: liveProof?.metadata ?? null,
      meeting_started_at: initialData.meetingStartedAt ?? null,
      registered_latitude: initialData.registeredLat ?? null,
      registered_longitude: initialData.registeredLon ?? null,
      registered_radius_meters: initialData.registeredRadiusMeters ?? null,
      start_latitude: initialData.startLatitude ?? null,
      start_longitude: initialData.startLongitude ?? null,
      start_distance_meters: initialData.startDistanceMeters ?? null,
      start_location_status: initialData.startLocationStatus ?? null,
      submit_latitude:
        freshCoords && freshCoords.source !== "fallback"
          ? freshCoords.latitude
          : null,
      submit_longitude:
        freshCoords && freshCoords.source !== "fallback"
          ? freshCoords.longitude
          : null,
      submit_accuracy: freshCoords?.accuracy ?? null,
      submit_location_source: freshCoords?.source,
      submit_distance_meters: freshEval.distanceMeters,
      submit_location_status: freshEval.status,
    });
    setSubmitting(false);

    if (res.error) {
      toast.error(res.error);
      return;
    }
    if (res.data) {
      if (freshEval.status === "OUT_OF_RANGE") {
        toast.warning(
          `ሪፖርቱ ተልኳል — ነገር ግን ከተመዘገበው ቦታ (${freshEval.distanceMeters}ሜ) ስለሚርቅ ለአስተዳዳሪ Flag ተደርጓል።`,
        );
      } else {
        toast.success("ሪፖርቱ በተሳካ ሁኔታ ተልኮ የስብሰባ ሰዓት ተመዝግቧል!");
      }
      setSubmittedReport(res.data);
      onSubmitted?.(res.data);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#005894]/55 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise">
        <div className="bg-[#005894] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h3 className="text-base sm:text-lg font-medium font-heading truncate">
              የቤተሰብ ውይይት ሪፖርት ማቅረቢያ ቢጋር
            </h3>
            {!submittedReport && initialData.meetingStartedAt && (
              <MeetingElapsedTimer
                startedAt={initialData.meetingStartedAt}
                className="px-2.5 py-1 rounded-lg bg-white/15 border border-white/20 text-xs text-white"
              />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {submittedReport ? (
            <div className="max-w-lg mx-auto py-6 text-center space-y-5 pb-safe sm:pb-6">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-700">
                <SealCheck size={36} weight="fill" />
              </div>
              <h4 className="text-xl font-semibold text-[#005894] font-heading">
                ሪፖርቱ በተሳካ ሁኔታ ተረክቧል
              </h4>
              <p className="text-xs sm:text-sm text-slate-600">
                የውይይት ሪፖርቱ፣ የስብሰባው ቆይታ ሰዓት እና የቦታ ማረጋገጫው ወደ አስተዳዳሪው ቋት ገብቷል።
              </p>

              <div className="bg-slate-50 rounded-xl border border-slate-200/90 p-4 text-left space-y-2 text-xs tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">የመወያያ ርእስ</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {submittedReport.agenda_topic}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">የሪፖርቱ ቀን</span>
                  <span className="font-semibold text-slate-900">
                    {formatEthiopianDate(submittedReport.report_date, {
                      lang: "am",
                      includeEra: true,
                    })}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">የተወያዩ አባላት</span>
                  <span className="font-semibold text-emerald-700">
                    {submittedReport.discussed_female_count} /{" "}
                    {submittedReport.members_female_count}
                  </span>
                </div>
                {submittedReport.duration_seconds != null && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">ጠቅላላ የስብሰባ ቆይታ</span>
                    <span className="font-mono font-semibold text-[#005894]">
                      {formatElapsedDuration(submittedReport.duration_seconds)}
                    </span>
                  </div>
                )}
                {submittedReport.location_flag_status && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">የቦታ ማረጋገጫ (መጀመሪያ & መጨረሻ)</span>
                    <span
                      className={`font-semibold ${
                        submittedReport.location_flag_status === "VERIFIED"
                          ? "text-emerald-700"
                          : "text-[#B87D0B]"
                      }`}
                    >
                      {submittedReport.location_flag_status === "VERIFIED"
                        ? "ተረጋግጧል"
                        : submittedReport.location_flag_status === "OUT_OF_RANGE"
                          ? "ከክልል ውጪ (Flagged)"
                          : "ጂፒኤስ/ቦታ አልተሟላም"}
                    </span>
                  </div>
                )}
                {submittedReport.detected_headcount != null && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">የቀጥታ ካሜራ የፊት ቆጠራ</span>
                    <span className="font-semibold text-[#005894]">
                      {submittedReport.detected_headcount} (
                      {submittedReport.headcount_match_status === "MATCHED"
                        ? "ተዛምዷል ±2"
                        : "ልዩነት ተመዝግቧል"}
                      )
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <CheckCircle size={17} weight="bold" />
                <span>ተጠናቋል (ዝጋ)</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5 pb-safe sm:pb-0">
              {/* Dual Venue Distance Check Strip */}
              <div
                className={`rounded-xl p-3.5 border flex items-start gap-3 text-xs ${
                  checkingSubmitLoc
                    ? "bg-slate-50 border-slate-200 text-slate-700"
                    : submitVenueEval?.status === "VERIFIED"
                      ? "bg-emerald-50/75 border-emerald-200 text-emerald-900"
                      : "bg-amber-50/85 border-amber-200 text-amber-950"
                }`}
              >
                <Compass size={19} weight="bold" className="shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1 tabular-nums">
                  <div className="font-semibold">
                    የሪፖርት መላኪያ የቦታ ማረጋገጫ (ሁለተኛ ፍተሻ)
                  </div>
                  <div className="text-[11px] leading-snug">
                    {checkingSubmitLoc
                      ? "አሁን ያሉበትን ርቀት ከተመዘገበው ቦታ ጋር በማመሳከር ላይ..."
                      : submitVenueEval?.status === "VERIFIED"
                        ? `ቦታው ተረጋግጧል (${submitVenueEval.distanceMeters}ሜ / ${submitVenueEval.radiusMeters}ሜ ክልል ውስጥ)`
                        : submitVenueEval?.status === "OUT_OF_RANGE"
                          ? `ማስጠንቀቂያ፦ ከተመዘገበው ቦታ ${submitVenueEval.distanceMeters}ሜ ርቀዋል — ሪፖርቱ በFlag ይላካል`
                          : submitVenueEval?.status === "UNREGISTERED"
                            ? "ቋሚ ቦታ አልተመዘገበም (Flagged)"
                            : "ትክክለኛ ጂፒኤስ አልተገኘም (Flagged)"}
                  </div>
                </div>
              </div>

              <div className="rounded-xl px-3.5 py-2.5 border border-[#0077BE]/20 bg-[#E8F4FC]/60 text-[#005894] flex items-center gap-2.5 text-xs">
                <Microphone size={16} weight="fill" className="shrink-0" />
                <span className="leading-snug">
                  {voiceSupported
                    ? "በሁሉም የሪፖርት መስኮች አጠገብ ያለውን (በድምፅ) ቁልፍ በመጫን በአማርኛ ድምፅ ወደ ጽሑፍ በቀጥታ መጻፍ ይችላሉ።"
                    : "በዚህ ብራውዘር ላይ የአማርኛ ድምፅ መለያ (Chrome / Edge) ስለሌለ በጽሑፍ ያስገቡ።"}
                </span>
              </div>

              {/* Attached Live Crowd Proof */}
              {liveProof && (
                <div
                  className={`rounded-xl p-4 border flex flex-col sm:flex-row items-center gap-4 ${
                    liveProof.matchStatus === "MATCHED"
                      ? "bg-emerald-50/70 border-emerald-200"
                      : "bg-[#FEF8EC] border-amber-200"
                  }`}
                >
                  <img
                    src={liveProof.photoUrl}
                    alt="Live camera verification"
                    className="w-full sm:w-36 h-24 object-cover rounded-lg border border-white shrink-0"
                  />
                  <div className="flex-1 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-[#005894]">
                      <Camera size={16} weight="bold" />
                      <span>የቀጥታ ካሜራ ማረጋገጫ ተያይዟል</span>
                    </div>
                    <p className="text-slate-700 tabular-nums">
                      በAI ካሜራ የተቆጠሩ: <b>{liveProof.detectedCount}</b> •
                      በመገኘት የተመዘገቡ:{" "}
                      <b>{liveProof.recordedAttendanceCount}</b>
                    </p>
                    <div className="inline-flex items-center gap-1 font-semibold">
                      {liveProof.matchStatus === "MATCHED" ? (
                        <span className="text-emerald-700 inline-flex items-center gap-1">
                          <ShieldCheck size={14} weight="fill" />
                          ተዛምዷል (±2 ክልል ውስጥ)
                        </span>
                      ) : (
                        <span className="text-[#B87D0B] inline-flex items-center gap-1">
                          <Warning size={14} weight="fill" />
                          ከ±2 በላይ ልዩነት (ለአስተዳዳሪው በማስጠንቀቂያ ይላካል)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 1. Administrative Info */}
              <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/90 space-y-3">
                <h4 className="text-sm font-semibold text-[#005894]">
                  1. አጠቃላይ መረጃ
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      ክፍለ ከተማ
                    </label>
                    <input
                      value={subcity}
                      readOnly
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-100 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      የበጀት ዓመት
                    </label>
                    <input
                      value={year}
                      readOnly
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-100 text-xs"
                    />
                  </div>
                  <div>
                    <VoiceFieldLabel
                      label="ተቋም / ወረዳ"
                      {...voiceLabelProps("institutionName", setInstitutionName)}
                    />
                    <input
                      {...voiceFieldProps(
                        "institutionName",
                        institutionName,
                        setInstitutionName,
                        "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                </div>
              </div>

              {/* 2. Topic & Introduction */}
              <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/90 space-y-3">
                <h4 className="text-sm font-semibold text-[#005894]">
                  2. የመወያያ አጀንዳ እና መግቢያ
                </h4>
                {topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {topics.slice(0, 4).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTopicId(t.id);
                          setAgendaTopic(t.title);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          selectedTopicId === t.id
                            ? "bg-[#005894] text-white border-[#005894]"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
                <div>
                  <VoiceFieldLabel
                    label="የመወያያ አጀንዳ / ርእስ *"
                    {...voiceLabelProps("agendaTopic", setAgendaTopic)}
                  />
                  <input
                    required
                    {...voiceFieldProps(
                      "agendaTopic",
                      agendaTopic,
                      setAgendaTopic,
                      "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold outline-none focus:border-[#005894]",
                    )}
                  />
                </div>
                <div>
                  <VoiceFieldLabel
                    label="መግቢያ"
                    {...voiceLabelProps("introduction", setIntroduction)}
                  />
                  <textarea
                    rows={2}
                    {...voiceFieldProps(
                      "introduction",
                      introduction,
                      setIntroduction,
                      "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                    )}
                  />
                </div>
              </div>

              {/* 3. Participation Matrix */}
              <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/90 space-y-3">
                <div className="flex items-center gap-2">
                  <UsersThree size={17} color="#059669" weight="bold" />
                  <h4 className="text-sm font-semibold text-[#005894]">
                    3. የተሳታፊዎች ማትሪክስ
                  </h4>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-xs text-center tabular-nums">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="p-2.5 text-left">የተሳትፎ ዘርፍ</th>
                        <th className="p-2.5">ሴት</th>
                        <th className="p-2.5">ወንድ</th>
                        <th className="p-2.5">ድምር</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="p-2.5 text-left font-medium">
                          የቤተሰቡ አባላት ብዛት
                        </td>
                        <td className="p-2.5">{membersFemaleCount}</td>
                        <td className="p-2.5">0</td>
                        <td className="p-2.5 font-semibold">{membersFemaleCount}</td>
                      </tr>
                      <tr className="bg-emerald-50/60 text-emerald-900">
                        <td className="p-2.5 text-left font-semibold">
                          የተወያዩ (ተገኝተው የተረጋገጡ)
                        </td>
                        <td className="p-2.5 font-semibold">
                          {discussedFemaleCount}
                        </td>
                        <td className="p-2.5">0</td>
                        <td className="p-2.5 font-semibold">
                          {discussedFemaleCount}
                        </td>
                      </tr>
                      <tr className="bg-red-50/60 text-red-900">
                        <td className="p-2.5 text-left font-semibold">
                          ያልተወያዩ (ያልተገኙ/የቀሩ)
                        </td>
                        <td className="p-2.5 font-semibold">
                          {notDiscussedFemaleCount}
                        </td>
                        <td className="p-2.5">0</td>
                        <td className="p-2.5 font-semibold">
                          {notDiscussedFemaleCount}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 4. Qualitative Sections */}
              <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/90 space-y-3">
                <h4 className="text-sm font-semibold text-[#005894]">
                  4. በውይይቱ የተነሱ ዋና ዋና ነጥቦች
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <VoiceFieldLabel
                      label="ጥንካሬ *"
                      {...voiceLabelProps(
                        "mainIdeasStrengths",
                        setMainIdeasStrengths,
                      )}
                    />
                    <textarea
                      required
                      rows={3}
                      {...voiceFieldProps(
                        "mainIdeasStrengths",
                        mainIdeasStrengths,
                        setMainIdeasStrengths,
                        "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                  <div>
                    <VoiceFieldLabel
                      label="በአሉታ / ድክመት *"
                      {...voiceLabelProps(
                        "mainIdeasWeaknesses",
                        setMainIdeasWeaknesses,
                      )}
                    />
                    <textarea
                      required
                      rows={3}
                      {...voiceFieldProps(
                        "mainIdeasWeaknesses",
                        mainIdeasWeaknesses,
                        setMainIdeasWeaknesses,
                        "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                  <div>
                    <VoiceFieldLabel
                      label="በውይይቱ የተነሱ ጥያቄዎች *"
                      {...voiceLabelProps("questionsRaised", setQuestionsRaised)}
                    />
                    <textarea
                      required
                      rows={3}
                      {...voiceFieldProps(
                        "questionsRaised",
                        questionsRaised,
                        setQuestionsRaised,
                        "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                  <div>
                    <VoiceFieldLabel
                      label="የሀሳብ ድምዳሜ / የተደረሱ ውሳኔዎች *"
                      {...voiceLabelProps(
                        "conclusionAgreements",
                        setConclusionAgreements,
                      )}
                    />
                    <textarea
                      required
                      rows={3}
                      {...voiceFieldProps(
                        "conclusionAgreements",
                        conclusionAgreements,
                        setConclusionAgreements,
                        "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                  <div>
                    <VoiceFieldLabel
                      label="ልዩነት ሀሳቦች (ካሉ)"
                      {...voiceLabelProps(
                        "dissentingOpinions",
                        setDissentingOpinions,
                      )}
                    />
                    <input
                      {...voiceFieldProps(
                        "dissentingOpinions",
                        dissentingOpinions,
                        setDissentingOpinions,
                        "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <VoiceFieldLabel
                        label="አዝማሚያ (አዎንታ)"
                        {...voiceLabelProps("trendPositive", setTrendPositive)}
                      />
                      <input
                        {...voiceFieldProps(
                          "trendPositive",
                          trendPositive,
                          setTrendPositive,
                          "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                        )}
                      />
                    </div>
                    <div>
                      <VoiceFieldLabel
                        label="አዝማሚያ (አሉታ)"
                        {...voiceLabelProps("trendNegative", setTrendNegative)}
                      />
                      <input
                        {...voiceFieldProps(
                          "trendNegative",
                          trendNegative,
                          setTrendNegative,
                          "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                        )}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <VoiceFieldLabel
                    label="አጠቃላይ ማጠቃለያ"
                    {...voiceLabelProps("summary", setSummary)}
                  />
                  <textarea
                    rows={2}
                    {...voiceFieldProps(
                      "summary",
                      summary,
                      setSummary,
                      "w-full p-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                    )}
                  />
                </div>
              </div>

              {/* 5. Sign-off */}
              <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/90 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <VoiceFieldLabel
                    label="ሪፖርቱን ያዘጋጀዉ አካል *"
                    {...voiceLabelProps("preparedBy", setPreparedBy)}
                  />
                  <input
                    required
                    {...voiceFieldProps(
                      "preparedBy",
                      preparedBy,
                      setPreparedBy,
                      "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005894]",
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    ኃላፊነት
                  </label>
                  <input
                    value={responsibilityRole}
                    readOnly
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-100 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1 pb-safe sm:pb-0">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 h-11 px-5 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {submitting ? (
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <FloppyDisk size={17} weight="bold" />
                      <span>ሪፖርቱን አስረክብ</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="h-11 px-6 rounded-lg border border-slate-900/12 bg-white text-slate-700 font-medium text-sm hover:bg-[#F5F7FA] transition-colors"
                >
                  ይቆይ (ዝጋ)
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
