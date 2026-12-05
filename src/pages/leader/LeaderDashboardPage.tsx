import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowsClockwise,
  Bell,
  CalendarBlank,
  Camera,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Clock,
  FileText,
  Key,
  MagnifyingGlass,
  Play,
  QrCode,
  ShieldCheck,
  UsersThree,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import {
  getBrowserCoordinates,
  resolveMeetingStartTelemetry,
} from "@/lib/geo";
import {
  formatEthiopianDateTime,
  formatEthiopianTime,
  getEthiopianCalendarParts,
} from "@/lib/ethiopianDate";
import { warmupFaceDetector } from "@/lib/crowdDetector";
import {
  LeaderService,
  type GroupMemberItem,
  type LeaderMeeting,
  type LiveCrowdProofResult,
} from "@/services/leaderService";
import {
  DiscussionReportService,
  type DiscussionTopic,
} from "@/services/reportService";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { StartMeetingModal } from "@/components/leader/StartMeetingModal";
import { QrBroadcastModal } from "@/components/leader/QrBroadcastModal";
import {
  AttendanceHubModal,
  type AttendanceStatusEntry,
} from "@/components/leader/AttendanceHubModal";
import { MemberPinModal } from "@/components/leader/MemberPinModal";
import { LiveCrowdCameraModal } from "@/components/leader/LiveCrowdCameraModal";
import {
  DiscussionReportModal,
  type DiscussionReportInitialData,
} from "@/components/leader/DiscussionReportModal";
import {
  AttachmentFileIcon,
  TopicDocumentModal,
  type TopicDocumentPreview,
} from "@/components/leader/TopicDocumentModal";
import { MeetingElapsedTimer } from "@/components/leader/MeetingElapsedTimer";
import { VenueLocationCard } from "@/components/leader/VenueLocationCard";

type PendingDashboardSlide =
  | { kind: "draft"; id: string; meeting: LeaderMeeting }
  | { kind: "topic"; id: string; topic: DiscussionTopic };

function resolveMeetingHeroDoc(
  meeting: LeaderMeeting,
  topics: DiscussionTopic[],
): TopicDocumentPreview | null {
  if (meeting.document_url) {
    return {
      title: meeting.title,
      documentUrl: meeting.document_url,
      documentName: meeting.document_name,
      documentMimeType: meeting.document_mime_type,
    };
  }
  const matched = topics.find(
    (tp) =>
      (meeting.topic_id && tp.id === meeting.topic_id) ||
      tp.title === meeting.title,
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
}

function sortDraftMeetings(drafts: LeaderMeeting[]): LeaderMeeting[] {
  return [...drafts].sort((a, b) => {
    const aTime = a.scheduled_start_at
      ? Date.parse(a.scheduled_start_at)
      : Number.MAX_SAFE_INTEGER;
    const bTime = b.scheduled_start_at
      ? Date.parse(b.scheduled_start_at)
      : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
}

export function LeaderDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, member, currentGroup } = useAuth();
  const { locale } = useI18n();
  const { unreadCount } = useNotifications();

  const [slideIndex, setSlideIndex] = useState(0);
  const [checkingAgenda, setCheckingAgenda] = useState(false);
  const [rosterSearch, setRosterSearch] = useState("");
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<DiscussionTopic | null>(
    null,
  );
  const [selectedDraftMeeting, setSelectedDraftMeeting] =
    useState<LeaderMeeting | null>(null);
  const [customMeetingOpen, setCustomMeetingOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<TopicDocumentPreview | null>(
    null,
  );

  const [qrOpen, setQrOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [pinTarget, setPinTarget] = useState<GroupMemberItem | null>(null);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [crowdCameraOpen, setCrowdCameraOpen] = useState(false);
  const [reportInitialData, setReportInitialData] =
    useState<DiscussionReportInitialData | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{
    lat?: number;
    lon?: number;
    accuracy?: number;
  }>({});

  const groupId = currentGroup?.id || "";

  const { data: dashboardData, isLoading, refetch } = useQuery({
    queryKey: ["leader-dashboard", groupId],
    enabled: Boolean(groupId),
    queryFn: async () => {
      const [roster, activeTopics, sentReports, groupMeetings] =
        await Promise.all([
          LeaderService.getGroupRoster(groupId),
          DiscussionReportService.getActiveTopics(),
          DiscussionReportService.getGroupReports(groupId),
          LeaderService.getGroupMeetings(groupId),
        ]);

      const activeMeetings = groupMeetings
        .filter((m) => m.status === "ACTIVE" || m.status === "CHECKOUT_PENDING")
        .sort((a, b) =>
          (b.actual_start_at || "").localeCompare(a.actual_start_at || ""),
        );
      const draftMeetings = sortDraftMeetings(
        groupMeetings.filter((m) => m.status === "DRAFT"),
      );

      const activeMeeting = activeMeetings[0] || null;
      const attMap: Record<string, AttendanceStatusEntry> = {};

      if (activeMeeting) {
        const { data: records } = await supabase
          .from("attendance_records")
          .select("member_id, status, check_in_at, check_in_method")
          .eq("meeting_id", activeMeeting.id);

        if (records) {
          for (const r of records) {
            attMap[r.member_id] = {
              status: r.status,
              method: r.check_in_method || undefined,
              checkedInAt: r.check_in_at
                ? formatEthiopianTime(r.check_in_at, { lang: locale })
                : undefined,
            };
          }
        }
      }

      return {
        roster,
        topics: activeTopics,
        reportsCount: sentReports.length,
        activeMeetings,
        draftMeetings,
        activeMeeting,
        attMap,
      };
    },
  });

  const [localAttOverride, setLocalAttOverride] = useState<
    Record<string, AttendanceStatusEntry>
  >({});

  const roster = dashboardData?.roster || [];
  const topics = dashboardData?.topics || [];
  const reportsCount = dashboardData?.reportsCount || 0;
  const activeMeetings = dashboardData?.activeMeetings || [];
  const draftMeetings = dashboardData?.draftMeetings || [];
  const activeMeeting = dashboardData?.activeMeeting || null;

  const attendanceMap = useMemo(
    () => ({
      ...(dashboardData?.attMap || {}),
      ...localAttOverride,
    }),
    [dashboardData?.attMap, localAttOverride],
  );

  const verifiedCount = useMemo(() => {
    let count = 0;
    for (const m of roster) {
      const st = attendanceMap[m.id]?.status;
      if (st === "CHECKED_IN" || st === "COMPLETED") count++;
    }
    return count;
  }, [roster, attendanceMap]);

  const filteredRoster = useMemo(() => {
    if (!rosterSearch.trim()) return roster;
    const q = rosterSearch.toLowerCase().trim();
    return roster.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.unique_member_id.toLowerCase().includes(q) ||
        (m.phone_number || "").toLowerCase().includes(q),
    );
  }, [roster, rosterSearch]);

  const topicsWithDocs = useMemo(
    () => topics.filter((tp) => Boolean(tp.document_url)),
    [topics],
  );

  const refreshDashboard = useCallback(() => {
    setLocalAttOverride({});
    queryClient.invalidateQueries({ queryKey: ["leader-dashboard", groupId] });
  }, [queryClient, groupId]);

  // Realtime attendance subscription while meeting is live
  useEffect(() => {
    if (!activeMeeting?.id) return;
    return LeaderService.subscribeToMeetingAttendance(
      activeMeeting.id,
      refreshDashboard,
    );
  }, [activeMeeting?.id, refreshDashboard]);

  // Pre-warm GPS coordinates for PIN audit logging (no locationName lookup)
  useEffect(() => {
    if (!activeMeeting) return;
    getBrowserCoordinates({ allowLowAccuracyFallback: true }).then((loc) =>
      setGpsCoords({
        lat: loc.latitude,
        lon: loc.longitude,
        accuracy: loc.accuracy,
      }),
    );
    const timer = window.setTimeout(() => {
      void warmupFaceDetector();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activeMeeting]);

  const pendingSlides: PendingDashboardSlide[] = useMemo(() => {
    const coveredTopicIds = new Set(
      draftMeetings.map((m) => m.topic_id).filter(Boolean),
    );
    return [
      ...draftMeetings.map((meeting) => ({
        kind: "draft" as const,
        id: meeting.id,
        meeting,
      })),
      ...topics
        .filter((tp) => !coveredTopicIds.has(tp.id))
        .map((topic) => ({
          kind: "topic" as const,
          id: topic.id,
          topic,
        })),
    ];
  }, [draftMeetings, topics]);

  const isMeetingActive = Boolean(activeMeeting);
  const slideCount = isMeetingActive
    ? activeMeetings.length
    : pendingSlides.length;
  const clampedSlideIndex = Math.min(slideIndex, Math.max(0, slideCount - 1));
  const currentPendingSlide =
    !isMeetingActive && pendingSlides.length > 0
      ? pendingSlides[clampedSlideIndex]
      : null;

  const activeHeroDoc: TopicDocumentPreview | null = useMemo(() => {
    if (isMeetingActive && activeMeeting) {
      return resolveMeetingHeroDoc(activeMeeting, topics);
    }
    if (!currentPendingSlide) return null;
    if (currentPendingSlide.kind === "draft") {
      return resolveMeetingHeroDoc(currentPendingSlide.meeting, topics);
    }
    if (currentPendingSlide.topic.document_url) {
      return {
        title: currentPendingSlide.topic.title,
        documentUrl: currentPendingSlide.topic.document_url,
        documentName: currentPendingSlide.topic.document_name,
        documentMimeType: currentPendingSlide.topic.document_mime_type,
      };
    }
    return null;
  }, [isMeetingActive, activeMeeting, topics, currentPendingSlide]);

  const ethiopicParts = getEthiopianCalendarParts(new Date(), locale);
  const ethiopicDay = ethiopicParts ? String(ethiopicParts.day) : "";
  const ethiopicMonth = ethiopicParts?.monthName || "";

  const handleOpenStart = (slide?: PendingDashboardSlide | null) => {
    const target = slide ?? currentPendingSlide ?? pendingSlides[0] ?? null;
    if (!target) {
      setSelectedTopic(null);
      setSelectedDraftMeeting(null);
      setCustomMeetingOpen(true);
      setStartModalOpen(true);
      return;
    }
    setCustomMeetingOpen(false);
    if (target.kind === "draft") {
      setSelectedTopic(null);
      setSelectedDraftMeeting(target.meeting);
    } else {
      setSelectedDraftMeeting(null);
      setSelectedTopic(target.topic);
    }
    setStartModalOpen(true);
  };

  const handleRefreshAgenda = async () => {
    setCheckingAgenda(true);
    try {
      const result = await refetch();
      const refreshedTopics = result.data?.topics || [];
      const refreshedDrafts = result.data?.draftMeetings || [];
      const totalCount = refreshedTopics.length + refreshedDrafts.length;
      if (totalCount === 0) {
        toast.info(
          locale === "am"
            ? "አዲስ ስብሰባ ወይም አጀንዳ ገና አልተላከም — ከዋና አስተዳዳሪ በመጠበቅ ላይ"
            : "No new scheduled meeting or official agenda yet from Super Admin",
        );
      } else {
        toast.success(
          locale === "am"
            ? `${totalCount} ዝግጁ ስብሰባ/አጀንዳ ተገኝቷል`
            : `${totalCount} scheduled meeting(s)/agenda(s) loaded`,
        );
      }
    } finally {
      setTimeout(() => setCheckingAgenda(false), 320);
    }
  };

  const handlePinVerified = (memberId: string, createdPinFirst: boolean) => {
    setLocalAttOverride((prev) => ({
      ...prev,
      [memberId]: {
        status: "CHECKED_IN",
        method: "MANUAL_EXCEPTION",
        checkedInAt: formatEthiopianTime(new Date(), { lang: locale }),
      },
    }));
    setPinTarget(null);
    if (createdPinFirst) {
      refreshDashboard();
    }
  };

  const handleCrowdVerified = async (proof: LiveCrowdProofResult) => {
    if (!activeMeeting || !currentGroup) return;
    setCrowdCameraOpen(false);
    setHubOpen(false);
    setQrOpen(false);

    const startTelemetry = resolveMeetingStartTelemetry({
      group: currentGroup,
      meeting: activeMeeting,
    });

    // Keep meeting ACTIVE so timer counts until report is submitted
    setReportInitialData({
      groupId: currentGroup.id,
      groupName: currentGroup.name,
      woreda: currentGroup.woreda || "",
      meetingId: activeMeeting.id,
      meetingTitle: activeMeeting.title,
      meetingAgenda: activeMeeting.agenda,
      topicId: activeMeeting.topic_id || undefined,
      meetingStartedAt: activeMeeting.actual_start_at || null,
      registeredLat: currentGroup.registered_latitude,
      registeredLon: currentGroup.registered_longitude,
      registeredRadiusMeters: currentGroup.registered_radius_meters,
      startLatitude: startTelemetry.startLatitude,
      startLongitude: startTelemetry.startLongitude,
      startDistanceMeters: startTelemetry.startDistanceMeters,
      startLocationStatus: startTelemetry.startLocationStatus,
      leaderName: profile?.full_name || member?.full_name || "የቤተሰብ ሰብሳቢ",
      totalMembers: roster.length,
      verifiedCount,
      absentCount: Math.max(0, roster.length - verifiedCount),
      liveProof: proof,
    });
    setReportModalOpen(true);
    refreshDashboard();
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <span className="w-8 h-8 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
        <span className="text-sm text-slate-500">
          {locale === "am" ? "በመጫን ላይ..." : "Loading workspace..."}
        </span>
      </div>
    );
  }

  const attendancePct =
    roster.length > 0
      ? Math.min(100, Math.round((verifiedCount / roster.length) * 100))
      : 0;
  const familyPct = Math.min(Math.round((roster.length / 35) * 100), 100);
  const isFamilyOptimal = roster.length >= 11 && roster.length <= 35;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Desktop Header Bar (hidden on mobile where top bar shows context) */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-medium text-slate-900 font-heading truncate">
            {currentGroup?.name || "የብልጽግና ቤተሰብ"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {profile?.full_name || "ሰብሳቢ"}
            {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
            {currentGroup?.union_name ? ` · ${currentGroup.union_name}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-900/[0.08] text-xs">
            <span className="font-medium text-[#0077BE] tabular-nums">
              {ethiopicDay}
            </span>
            <span className="text-slate-500">{ethiopicMonth}</span>
          </div>

          <button
            type="button"
            onClick={() => navigate("/leader/notifications")}
            className="relative w-10 h-10 rounded-lg bg-white border border-slate-900/[0.08] flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
            aria-label="Notifications"
          >
            <Bell size={18} weight="regular" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </button>
        </div>
      </div>

      {/* HERO AGENDA CARD — Deep Prosperity Royal Blue + Clean Top-Right Seal */}
      <section className="relative rounded-2xl bg-[#005894] border border-[#05386B] shadow-sm text-white overflow-hidden animate-card-enter">
        {/* Static Concentric Prosperity Sunrise Arcs centered on Top-Right Seal */}
        <svg
          aria-hidden="true"
          viewBox="0 0 320 320"
          fill="none"
          className="pointer-events-none absolute -right-14 -top-14 sm:-right-16 sm:-top-16 w-[224px] sm:w-[300px] h-[224px] sm:h-[300px] text-white/[0.12]"
        >
          <circle cx="160" cy="160" r="68" stroke="currentColor" strokeWidth="1" />
          <circle cx="160" cy="160" r="102" stroke="currentColor" strokeWidth="1" />
          <circle cx="160" cy="160" r="138" stroke="currentColor" strokeWidth="1" />
        </svg>

        <div className="relative z-10 p-5 sm:p-6 space-y-4">
          {/* Upper Grid: Direct Headline + Description Left | Bigger Circular Seal at Top-Right Corner */}
          <div className="grid grid-cols-[1fr_auto] items-start gap-x-4 sm:gap-x-6 gap-y-2.5">
            <div
              key={
                isMeetingActive
                  ? activeMeeting?.id || "active"
                  : currentPendingSlide?.id || "waiting-agenda"
              }
              className="col-start-1 row-start-1 min-w-0 space-y-2 animate-agenda-swap"
            >
              {isMeetingActive ? (
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium tabular-nums">
                  <span className="text-emerald-200">
                    {locale === "am"
                      ? `ቀጥታ ስብሰባ · ${verifiedCount}/${roster.length} ተገኝተዋል`
                      : `Live session · ${verifiedCount}/${roster.length} checked in`}
                  </span>
                  {activeMeeting?.actual_start_at && (
                    <MeetingElapsedTimer
                      startedAt={activeMeeting.actual_start_at}
                      className="px-2 py-0.5 rounded-md bg-white/15 border border-white/25 text-white"
                    />
                  )}
                  {activeMeeting?.start_location_status && (
                    <span
                      className={`px-2 py-0.5 rounded-md border ${
                        activeMeeting.start_location_status === "VERIFIED"
                          ? "bg-emerald-500/20 border-emerald-300/40 text-emerald-100"
                          : "bg-amber-400/20 border-amber-300/40 text-amber-100"
                      }`}
                    >
                      {activeMeeting.start_location_status === "VERIFIED"
                        ? locale === "am"
                          ? "ቦታ ተረጋግጧል"
                          : "Venue OK"
                        : locale === "am"
                          ? "ቦታ Flag"
                          : "Venue flagged"}
                    </span>
                  )}
                </div>
              ) : currentPendingSlide?.kind === "draft" ? (
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium tabular-nums">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#F5C451]/20 border border-[#F5C451]/45 text-[#FFE59A]">
                    <CalendarBlank size={13} weight="fill" />
                    <span>
                      {locale === "am"
                        ? "የተመደበ ስብሰባ"
                        : "Scheduled meeting"}
                    </span>
                  </span>
                  {currentPendingSlide.meeting.scheduled_start_at && (
                    <span className="text-sky-100/90">
                      {formatEthiopianDateTime(
                        currentPendingSlide.meeting.scheduled_start_at,
                        { lang: locale },
                      )}
                    </span>
                  )}
                </div>
              ) : null}

              <h2 className="text-[19px] sm:text-xl lg:text-2xl font-medium text-white font-heading leading-snug">
                {isMeetingActive
                  ? activeMeeting?.title || "የዛሬው ስብሰባ"
                  : currentPendingSlide?.kind === "draft"
                    ? currentPendingSlide.meeting.title
                    : currentPendingSlide?.kind === "topic"
                      ? currentPendingSlide.topic.title
                      : locale === "am"
                        ? "አዲስ የውይይት አጀንዳ ከአስተዳዳሪ በመጠበቅ ላይ"
                        : "Waiting for official agenda from Admin"}
              </h2>

              <p className="hidden sm:block text-sm text-sky-50/85 leading-relaxed line-clamp-2 max-w-2xl">
                {isMeetingActive
                  ? locale === "am"
                    ? `${verifiedCount} ከ ${roster.length} አባላት በQR ወይም በPIN ተረጋግጠዋል`
                    : `${verifiedCount} of ${roster.length} members checked in via QR or PIN`
                  : currentPendingSlide?.kind === "draft"
                    ? currentPendingSlide.meeting.agenda ||
                      (locale === "am"
                        ? "በዋና አስተዳዳሪ የተመደበ ስብሰባ — ሲዘጋጁ GPS በማረጋገጥ ያስጀምሩ።"
                        : "Scheduled meeting from Super Admin — verify venue GPS to launch.")
                    : currentPendingSlide?.kind === "topic"
                      ? currentPendingSlide.topic.description
                      : locale === "am"
                        ? "ስብሰባ የሚጀመረው በዋና አስተዳዳሪ የተላከ አጀንዳ ሲኖር ብቻ ነው።"
                        : "Meetings can be launched once Super Admin publishes an agenda."}
              </p>
            </div>

            {/* Bigger Official Prosperity Emblem fitted cleanly into the Top-Right Corner */}
            <div className="col-start-2 row-start-1 justify-self-end self-start -mt-1 -mr-1 sm:-mt-1.5 sm:-mr-1.5 shrink-0">
              <div className="w-20 h-20 sm:w-[108px] sm:h-[108px] rounded-full bg-white shadow-md ring-2 ring-white/40 overflow-hidden flex items-center justify-center">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
            </div>

            {/* Mobile full-width description row */}
            <p className="sm:hidden col-span-2 text-xs text-sky-50/90 leading-relaxed line-clamp-2">
              {isMeetingActive
                ? locale === "am"
                  ? `${verifiedCount} ከ ${roster.length} አባላት በQR ወይም በPIN ተረጋግጠዋል`
                  : `${verifiedCount} of ${roster.length} members checked in via QR or PIN`
                : currentPendingSlide?.kind === "draft"
                  ? currentPendingSlide.meeting.agenda ||
                    (locale === "am"
                      ? "በዋና አስተዳዳሪ የተመደበ ስብሰባ — ሲዘጋጁ GPS በማረጋገጥ ያስጀምሩ።"
                      : "Scheduled meeting from Super Admin — verify venue GPS to launch.")
                  : currentPendingSlide?.kind === "topic"
                    ? currentPendingSlide.topic.description
                    : locale === "am"
                      ? "ስብሰባ የሚጀመረው በዋና አስተዳዳሪ የተላከ አጀንዳ ሲኖር ብቻ ነው።"
                      : "Meetings can be launched once Super Admin publishes an agenda."}
            </p>
          </div>

          {(slideCount > 1 || activeHeroDoc) && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
              {slideCount > 1 && (
                <div className="inline-flex items-center self-start sm:self-auto gap-1 bg-white/15 border border-white/25 rounded-lg p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((i) => (i > 0 ? i - 1 : slideCount - 1))
                    }
                    className="w-7 h-7 rounded-md hover:bg-white/20 active:scale-95 flex items-center justify-center text-white transition-[background-color,transform] duration-150"
                    aria-label="Previous"
                  >
                    <CaretLeft size={14} weight="bold" />
                  </button>
                  <span className="text-xs font-mono text-white px-2 tabular-nums">
                    {clampedSlideIndex + 1}/{slideCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSlideIndex((i) => (i + 1) % slideCount)}
                    className="w-7 h-7 rounded-md hover:bg-white/20 active:scale-95 flex items-center justify-center text-white transition-[background-color,transform] duration-150"
                    aria-label="Next"
                  >
                    <CaretRight size={14} weight="bold" />
                  </button>
                </div>
              )}

              {/* Admin Uploaded Document Bar */}
              {activeHeroDoc && (
                <button
                  type="button"
                  onClick={() => setPreviewDoc(activeHeroDoc)}
                  className="group w-full sm:w-auto sm:flex-1 sm:max-w-xl min-w-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/22 border border-white/25 active:scale-[0.99] text-left transition-[background-color,transform] duration-150"
                >
                  <span className="flex items-center gap-2.5 min-w-0 flex-1 basis-[170px]">
                    <span className="w-8 h-8 rounded-lg bg-[#F5C451] text-[#004A7C] flex items-center justify-center shrink-0">
                      <AttachmentFileIcon
                        documentUrl={activeHeroDoc.documentUrl}
                        documentName={activeHeroDoc.documentName}
                        documentMimeType={activeHeroDoc.documentMimeType}
                        size={17}
                        weight="fill"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] text-sky-50/85 truncate">
                        {locale === "am"
                          ? "ከአስተዳዳሪ የተላከ ሰነድ"
                          : "Admin briefing doc"}
                      </span>
                      <span
                        title={activeHeroDoc.documentName || activeHeroDoc.title}
                        className="block text-xs font-medium text-white truncate"
                      >
                        {activeHeroDoc.documentName || activeHeroDoc.title}
                      </span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-[#005F99] text-xs font-medium shrink-0 ml-auto sm:ml-0">
                    <span>{locale === "am" ? "ሰነድ አሳይ" : "Open doc"}</span>
                    <CaretRight
                      size={12}
                      weight="bold"
                      className="group-hover:translate-x-0.5 transition-transform duration-150"
                    />
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Live Progress Strip OR 1-Tap Launch / Minimal Sync Footer */}
          {isMeetingActive ? (
            <div className="space-y-3 pt-1">
              <div className="rounded-xl bg-white/12 border border-white/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-sky-50/90">
                    {locale === "am"
                      ? "የተሳታፊዎች ማረጋገጫ ሂደት"
                      : "Verified attendance progress"}
                  </span>
                  <span className="font-medium text-white tabular-nums">
                    {verifiedCount} / {roster.length} ({attendancePct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${attendancePct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setHubOpen(true)}
                  className="h-11 px-4 rounded-xl bg-white hover:bg-sky-50 active:scale-[0.985] text-[#005F99] font-medium text-sm flex items-center justify-center gap-2 shadow-sm transition-[background-color,transform] duration-150"
                >
                  <Key size={16} weight="bold" />
                  <span>
                    {locale === "am" ? "የመገኘት ማዕከል (PIN)" : "PIN check-in hub"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="h-11 px-4 rounded-xl bg-white/15 hover:bg-white/22 active:scale-[0.985] border border-white/25 text-white font-medium text-sm flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
                >
                  <QrCode size={16} weight="bold" />
                  <span>{locale === "am" ? "QR ኮድ አሳይ" : "Broadcast QR"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEndConfirmOpen(true)}
                  className="h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.985] text-white font-medium text-sm flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
                >
                  <Camera size={16} weight="fill" />
                  <span>
                    {locale === "am" ? "አጠናቅ እና ካሜራ" : "Finish & verify"}
                  </span>
                </button>
              </div>
            </div>
          ) : currentPendingSlide ? (
            <div className="pt-3.5 border-t border-white/20 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleOpenStart(currentPendingSlide)}
                className="group h-11 px-5 rounded-xl bg-white hover:bg-sky-50 active:scale-[0.985] text-[#005894] font-medium text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-[background-color,transform] duration-150"
              >
                <Play
                  size={15}
                  weight="fill"
                  className="text-[#005894] group-hover:translate-x-0.5 transition-transform duration-150"
                />
                <span>
                  {currentPendingSlide.kind === "draft"
                    ? locale === "am"
                      ? "የተመደበውን ስብሰባ ጀምር"
                      : "Launch scheduled session"
                    : locale === "am"
                      ? "ስብሰባ ጀምር"
                      : "Start official session"}
                </span>
              </button>

              <span className="text-xs text-sky-50/85">
                {currentPendingSlide.kind === "draft"
                  ? locale === "am"
                    ? "ከዋና አስተዳዳሪ የተመደበ ስብሰባ"
                    : "Scheduled by Super Admin"
                  : locale === "am"
                    ? "ከዋና አስተዳዳሪ የተላከ ዝግጁ አጀንዳ"
                    : "Published by Super Admin"}
              </span>
            </div>
          ) : (
            <div className="pt-3.5 border-t border-white/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenStart(null)}
                  className="group h-10 px-4 rounded-xl bg-white hover:bg-sky-50 active:scale-[0.985] text-[#005894] font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-[background-color,transform] duration-150"
                >
                  <Play
                    size={14}
                    weight="fill"
                    className="text-[#005894] group-hover:translate-x-0.5 transition-transform duration-150"
                  />
                  <span>
                    {locale === "am"
                      ? "አዲስ ስብሰባ ጀምር"
                      : "Start new meeting"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleRefreshAgenda}
                  disabled={checkingAgenda}
                  className="group h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/22 border border-white/25 active:scale-[0.97] text-xs font-medium text-white inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 shrink-0 disabled:opacity-60"
                >
                  <ArrowsClockwise
                    size={14}
                    weight="bold"
                    className={
                      checkingAgenda
                        ? "animate-spin"
                        : "group-hover:rotate-90 transition-transform duration-300"
                    }
                  />
                  <span>{locale === "am" ? "አጀንዳ አድስ" : "Refresh"}</span>
                </button>
              </div>

              <span className="text-xs text-sky-50/85">
                {locale === "am"
                  ? "በተመዘገበው ቦታ (GPS) አዲስ ስብሰባ ማስጀመር ይችላሉ"
                  : "Launch directly with GPS verification"}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* FAST 4-ACTION COMMAND STRIP */}
      <section
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-card-enter"
        style={{ animationDelay: "50ms" }}
      >
        <button
          type="button"
          onClick={() =>
            isMeetingActive ? setHubOpen(true) : handleOpenStart(pendingSlides[0])
          }
          className="group text-left rounded-2xl bg-[#005894] hover:bg-[#004A7A] active:scale-[0.985] border border-[#05386B] text-white p-4 flex flex-col justify-between gap-3 transition-[background-color,transform] duration-150"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-white/15 text-white flex items-center justify-center">
              {isMeetingActive ? (
                <Key size={18} weight="fill" />
              ) : (
                <Play size={18} weight="fill" />
              )}
            </span>
            <ArrowRight
              size={15}
              weight="bold"
              className="text-sky-100 group-hover:translate-x-0.5 transition-transform duration-150"
            />
          </div>
          <div>
            <div className="text-sm font-medium text-white font-heading">
              {isMeetingActive
                ? locale === "am"
                  ? "ፈጣን PIN መገኘት"
                  : "Quick PIN Check-In"
                : locale === "am"
                  ? "ስብሰባ አስጀምር"
                  : "Launch Session"}
            </div>
            <div className="text-[11px] text-sky-100 tabular-nums mt-0.5">
              {isMeetingActive
                ? `${verifiedCount}/${roster.length} verified`
                : pendingSlides.length > 0
                  ? locale === "am"
                    ? "በ1 ጠቅታ ይጀምሩ"
                    : "1-tap GPS + QR"
                  : locale === "am"
                    ? "አዲስ ስብሰባ ይጀምሩ"
                    : "Start new session"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/leader/meetings")}
          className="text-left rounded-2xl bg-white hover:border-[#0077BE]/35 active:scale-[0.985] border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-[border-color,transform] duration-150"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center">
              <CalendarBlank size={18} weight="fill" />
            </span>
            <span className="text-lg font-medium text-slate-900 tabular-nums font-heading">
              {pendingSlides.length}
            </span>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900 font-heading">
              {locale === "am" ? "አጀንዳዎችና ስብሰባ" : "Agendas & Sessions"}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {draftMeetings.length > 0
                ? locale === "am"
                  ? `${draftMeetings.length} የተመደቡ`
                  : `${draftMeetings.length} scheduled`
                : topicsWithDocs.length > 0
                  ? locale === "am"
                    ? `${topicsWithDocs.length} ከሰነድ ጋር`
                    : `${topicsWithDocs.length} with guides`
                  : locale === "am"
                    ? "ዝርዝር ክፈት"
                    : "View schedule"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/leader/group")}
          className="text-left rounded-2xl bg-white hover:border-[#0077BE]/35 active:scale-[0.985] border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-[border-color,transform] duration-150"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center">
              <UsersThree size={18} weight="fill" />
            </span>
            <span className="text-lg font-medium text-slate-900 tabular-nums font-heading">
              {roster.length}
            </span>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900 font-heading">
              {locale === "am" ? "የቤተሰብ አባላት" : "Family Members"}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {isFamilyOptimal
                ? locale === "am"
                  ? "11–35 ተሟልቷል"
                  : "11–35 standard met"
                : `${roster.length}/35 standard`}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/leader/reports")}
          className="text-left rounded-2xl bg-white hover:border-[#0077BE]/35 active:scale-[0.985] border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-[border-color,transform] duration-150"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center">
              <FileText size={18} weight="fill" />
            </span>
            <span className="text-lg font-medium text-slate-900 tabular-nums font-heading">
              {reportsCount}
            </span>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900 font-heading">
              {locale === "am" ? "የተላኩ ሪፖርቶች" : "Reports Submitted"}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {locale === "am" ? "PDF & ማህደር ክፈት" : "History & PDF"}
            </div>
          </div>
        </button>
      </section>

      {/* MAIN WORKSPACE — Member roster hidden on mobile homepage (< lg) */}
      <div
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-card-enter"
        style={{ animationDelay: "100ms" }}
      >
        {/* LEFT (Desktop only - 7 cols): Searchable Quick Check-In / Member Directory */}
        <section className="hidden lg:block lg:col-span-7 bg-white rounded-2xl border border-slate-900/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-900/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-medium text-slate-900 font-heading">
                {isMeetingActive
                  ? locale === "am"
                    ? "ፈጣን የአባላት መገኘት ምዝገባ"
                    : "Quick Member Check-In"
                  : locale === "am"
                    ? "የቤተሰብ አባላት ዝርዝር"
                    : "Family Roster Snapshot"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isMeetingActive
                  ? locale === "am"
                    ? "ለማረጋገጥ አባሉ ላይ 'PIN' የሚለውን ይጫኑ"
                    : "Tap Mark PIN next to any member to verify"
                  : locale === "am"
                    ? "የPIN ዝግጁነትና ንቁ አባላት ሁኔታ"
                    : "Member status & 4-digit PIN readiness"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/leader/group")}
              className="text-xs font-medium text-[#0077BE] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
            >
              <span>
                {locale === "am"
                  ? `ሁሉንም (${roster.length})`
                  : `View all (${roster.length})`}
              </span>
              <CaretRight size={13} weight="bold" />
            </button>
          </div>

          <div className="px-5 pt-3.5 pb-2">
            <div className="flex items-center gap-2.5 h-10 px-3 rounded-lg bg-[#F5F8FC] border border-slate-900/[0.08] focus-within:bg-white focus-within:border-[#0077BE] transition-colors">
              <MagnifyingGlass size={15} className="text-slate-400" />
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder={
                  locale === "am"
                    ? "በስም ወይም መለያ ፈልግ"
                    : "Search member by name or ID"
                }
                className="flex-1 bg-transparent text-xs sm:text-sm outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {filteredRoster.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              {locale === "am" ? "ምንም አባል አልተገኘም" : "No members matched"}
            </div>
          ) : (
            <div className="divide-y divide-slate-900/[0.06]">
              {filteredRoster.slice(0, 7).map((m) => {
                const entry = attendanceMap[m.id];
                const isVerified =
                  entry?.status === "CHECKED_IN" ||
                  entry?.status === "COMPLETED";

                return (
                  <div
                    key={m.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F5F8FC]/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-medium shrink-0 ${
                          isVerified
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-[#E8F4FC] text-[#0077BE]"
                        }`}
                      >
                        {m.full_name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {m.full_name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate tabular-nums">
                          {m.role_in_family || "አባል"} ·{" "}
                          {m.phone_number || m.unique_member_id}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isMeetingActive ? (
                        isVerified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                            <CheckCircle size={13} weight="fill" />
                            <span>
                              {locale === "am" ? "ተገኝቷል" : "Present"}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPinTarget(m)}
                            className="h-8 px-3 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Key size={13} weight="bold" />
                            <span>
                              {locale === "am" ? "PIN አረጋግጥ" : "Mark PIN"}
                            </span>
                          </button>
                        )
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium ${
                            m.has_pin
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                              : "bg-amber-50 text-[#B87D0B] border border-amber-200/80"
                          }`}
                        >
                          <Key size={12} weight="fill" />
                          <span>
                            {m.has_pin
                              ? locale === "am"
                                ? "PIN ዝግጁ"
                                : "PIN ready"
                              : locale === "am"
                                ? "PIN የለውም"
                                : "No PIN"}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT (Full width on mobile, 5 cols on desktop): Dark Prosperity Royal Blue Family Overview */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="relative rounded-2xl bg-[#005894] border border-[#05386B] shadow-sm text-white overflow-hidden">
            <svg
              aria-hidden="true"
              viewBox="0 0 240 240"
              fill="none"
              className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 text-white/[0.11]"
            >
              <circle cx="120" cy="120" r="56" stroke="currentColor" strokeWidth="1" />
              <circle cx="120" cy="120" r="92" stroke="currentColor" strokeWidth="1" />
            </svg>
            <div className="relative z-10 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-medium text-white font-heading">
                  {currentGroup?.name || "የብልጽግና ቤተሰብ"}
                </h3>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums shrink-0 ${
                    isFamilyOptimal
                      ? "bg-white text-[#005894]"
                      : "bg-[#F5C451] text-[#05386B]"
                  }`}
                >
                  {roster.length} / 35
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-sky-50/90">
                  <span>
                    {locale === "am"
                      ? "የብልጽግና መደበኛ ምጣኔ (11–35)"
                      : "Standard capacity (11–35)"}
                  </span>
                  <span className="tabular-nums font-medium text-white">
                    {familyPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isFamilyOptimal ? "bg-emerald-400" : "bg-[#F5C451]"
                    }`}
                    style={{ width: `${familyPct}%` }}
                  />
                </div>
              </div>

              {currentGroup?.meeting_day && (
                <div className="grid grid-cols-1 gap-2 pt-3 border-t border-white/20 text-xs text-sky-50/90">
                  <div className="flex items-center gap-2">
                    <Clock
                      size={14}
                      className="text-sky-100 shrink-0"
                      weight="regular"
                    />
                    <span>
                      {currentGroup.meeting_day}
                      {currentGroup.meeting_time
                        ? ` · ${currentGroup.meeting_time}`
                        : ""}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <VenueLocationCard />
        </aside>
      </div>

      {/* Modals */}
      <TopicDocumentModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      <StartMeetingModal
        open={startModalOpen}
        topic={selectedTopic}
        draftMeeting={selectedDraftMeeting}
        allowCustom={customMeetingOpen}
        onClose={() => {
          setStartModalOpen(false);
          setSelectedTopic(null);
          setSelectedDraftMeeting(null);
          setCustomMeetingOpen(false);
        }}
        onStarted={() => {
          setStartModalOpen(false);
          setSelectedTopic(null);
          setSelectedDraftMeeting(null);
          setCustomMeetingOpen(false);
          refreshDashboard();
          queryClient.invalidateQueries({
            queryKey: ["leader-meetings", groupId],
          });
          setHubOpen(true);
        }}
      />

      <AttendanceHubModal
        open={hubOpen && !pinTarget}
        roster={roster}
        attendanceMap={attendanceMap}
        onClose={() => setHubOpen(false)}
        onSelectPinMember={(m) => setPinTarget(m)}
        onOpenQr={() => {
          setHubOpen(false);
          setQrOpen(true);
        }}
        onRequestEndMeeting={() => {
          setHubOpen(false);
          setEndConfirmOpen(true);
        }}
      />

      <QrBroadcastModal
        open={qrOpen}
        meeting={activeMeeting}
        verifiedCount={verifiedCount}
        totalCount={roster.length}
        onClose={() => setQrOpen(false)}
        onRequestEndMeeting={() => {
          setQrOpen(false);
          setEndConfirmOpen(true);
        }}
      />

      <MemberPinModal
        open={Boolean(pinTarget)}
        member={pinTarget}
        meetingId={activeMeeting?.id}
        latitude={gpsCoords.lat}
        longitude={gpsCoords.lon}
        accuracy={gpsCoords.accuracy}
        onClose={() => setPinTarget(null)}
        onVerified={handlePinVerified}
      />

      <ConfirmDialog
        open={endConfirmOpen}
        title="ስብሰባውን ማጠናቀቅ ይፈልጋሉ?"
        message="በመቀጠል በቀጥታ ካሜራ የታዳሚዎችን ብዛት በAI አረጋግጠው የውይይት ሪፖርቱን ለአስተዳዳሪው ይልካሉ።"
        confirmLabel="ቀጥል (ካሜራ ክፈት)"
        cancelLabel="ይቆይ (ሰርዝ)"
        variant="danger"
        onConfirm={() => {
          setEndConfirmOpen(false);
          setCrowdCameraOpen(true);
        }}
        onCancel={() => setEndConfirmOpen(false)}
      />

      {activeMeeting && currentGroup && (
        <LiveCrowdCameraModal
          open={crowdCameraOpen}
          meetingId={activeMeeting.id}
          groupId={currentGroup.id}
          recordedAttendanceCount={verifiedCount}
          onClose={() => setCrowdCameraOpen(false)}
          onVerified={handleCrowdVerified}
        />
      )}

      <DiscussionReportModal
        open={reportModalOpen}
        initialData={reportInitialData}
        onClose={() => {
          setReportModalOpen(false);
          refreshDashboard();
        }}
        onSubmitted={() => refreshDashboard()}
      />
    </div>
  );
}
