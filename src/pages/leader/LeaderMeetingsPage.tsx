import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheck,
  ClockCountdown,
  FilePdf,
  FileText,
  Play,
  Plus,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { resolveMeetingStartTelemetry } from "@/lib/geo";
import {
  formatEthiopianDate,
  formatEthiopianDateTime,
} from "@/lib/ethiopianDate";
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
import {
  LeaderService,
  type LeaderMeeting,
  type LiveCrowdProofResult,
} from "@/services/leaderService";
import {
  DiscussionReportService,
  type DiscussionReportRecord,
  type DiscussionTopic,
} from "@/services/reportService";
import { StartMeetingModal } from "@/components/leader/StartMeetingModal";
import { LiveCrowdCameraModal } from "@/components/leader/LiveCrowdCameraModal";
import {
  DiscussionReportModal,
  type DiscussionReportInitialData,
} from "@/components/leader/DiscussionReportModal";
import {
  TopicDocumentModal,
  type TopicDocumentPreview,
} from "@/components/leader/TopicDocumentModal";
import { MeetingElapsedTimer } from "@/components/leader/MeetingElapsedTimer";

export function LeaderMeetingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, currentGroup, member } = useAuth();
  const { t, locale } = useI18n();

  const [filter, setFilter] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">(
    "UPCOMING",
  );
  const [startTopic, setStartTopic] = useState<DiscussionTopic | null>(null);
  const [startDraftMeeting, setStartDraftMeeting] =
    useState<LeaderMeeting | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<TopicDocumentPreview | null>(
    null,
  );
  const [cameraContext, setCameraContext] = useState<{
    meeting: LeaderMeeting;
    total: number;
    verified: number;
  } | null>(null);

  const [reportInitialData, setReportInitialData] =
    useState<DiscussionReportInitialData | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  const isAm = locale === "am";
  const groupId = currentGroup?.id || "";

  const { data, isLoading } = useQuery({
    queryKey: ["leader-meetings", groupId],
    enabled: Boolean(groupId),
    queryFn: async () => {
      const [meetings, activeTopics, reports] = await Promise.all([
        LeaderService.getGroupMeetings(groupId),
        DiscussionReportService.getActiveTopics(),
        DiscussionReportService.getGroupReports(groupId),
      ]);

      const reportedTopicIds = new Set(
        reports.filter((r) => r.topic_id).map((r) => r.topic_id),
      );
      const pendingTopics = activeTopics.filter(
        (tp) => !reportedTopicIds.has(tp.id),
      );
      const reportedMeetingIds = new Set(
        reports.filter((r) => r.meeting_id).map((r) => r.meeting_id!),
      );

      return {
        meetings,
        pendingTopics,
        allTopics: activeTopics,
        reportedMeetingIds,
      };
    },
  });

  const meetings = data?.meetings || [];
  const pendingTopics = data?.pendingTopics || [];
  const allTopics = data?.allTopics || [];
  const reportedMeetingIds = data?.reportedMeetingIds || new Set<string>();

  const activeMeetings = useMemo(
    () =>
      meetings.filter(
        (m) => m.status === "ACTIVE" || m.status === "CHECKOUT_PENDING",
      ),
    [meetings],
  );

  const completedPendingReport = useMemo(
    () =>
      meetings.filter(
        (m) => m.status === "COMPLETED" && !reportedMeetingIds.has(m.id),
      ),
    [meetings, reportedMeetingIds],
  );

  const draftMeetings = useMemo(
    () => meetings.filter((m) => m.status === "DRAFT"),
    [meetings],
  );

  const upcomingTopics = useMemo(() => {
    const completedTitles = new Set(
      completedPendingReport.map((m) => m.title),
    );
    const activeTitles = new Set(activeMeetings.map((m) => m.title));
    return pendingTopics.filter(
      (tp) => !completedTitles.has(tp.title) && !activeTitles.has(tp.title),
    );
  }, [pendingTopics, completedPendingReport, activeMeetings]);

  const resolveMeetingDoc = (m: LeaderMeeting): TopicDocumentPreview | null => {
    if (m.document_url) {
      return {
        title: m.title,
        documentUrl: m.document_url,
        documentName: m.document_name,
        documentMimeType: m.document_mime_type,
      };
    }
    const matched = allTopics.find(
      (tp) => (m.topic_id && tp.id === m.topic_id) || tp.title === m.title,
    );
    if (matched?.document_url) {
      return {
        title: matched.title,
        documentUrl: matched.document_url,
        documentName: matched.document_name,
        documentMimeType: matched.document_mime_type,
      };
    }
    return null;
  };

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["leader-meetings", groupId] });

  const handleStartTopic = (topic: DiscussionTopic) => {
    if (!currentGroup || !member) return;
    if (activeMeetings.length > 0) {
      toast.warning(
        isAm
          ? `በአሁኑ ሰዓት "${activeMeetings[0].title}" ስብሰባ በመካሄድ ላይ ነው።`
          : `"${activeMeetings[0].title}" is already in progress.`,
      );
      setFilter("ACTIVE");
      return;
    }

    setStartTopic(topic);
  };

  const openReportWithProof = (
    m: LeaderMeeting,
    total: number,
    verified: number,
    liveProof: LiveCrowdProofResult | null,
    existingReport: DiscussionReportRecord | null,
  ) => {
    if (!currentGroup) return;
    const startTelemetry = resolveMeetingStartTelemetry({
      group: currentGroup,
      meeting: m,
    });

    setReportInitialData({
      groupId: currentGroup.id,
      groupName: currentGroup.name,
      woreda: currentGroup.woreda || "",
      meetingId: m.id,
      meetingTitle: m.title,
      meetingAgenda: m.agenda,
      topicId: m.topic_id || undefined,
      meetingStartedAt: m.actual_start_at || null,
      registeredLat: currentGroup.registered_latitude,
      registeredLon: currentGroup.registered_longitude,
      registeredRadiusMeters: currentGroup.registered_radius_meters,
      startLatitude: startTelemetry.startLatitude,
      startLongitude: startTelemetry.startLongitude,
      startDistanceMeters: startTelemetry.startDistanceMeters,
      startLocationStatus: startTelemetry.startLocationStatus,
      leaderName: profile?.full_name || member?.full_name || "የቤተሰብ ሰብሳቢ",
      totalMembers: total,
      verifiedCount: verified,
      absentCount: Math.max(0, total - verified),
      liveProof,
      existingReport,
    });
    setShowReportModal(true);
  };

  const handleOpenReport = async (m: LeaderMeeting) => {
    if (!currentGroup) return;
    const [existingReport, totalRes, verifiedRes] = await Promise.all([
      DiscussionReportService.getReportByMeetingId(m.id),
      supabase
        .from("attendance_records")
        .select("*", { count: "exact", head: true })
        .eq("meeting_id", m.id),
      supabase
        .from("attendance_records")
        .select("*", { count: "exact", head: true })
        .eq("meeting_id", m.id)
        .in("status", ["CHECKED_IN", "COMPLETED"]),
    ]);

    const total = totalRes.count || 0;
    const verified = verifiedRes.count || 0;

    if (!existingReport && !m.live_verification_photo_url) {
      setCameraContext({ meeting: m, total, verified });
      return;
    }

    const existingProof: LiveCrowdProofResult | null =
      m.live_verification_photo_url
        ? {
            photoUrl: m.live_verification_photo_url,
            detectedCount: m.detected_headcount ?? verified,
            recordedAttendanceCount: m.recorded_attendance_count ?? verified,
            difference: m.headcount_difference ?? 0,
            matchStatus:
              m.headcount_match_status === "MISMATCH_FLAGGED"
                ? "MISMATCH_FLAGGED"
                : "MATCHED",
            capturedAt: m.actual_end_at || new Date().toISOString(),
            metadata: {},
          }
        : null;

    openReportWithProof(m, total, verified, existingProof, existingReport);
  };

  return (
    <div className="space-y-5">
      {/* Prosperity Blue Header Card with Top-Right Logo */}
      <ProsperityHeaderCard
        title={t.meetingsTitle}
        subtitle={
          <>
            {currentGroup?.name ? `${currentGroup.name} · ` : ""}
            {isAm
              ? "በአስተዳዳሪ የተላኩ ይፋዊ የውይይት አጀንዳዎችና ቀጥታ ስብሰባዎች"
              : "Official agendas created by Super Admin"}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <button
              type="button"
              onClick={() => {
                if (!currentGroup || !member) return;
                if (activeMeetings.length > 0) {
                  toast.warning(
                    isAm
                      ? `በአሁኑ ሰዓት "${activeMeetings[0].title}" ስብሰባ በመካሄድ ላይ ነው።`
                      : `"${activeMeetings[0].title}" is already in progress.`,
                  );
                  setFilter("ACTIVE");
                  return;
                }
                setStartTopic(null);
                setStartDraftMeeting(null);
                setCustomOpen(true);
              }}
              className="h-9 px-3.5 rounded-lg bg-white hover:bg-sky-50 text-[#005894] font-medium inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Plus size={14} weight="bold" />
              <span>{isAm ? "አዲስ ስብሰባ ጀምር" : "New Meeting"}</span>
            </button>
            <span className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white font-medium">
              {upcomingTopics.length + draftMeetings.length} {t.tabUpcoming}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white font-medium">
              {activeMeetings.length} {t.tabActive}
            </span>
          </div>
        }
      />

      {/* Filter Tabs */}
      <div className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl max-w-lg border border-slate-900/[0.08]">
        {(
          [
            {
              id: "UPCOMING",
              label: `${t.tabUpcoming} (${upcomingTopics.length + draftMeetings.length})`,
            },
            {
              id: "ACTIVE",
              label: `${t.tabActive} (${activeMeetings.length})`,
            },
            {
              id: "COMPLETED",
              label: `${t.tabCompleted} (${completedPendingReport.length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap tabular-nums transition-colors ${
              filter === tab.id
                ? "bg-[#0077BE] text-white"
                : "text-slate-600 hover:text-slate-900 hover:bg-[#F5F8FC]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center">
          <span className="w-7 h-7 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filter === "UPCOMING" &&
            upcomingTopics.map((tp) => (
              <div
                key={tp.id}
                className="bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#0077BE]/40 overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    {tp.round_name && (
                      <div className="text-xs text-slate-500">
                        {tp.round_name}
                      </div>
                    )}
                    <h3 className="text-base font-medium text-slate-900 font-heading">
                      {tp.title}
                    </h3>
                    {tp.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {tp.description}
                      </p>
                    )}

                    {tp.document_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            title: tp.title,
                            documentUrl: tp.document_url!,
                            documentName: tp.document_name,
                            documentMimeType: tp.document_mime_type,
                          })
                        }
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F8FC] hover:bg-[#E8F4FC] border border-slate-900/[0.08] text-xs font-medium text-[#00589E] transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FilePdf size={16} weight="regular" className="shrink-0 text-slate-500" />
                          <span className="truncate">
                            {tp.document_name || "የውይይት ሰነድ"}
                          </span>
                        </span>
                        <span className="shrink-0 underline">
                          {isAm ? "ሰነድ እይ" : "View doc"}
                        </span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStartTopic(tp)}
                    className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] active:scale-[0.98] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150"
                  >
                    <Play size={14} weight="fill" />
                    <span>{t.startMeetingNow}</span>
                  </button>
                </div>
              </div>
            ))}

          {filter === "UPCOMING" &&
            draftMeetings.map((m) => {
              const mDoc = resolveMeetingDoc(m);
              return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-[#0077BE]/25 hover:border-[#0077BE]/45 overflow-hidden flex flex-col justify-between transition-colors"
                >
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-medium text-[#005894]">
                          <ClockCountdown size={14} weight="regular" />
                          <span>
                            {isAm ? "በአስተዳዳሪ የተያዘ" : "Scheduled by Admin"}
                          </span>
                        </span>
                        {m.scheduled_start_at && (
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {formatEthiopianDateTime(m.scheduled_start_at, {
                              lang: locale,
                            })}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-medium text-slate-900 font-heading">
                        {m.title}
                      </h3>
                      {m.agenda && (
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {m.agenda}
                        </p>
                      )}

                      {mDoc && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(mDoc)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F8FC] hover:bg-[#E8F4FC] border border-slate-900/[0.08] text-xs font-medium text-[#00589E] transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FilePdf
                              size={16}
                              weight="regular"
                              className="shrink-0 text-slate-500"
                            />
                            <span className="truncate">
                              {mDoc.documentName || "የውይይት ሰነድ"}
                            </span>
                          </span>
                          <span className="shrink-0 underline">
                            {isAm ? "ሰነድ እይ" : "View doc"}
                          </span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (activeMeetings.length > 0) {
                          toast.warning(
                            isAm
                              ? `በአሁኑ ሰዓት "${activeMeetings[0].title}" ስብሰባ በመካሄድ ላይ ነው።`
                              : `"${activeMeetings[0].title}" is already in progress.`,
                          );
                          setFilter("ACTIVE");
                          return;
                        }
                        setStartDraftMeeting(m);
                      }}
                      className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] active:scale-[0.98] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150"
                    >
                      <Play size={14} weight="fill" />
                      <span>{t.startMeetingNow}</span>
                    </button>
                  </div>
                </div>
              );
            })}

          {filter === "ACTIVE" &&
            activeMeetings.map((m) => {
              const mDoc = resolveMeetingDoc(m);
              return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-emerald-200 overflow-hidden flex flex-col justify-between"
                >
                  <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-emerald-700">
                        {isAm ? "በመካሄድ ላይ" : "In progress"}
                      </div>
                      <h3 className="text-base font-medium text-slate-900 font-heading">
                        {m.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {m.actual_start_at && (
                          <MeetingElapsedTimer
                            startedAt={m.actual_start_at}
                            className="px-2.5 py-1 rounded-md bg-[#E8F4FC] text-[#005894] font-medium"
                          />
                        )}
                        {m.start_location_status && (
                          <span
                            className={`px-2 py-0.5 rounded-md font-medium ${
                              m.start_location_status === "VERIFIED"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-[#B87D0B]"
                            }`}
                          >
                            {m.start_location_status === "VERIFIED"
                              ? isAm
                                ? "ቦታ ተረጋግጧል"
                                : "Venue verified"
                              : isAm
                                ? "ቦታ Flag"
                                : "Venue flagged"}
                          </span>
                        )}
                      </div>
                      {mDoc && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(mDoc)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F8FC] hover:bg-[#E8F4FC] border border-slate-900/[0.08] text-xs font-medium text-[#00589E] transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FilePdf
                              size={16}
                              weight="regular"
                              className="shrink-0 text-slate-500"
                            />
                            <span className="truncate">
                              {mDoc.documentName || "የውይይት ሰነድ"}
                            </span>
                          </span>
                          <span className="shrink-0 underline">
                            {isAm ? "ሰነድ እይ" : "View doc"}
                          </span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate("/leader/dashboard")}
                      className="w-full h-11 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CalendarCheck size={15} weight="regular" />
                      <span>
                        {isAm
                          ? "ወደ ዳሽቦርድ / መገኘት ማዕከል"
                          : "Open attendance hub"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}

          {filter === "COMPLETED" &&
            completedPendingReport.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-slate-900/[0.08] overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-amber-700">
                      {isAm ? "ሪፖርት ያልተላከለት" : "Report pending"}
                    </div>
                    <h3 className="text-base font-medium text-slate-900 font-heading">
                      {m.title}
                    </h3>
                    {m.actual_end_at && (
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatEthiopianDate(m.actual_end_at, { lang: locale })}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenReport(m)}
                    className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] active:scale-[0.98] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150"
                  >
                    <FileText size={15} weight="regular" />
                    <span>
                      {isAm ? "ይፋዊ ሪፖርት አስረክብ" : "Submit report"}
                    </span>
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {!isLoading &&
        ((filter === "UPCOMING" &&
          upcomingTopics.length === 0 &&
          draftMeetings.length === 0) ||
          (filter === "ACTIVE" && activeMeetings.length === 0) ||
          (filter === "COMPLETED" && completedPendingReport.length === 0)) && (
          <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-10 text-center text-sm text-slate-400">
            {t.noMeetings}
          </div>
        )}

      <TopicDocumentModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      <StartMeetingModal
        open={Boolean(startTopic || startDraftMeeting || customOpen)}
        topic={startTopic}
        draftMeeting={startDraftMeeting}
        allowCustom={customOpen}
        onClose={() => {
          setStartTopic(null);
          setStartDraftMeeting(null);
          setCustomOpen(false);
        }}
        onStarted={async () => {
          setStartTopic(null);
          setStartDraftMeeting(null);
          setCustomOpen(false);
          await refresh();
          queryClient.invalidateQueries({
            queryKey: ["leader-dashboard", groupId],
          });
          setFilter("ACTIVE");
        }}
      />

      {cameraContext && currentGroup && (
        <LiveCrowdCameraModal
          open={Boolean(cameraContext)}
          meetingId={cameraContext.meeting.id}
          groupId={currentGroup.id}
          recordedAttendanceCount={cameraContext.verified}
          onClose={() => setCameraContext(null)}
          onVerified={(proof) => {
            const ctx = cameraContext;
            setCameraContext(null);
            openReportWithProof(ctx.meeting, ctx.total, ctx.verified, proof, null);
          }}
        />
      )}

      <DiscussionReportModal
        open={showReportModal}
        initialData={reportInitialData}
        onClose={() => {
          setShowReportModal(false);
          refresh();
        }}
        onSubmitted={() => refresh()}
      />
    </div>
  );
}
