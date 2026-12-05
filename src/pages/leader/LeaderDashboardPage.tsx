import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  CalendarBlank,
  Camera,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Clock,
  FilePdf,
  FileText,
  Key,
  MagnifyingGlass,
  MapPin,
  Play,
  QrCode,
  UsersThree,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { getPreciseLocation } from "@/lib/geo";
import {
  LeaderService,
  type GroupMemberItem,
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
  TopicDocumentModal,
  type TopicDocumentPreview,
} from "@/components/leader/TopicDocumentModal";

export function LeaderDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, member, currentGroup } = useAuth();
  const { locale } = useI18n();
  const { unreadCount } = useNotifications();

  const [slideIndex, setSlideIndex] = useState(0);
  const [rosterSearch, setRosterSearch] = useState("");
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<DiscussionTopic | null>(
    null,
  );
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
    locationName?: string;
  }>({});

  const groupId = currentGroup?.id || "";

  const { data: dashboardData, isLoading } = useQuery({
    queryKey: ["leader-dashboard", groupId],
    enabled: Boolean(groupId),
    queryFn: async () => {
      const [roster, activeTopics, sentReports, activeMeetings] =
        await Promise.all([
          LeaderService.getGroupRoster(groupId),
          DiscussionReportService.getActiveTopics(),
          DiscussionReportService.getGroupReports(groupId),
          LeaderService.getActiveMeetings(groupId),
        ]);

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
                ? new Date(r.check_in_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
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

  // Pre-warm GPS coordinates for PIN audit logging
  useEffect(() => {
    if (!activeMeeting) return;
    getPreciseLocation({ defaultWoreda: currentGroup?.woreda || "" }).then(
      (loc) =>
        setGpsCoords({
          lat: loc.latitude,
          lon: loc.longitude,
          accuracy: loc.accuracy,
          locationName: loc.locationName,
        }),
    );
  }, [activeMeeting, currentGroup?.woreda]);

  const slides = activeMeetings.length > 0 ? activeMeetings : topics;
  const currentSlide =
    slides[Math.min(slideIndex, Math.max(0, slides.length - 1))];
  const isMeetingActive = Boolean(activeMeeting);

  // Resolve attached Admin document either on live meeting or matching topic
  const activeHeroDoc: TopicDocumentPreview | null = useMemo(() => {
    if (isMeetingActive && activeMeeting) {
      if (activeMeeting.document_url) {
        return {
          title: activeMeeting.title,
          documentUrl: activeMeeting.document_url,
          documentName: activeMeeting.document_name,
          documentMimeType: activeMeeting.document_mime_type,
        };
      }
      const matched = topics.find(
        (tp) =>
          (activeMeeting.topic_id && tp.id === activeMeeting.topic_id) ||
          tp.title === activeMeeting.title,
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

    const topicSlide = currentSlide as DiscussionTopic | undefined;
    if (topicSlide?.document_url) {
      return {
        title: topicSlide.title,
        documentUrl: topicSlide.document_url,
        documentName: topicSlide.document_name,
        documentMimeType: topicSlide.document_mime_type,
      };
    }
    return null;
  }, [isMeetingActive, activeMeeting, topics, currentSlide]);

  const ethiopicDay = new Intl.DateTimeFormat("am-ET", {
    calendar: "ethiopic",
    day: "numeric",
  }).format(new Date());
  const ethiopicMonth = new Intl.DateTimeFormat("am-ET", {
    calendar: "ethiopic",
    month: "short",
  }).format(new Date());

  const handleOpenStart = (topic?: DiscussionTopic) => {
    const target = topic || topics[0] || null;
    if (!target) {
      toast.info(
        locale === "am"
          ? "እባክዎ ከአስተዳዳሪ አዲስ የውይይት አጀንዳ እስኪላክ ይጠብቁ"
          : "Waiting for Super Admin to publish an official agenda",
      );
      return;
    }
    setSelectedTopic(target);
    setStartModalOpen(true);
  };

  const handlePinVerified = (memberId: string, createdPinFirst: boolean) => {
    setLocalAttOverride((prev) => ({
      ...prev,
      [memberId]: {
        status: "CHECKED_IN",
        method: "MANUAL_EXCEPTION",
        checkedInAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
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

    const res = await LeaderService.completeMeeting(
      activeMeeting.id,
      "ስብሰባው በተሳካ ሁኔታ ተጠናቋል።",
      member?.id,
    );

    if (!res.success && res.error) {
      toast.error(res.error);
    }

    setReportInitialData({
      groupId: currentGroup.id,
      groupName: currentGroup.name,
      woreda: currentGroup.woreda || "",
      meetingId: activeMeeting.id,
      meetingTitle: activeMeeting.title,
      meetingAgenda: activeMeeting.agenda,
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
        <span className="w-8 h-8 border-2 border-slate-300 border-t-[#113B7B] rounded-full animate-spin" />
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
            <span className="font-medium text-[#113B7B] tabular-nums">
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

      {/* HERO COMMAND CARD — Solid Brand Navy Surface */}
      <section className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white overflow-hidden">
        <div className="p-5 sm:p-6 space-y-5">
          {/* Status + Pager Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              {isMeetingActive ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-xs font-medium text-emerald-100">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>
                    {locale === "am" ? "ቀጥታ ስብሰባ በሂደት ላይ" : "Live session"}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#113B7B] border border-white/10 text-xs font-medium text-blue-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E5B84B]" />
                  <span>
                    {locale === "am" ? "የዕለቱ ይፋዊ አጀንዳ" : "Official agenda"}
                  </span>
                </span>
              )}

              <span className="inline-flex lg:hidden items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.08] border border-white/10 text-[11px] text-slate-200 tabular-nums">
                {ethiopicDay} {ethiopicMonth}
              </span>
            </div>

            {slides.length > 1 && (
              <div className="flex items-center gap-1 bg-white/[0.08] border border-white/10 rounded-lg p-1">
                <button
                  type="button"
                  onClick={() =>
                    setSlideIndex((i) => (i > 0 ? i - 1 : slides.length - 1))
                  }
                  className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center text-white transition-colors"
                  aria-label="Previous"
                >
                  <CaretLeft size={14} weight="bold" />
                </button>
                <span className="text-xs font-mono text-slate-200 px-2 tabular-nums">
                  {slideIndex + 1}/{slides.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSlideIndex((i) => (i + 1) % slides.length)
                  }
                  className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center text-white transition-colors"
                  aria-label="Next"
                >
                  <CaretRight size={14} weight="bold" />
                </button>
              </div>
            )}
          </div>

          {/* Headline & Subtitle */}
          <div className="space-y-1.5 max-w-3xl">
            <h2 className="text-lg sm:text-xl lg:text-2xl font-medium text-white font-heading leading-snug">
              {isMeetingActive
                ? activeMeeting?.title || "የዛሬው ስብሰባ"
                : (currentSlide as DiscussionTopic | undefined)?.title ||
                  (locale === "am"
                    ? "አዲስ የውይይት አጀንዳ ከአስተዳዳሪ በመጠበቅ ላይ"
                    : "Waiting for official agenda from Admin")}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2">
              {isMeetingActive
                ? locale === "am"
                  ? `${verifiedCount} ከ ${roster.length} አባላት በQR ወይም በPIN ተረጋግጠዋል`
                  : `${verifiedCount} of ${roster.length} members checked in via QR or PIN`
                : (currentSlide as DiscussionTopic | undefined)?.description ||
                  (locale === "am"
                    ? "ስብሰባ የሚጀመረው በዋና አስተዳዳሪ የተላከ አጀንዳ ሲኖር ብቻ ነው።"
                    : "Meetings can be launched once Super Admin publishes an agenda.")}
            </p>
          </div>

          {/* Admin Uploaded Document Bar */}
          {activeHeroDoc && (
            <button
              type="button"
              onClick={() => setPreviewDoc(activeHeroDoc)}
              className="w-full sm:w-auto inline-flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[#E5B84B] text-[#0B1D33] flex items-center justify-center shrink-0">
                  <FilePdf size={17} weight="fill" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-slate-300">
                    {locale === "am"
                      ? "ከአስተዳዳሪ የተላከ ሰነድ"
                      : "Admin briefing doc"}
                  </span>
                  <span className="block text-xs font-medium text-white truncate max-w-[220px] sm:max-w-[340px]">
                    {activeHeroDoc.documentName || activeHeroDoc.title}
                  </span>
                </span>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-white text-[#0B1D33] text-xs font-medium shrink-0">
                {locale === "am" ? "ሰነድ አሳይ" : "Open doc"}
              </span>
            </button>
          )}

          {/* Live Progress Strip OR 1-Tap Official Session Launch */}
          {isMeetingActive ? (
            <div className="space-y-3 pt-1">
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200">
                    {locale === "am"
                      ? "የተሳታፊዎች ማረጋገጫ ሂደት"
                      : "Verified attendance progress"}
                  </span>
                  <span className="font-medium text-white tabular-nums">
                    {verifiedCount} / {roster.length} ({attendancePct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
                    style={{ width: `${attendancePct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setHubOpen(true)}
                  className="h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-[#0B1D33] font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Key size={16} weight="bold" />
                  <span>
                    {locale === "am" ? "የመገኘት ማዕከል (PIN)" : "PIN check-in hub"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="h-11 px-4 rounded-lg bg-[#113B7B] hover:bg-[#194A96] border border-white/15 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <QrCode size={16} weight="bold" />
                  <span>{locale === "am" ? "QR ኮድ አሳይ" : "Broadcast QR"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEndConfirmOpen(true)}
                  className="h-11 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#062417] font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Camera size={16} weight="fill" />
                  <span>
                    {locale === "am" ? "አጠናቅ እና ካሜራ" : "Finish & verify"}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={topics.length === 0}
                onClick={() =>
                  handleOpenStart(currentSlide as DiscussionTopic | undefined)
                }
                className="h-11 px-5 rounded-lg bg-white hover:bg-slate-100 text-[#0B1D33] font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play size={15} weight="fill" className="text-[#113B7B]" />
                <span>
                  {locale === "am" ? "ስብሰባ ጀምር" : "Start official session"}
                </span>
              </button>

              {topics.length === 0 && (
                <span className="text-xs text-slate-300">
                  {locale === "am"
                    ? "አዲስ ስብሰባ መፍጠር የሚችለው ዋና አስተዳዳሪ ብቻ ነው"
                    : "Only Super Admin creates meeting agendas"}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* FAST 4-ACTION COMMAND STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            isMeetingActive ? setHubOpen(true) : handleOpenStart(topics[0])
          }
          className="text-left rounded-2xl bg-[#113B7B] hover:bg-[#0D2F64] border border-slate-900/10 text-white p-4 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-white/15 text-white flex items-center justify-center">
              {isMeetingActive ? (
                <Key size={18} weight="fill" />
              ) : (
                <Play size={18} weight="fill" />
              )}
            </span>
            <ArrowRight size={15} weight="bold" className="text-blue-200" />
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
            <div className="text-[11px] text-blue-100 tabular-nums mt-0.5">
              {isMeetingActive
                ? `${verifiedCount}/${roster.length} verified`
                : topics.length > 0
                  ? locale === "am"
                    ? "በ1 ጠቅታ ይጀምሩ"
                    : "1-tap GPS + QR"
                  : locale === "am"
                    ? "አጀንዳ በመጠበቅ ላይ"
                    : "Waiting for agenda"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/leader/meetings")}
          className="text-left rounded-2xl bg-white hover:border-[#113B7B]/40 border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center">
              <CalendarBlank size={18} weight="fill" />
            </span>
            <span className="text-lg font-medium text-slate-900 tabular-nums font-heading">
              {topics.length}
            </span>
          </div>
          <div>
            <div className="text-sm font-medium text-slate-900 font-heading">
              {locale === "am" ? "አጀንዳዎችና ስብሰባ" : "Agendas & Sessions"}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {topicsWithDocs.length > 0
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
          className="text-left rounded-2xl bg-white hover:border-[#113B7B]/40 border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center">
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
          className="text-left rounded-2xl bg-white hover:border-[#113B7B]/40 border border-slate-900/[0.08] p-4 flex flex-col justify-between gap-3 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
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
              className="text-xs font-medium text-[#113B7B] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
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
            <div className="flex items-center gap-2.5 h-10 px-3 rounded-lg bg-[#F5F7FA] border border-slate-900/[0.08] focus-within:bg-white focus-within:border-[#113B7B] transition-colors">
              <MagnifyingGlass size={15} className="text-slate-400" />
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder={
                  locale === "am"
                    ? "በስም ወይም መለያ ፈልግ..."
                    : "Search member by name or ID..."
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
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F5F7FA]/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-medium shrink-0 ${
                          isVerified
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-[#EBF2FC] text-[#113B7B]"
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
                            className="h-8 px-3 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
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

        {/* RIGHT (Full width on mobile, 5 cols on desktop): Group Overview */}
        <aside className="lg:col-span-5 space-y-4">
          {/* Family Overview Dark Navy Card */}
          <div className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-300">
                  {locale === "am" ? "የቤተሰብ መረጃና ምጣኔ" : "Family overview"}
                </div>
                <h3 className="text-base font-medium font-heading mt-0.5">
                  {currentGroup?.name || "የብልጽግና ቤተሰብ"}
                </h3>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums ${
                  isFamilyOptimal
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/25"
                    : "bg-[#C4880D]/25 text-[#FDE68A] border border-[#E5B84B]/25"
                }`}
              >
                {roster.length} / 35
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  {locale === "am"
                    ? "የብልጽግና መደበኛ ምጣኔ (11–35)"
                    : "Standard capacity (11–35)"}
                </span>
                <span className="tabular-nums font-medium text-white">
                  {familyPct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    isFamilyOptimal ? "bg-emerald-400" : "bg-[#E5B84B]"
                  }`}
                  style={{ width: `${familyPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-2 border-t border-white/10 text-xs text-slate-200">
              {currentGroup?.meeting_day && (
                <div className="flex items-center gap-2">
                  <Clock size={14} className="text-[#E5B84B] shrink-0" />
                  <span>
                    {currentGroup.meeting_day}
                    {currentGroup.meeting_time
                      ? ` · ${currentGroup.meeting_time}`
                      : ""}
                  </span>
                </div>
              )}
              {currentGroup?.meeting_place && (
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-[#E5B84B] shrink-0" />
                  <span className="truncate">{currentGroup.meeting_place}</span>
                </div>
              )}
            </div>
          </div>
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
        onClose={() => setStartModalOpen(false)}
        onStarted={() => {
          setStartModalOpen(false);
          refreshDashboard();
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
        locationName={
          activeMeeting?.location_name || gpsCoords.locationName
        }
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
