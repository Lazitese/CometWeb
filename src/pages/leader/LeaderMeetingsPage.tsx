import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarBlank,
  CalendarCheck,
  ClockCountdown,
  FilePdf,
  FileText,
  MapPin,
  Play,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { cleanDisplayLocation, getPreciseLocation } from "@/lib/geo";
import { LeaderService, type LeaderMeeting } from "@/services/leaderService";
import {
  DiscussionReportService,
  type DiscussionTopic,
} from "@/services/reportService";
import {
  DiscussionReportModal,
  type DiscussionReportInitialData,
} from "@/components/leader/DiscussionReportModal";
import {
  TopicDocumentModal,
  type TopicDocumentPreview,
} from "@/components/leader/TopicDocumentModal";

export function LeaderMeetingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, currentGroup, member } = useAuth();
  const { t, locale } = useI18n();

  const [filter, setFilter] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">(
    "UPCOMING",
  );
  const [startingId, setStartingId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<TopicDocumentPreview | null>(
    null,
  );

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

  const handleStartTopic = async (topic: DiscussionTopic) => {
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

    setStartingId(topic.id);
    const loc = await getPreciseLocation({
      defaultWoreda: currentGroup.woreda || "",
    });
    const res = await LeaderService.startMeeting({
      groupId: currentGroup.id,
      leaderId: member.id,
      title: topic.title,
      agenda: topic.description,
      meetingType: "SCHEDULED",
      latitude: loc.latitude,
      longitude: loc.longitude,
      locationName: loc.locationName,
      topicId: topic.id,
    });
    setStartingId(null);

    if (res.error) {
      toast.error(res.error);
    } else {
      toast.success(
        isAm
          ? `"${topic.title}" ስብሰባ በተሳካ ሁኔታ ተጀምሯል!`
          : `"${topic.title}" started!`,
      );
      await refresh();
      setFilter("ACTIVE");
    }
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

    setReportInitialData({
      groupId: currentGroup.id,
      groupName: currentGroup.name,
      woreda: currentGroup.woreda || "",
      meetingId: m.id,
      meetingTitle: m.title,
      meetingAgenda: m.agenda,
      leaderName: profile?.full_name || member?.full_name || "የቤተሰብ ሰብሳቢ",
      totalMembers: total,
      verifiedCount: verified,
      absentCount: Math.max(0, total - verified),
      liveProof: m.live_verification_photo_url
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
        : null,
      existingReport,
    });
    setShowReportModal(true);
  };

  return (
    <div className="space-y-5">
      {/* Solid Brand Navy Header Card */}
      <div className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-300">
            {currentGroup?.name || "የብልጽግና ቤተሰብ"}
            {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
          </div>
          <h1 className="text-xl sm:text-2xl font-medium font-heading mt-0.5">
            {t.meetingsTitle}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            {isAm
              ? "በአስተዳዳሪ የተላኩ ይፋዊ የውይይት አጀንዳዎችና ቀጥታ ስብሰባዎች"
              : "Official agendas created by Super Admin"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums shrink-0">
          <span className="px-3 py-1.5 rounded-lg bg-[#113B7B] border border-white/10 text-white">
            {upcomingTopics.length + draftMeetings.length} {t.tabUpcoming}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/25 text-emerald-100">
            {activeMeetings.length} {t.tabActive}
          </span>
        </div>
      </div>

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
                ? "bg-[#113B7B] text-white"
                : "text-slate-600 hover:text-slate-900 hover:bg-[#F5F7FA]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-16 flex justify-center">
          <span className="w-7 h-7 border-2 border-slate-300 border-t-[#113B7B] rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filter === "UPCOMING" &&
            upcomingTopics.map((tp) => (
              <div
                key={tp.id}
                className="bg-white rounded-2xl border border-slate-900/[0.08] hover:border-[#113B7B]/40 overflow-hidden flex flex-col justify-between transition-colors"
              >
                <div className="h-1 bg-[#113B7B]" />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EBF2FC] text-xs font-medium text-[#113B7B]">
                        <CalendarBlank size={13} weight="bold" />
                        <span>{isAm ? "ይፋዊ አጀንዳ" : "Official agenda"}</span>
                      </span>
                      {tp.round_name && (
                        <span className="text-xs text-slate-500">
                          {tp.round_name}
                        </span>
                      )}
                    </div>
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
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F7FA] hover:bg-[#EBF2FC] border border-slate-900/[0.08] text-xs font-medium text-[#113B7B] transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FilePdf size={16} weight="fill" className="shrink-0" />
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
                    disabled={startingId === tp.id}
                    onClick={() => handleStartTopic(tp)}
                    className="w-full h-11 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Play size={14} weight="fill" />
                    <span>
                      {startingId === tp.id ? "..." : t.startMeetingNow}
                    </span>
                  </button>
                </div>
              </div>
            ))}

          {filter === "UPCOMING" &&
            draftMeetings.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-slate-900/[0.08] p-5 space-y-2"
              >
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <ClockCountdown size={14} weight="bold" />
                  <span>{isAm ? "ረቂቅ" : "Draft"}</span>
                </span>
                <h3 className="text-base font-medium text-slate-900 font-heading">
                  {m.title}
                </h3>
                {m.agenda && (
                  <p className="text-xs text-slate-500">{m.agenda}</p>
                )}
              </div>
            ))}

          {filter === "ACTIVE" &&
            activeMeetings.map((m) => {
              const mDoc = resolveMeetingDoc(m);
              return (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-emerald-200 overflow-hidden flex flex-col justify-between"
                >
                  <div className="h-1 bg-emerald-600" />
                  <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                    <div className="space-y-2.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-xs font-medium text-emerald-700">
                        <span className="w-2 h-2 rounded-full bg-emerald-600" />
                        <span>{isAm ? "በመካሄድ ላይ" : "In progress"}</span>
                      </span>
                      <h3 className="text-base font-medium text-slate-900 font-heading">
                        {m.title}
                      </h3>
                      {m.location_name && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <MapPin size={14} weight="fill" />
                          <span>{cleanDisplayLocation(m.location_name)}</span>
                        </div>
                      )}
                      {mDoc && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(mDoc)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F7FA] hover:bg-[#EBF2FC] border border-slate-900/[0.08] text-xs font-medium text-[#113B7B] transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FilePdf
                              size={16}
                              weight="fill"
                              className="shrink-0"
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
                      <CalendarCheck size={15} weight="bold" />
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
                <div className="h-1 bg-[#C4880D]" />
                <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-xs font-medium text-[#B87D0B]">
                      <FileText size={14} weight="bold" />
                      <span>
                        {isAm ? "ሪፖርት ያልተላከለት" : "Report pending"}
                      </span>
                    </span>
                    <h3 className="text-base font-medium text-slate-900 font-heading">
                      {m.title}
                    </h3>
                    {m.actual_end_at && (
                      <p className="text-xs text-slate-500 tabular-nums">
                        {new Date(m.actual_end_at).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenReport(m)}
                    className="w-full h-11 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FileText size={15} weight="bold" />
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
