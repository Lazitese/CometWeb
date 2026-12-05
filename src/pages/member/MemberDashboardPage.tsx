import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  CalendarBlank,
  Clock,
  Key,
  QrCode,
  SealCheck,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { MemberService } from "@/services/memberService";

export function MemberDashboardPage() {
  const navigate = useNavigate();
  const { member, currentGroup } = useAuth();
  const { unreadCount } = useNotifications();

  const { data: meeting, isLoading } = useQuery({
    queryKey: ["member-dashboard", currentGroup?.id, member?.id],
    enabled: Boolean(currentGroup?.id && member?.id),
    queryFn: () =>
      MemberService.getActiveOrUpcomingMeeting(currentGroup!.id, member!.id),
  });

  const isNoMeeting = !meeting;
  const isUpcoming = meeting?.status === "UPCOMING";
  const isActive =
    meeting &&
    (meeting.status === "ACTIVE" || meeting.status === "CHECKOUT_PENDING") &&
    !meeting.hasCheckedIn;
  const isVerified =
    meeting &&
    (meeting.status === "ACTIVE" || meeting.status === "CHECKOUT_PENDING") &&
    meeting.hasCheckedIn;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 truncate">
            {currentGroup?.name || "የብልጽግና ቤተሰብ"}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#0B1D33] font-heading mt-0.5">
            የአባል የዕለቱ መነሻ
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate("/member/notifications")}
          className="hidden lg:inline-flex relative w-10 h-10 rounded-xl bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 items-center justify-center transition-colors shrink-0"
          aria-label="Notifications"
        >
          <Bell size={18} weight="bold" />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white" />
          )}
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 space-y-4">
              <div className="h-4 w-32 bg-slate-200 rounded" />
              <div className="h-7 w-3/4 bg-slate-200 rounded" />
              <div className="h-12 w-full bg-slate-100 rounded-xl" />
            </div>
          ) : isNoMeeting ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8 sm:p-10 text-center space-y-3 shadow-xs">
              <div className="w-14 h-14 rounded-xl bg-[#EEF3F8] border border-slate-200/70 mx-auto flex items-center justify-center text-[#0A3C6E]">
                <CalendarBlank size={28} weight="duotone" />
              </div>
              <h2 className="text-base font-semibold text-[#0B1D33] font-heading">
                ዛሬ ስብሰባ የለም
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                ቀጣዩ የቤተሰብ ስብሰባ በሰብሳቢው ሲጀመር እዚህ መግቢያ ይከፈታል።
              </p>
            </div>
          ) : isUpcoming ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="civic-rule" />
              <div className="p-5 sm:p-6 space-y-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B87D0B]">
                  <Clock size={14} weight="bold" />
                  <span>በቅርብ የሚካሄድ ስብሰባ</span>
                </span>
                <h2 className="text-lg sm:text-xl font-semibold text-[#0B1D33] font-heading">
                  {meeting?.title || "የመደበኛ ስብሰባ"}
                </h2>
                <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 tabular-nums">
                  <CalendarBlank size={16} />
                  <span>
                    {meeting?.actual_start_at
                      ? new Date(meeting.actual_start_at).toLocaleTimeString(
                          "am-ET",
                          { hour: "2-digit", minute: "2-digit" },
                        )
                      : "10:00 — 11:30"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-12 rounded-xl bg-[#0B1D33] hover:bg-[#0A3C6E] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span>ዝርዝሩን ይመልከቱ</span>
                  <ArrowRight size={16} weight="bold" />
                </button>
              </div>
            </div>
          ) : isActive ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="h-[3px] bg-emerald-600" />
              <div className="p-5 sm:p-6 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  <span>አሁን በመካሄድ ላይ ነው</span>
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-semibold text-[#0B1D33] font-heading">
                    {meeting?.title || "የመደበኛ ስብሰባ"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    ተገኝተው በስብሰባው QR ኮድ ወይም በባለ 4 አሃዝ የግል PINዎ መገኘትዎን ያረጋግጡ።
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-12 rounded-xl bg-[#0B1D33] hover:bg-[#0A3C6E] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <QrCode size={18} weight="bold" />
                  <span>የመግቢያ QR ቃኝ</span>
                </button>
              </div>
            </div>
          ) : isVerified ? (
            <div className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-xs">
              <div className="h-[3px] bg-emerald-600" />
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <SealCheck size={22} weight="fill" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-[#0B1D33] font-heading">
                      መግቢያዎ ተረጋግጧል
                    </h2>
                    <p className="text-xs text-slate-500">
                      በስኬት ስብሰባውን ተቀላቅለዋል
                    </p>
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 truncate">
                    {meeting?.title}
                  </span>
                  <span className="text-xs font-medium text-emerald-700 shrink-0">
                    በስብሰባ ላይ
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-11 rounded-xl bg-[#EEF3F8] hover:bg-slate-200/80 border border-slate-200 text-[#0B1D33] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <QrCode size={17} weight="bold" />
                  <span>የመውጫ QR ቃኝ</span>
                </button>
              </div>
            </div>
          ) : null}
        </section>

        {/* Right Column: PIN Pass & History Link */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF8EC] border border-amber-200/70 text-[#B87D0B] flex items-center justify-center shrink-0">
                  <Key size={18} weight="bold" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#0B1D33]">
                    ባለ 4 አሃዝ የመገኘት PIN
                  </div>
                  <div className="text-xs text-slate-500">
                    {member?.has_pin
                      ? "የግል PINዎ ተመዝግቧል"
                      : "PIN ገና አልፈጠሩም"}
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
                  member?.has_pin ? "text-emerald-700" : "text-[#B87D0B]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    member?.has_pin ? "bg-emerald-600" : "bg-[#B87D0B]"
                  }`}
                />
                <span>{member?.has_pin ? "ዝግጁ" : "PIN የለም"}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/member/profile")}
              className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200/70 text-[#0B1D33] text-xs font-semibold transition-colors"
            >
              {member?.has_pin
                ? "PIN ለመቀየር ወደ መገለጫ ሂድ"
                : "አሁን ባለ 4 አሃዝ PIN ፍጠር"}
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate("/member/history")}
            className="w-full text-left bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 p-5 flex items-center justify-between shadow-xs transition-colors"
          >
            <div>
              <div className="text-sm font-semibold text-[#0B1D33]">
                የመገኘት ታሪክ ይመልከቱ
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                ያለፉ ስብሰባዎች እና የቆይታ ሰዓት
              </div>
            </div>
            <ArrowRight size={17} className="text-[#0A3C6E]" weight="bold" />
          </button>
        </aside>
      </div>
    </div>
  );
}
