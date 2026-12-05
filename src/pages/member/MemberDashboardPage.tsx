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
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { formatEthiopianTime } from "@/lib/ethiopianDate";
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
import { MemberService } from "@/services/memberService";

export function MemberDashboardPage() {
  const navigate = useNavigate();
  const { member, currentGroup } = useAuth();
  const { locale } = useI18n();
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
      <ProsperityHeaderCard
        title="የአባል የዕለቱ መነሻ"
        subtitle={currentGroup?.name || "የብልጽግና ቤተሰብ"}
        actions={
          <button
            type="button"
            onClick={() => navigate("/member/notifications")}
            className="hidden lg:inline-flex items-center gap-2 h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-medium transition-colors"
            aria-label="Notifications"
          >
            <Bell size={16} weight="regular" />
            <span>ማሳወቂያዎች</span>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-white text-[#005F99] text-[10px] font-medium tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        }
      />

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
              <div className="w-14 h-14 rounded-xl bg-[#E8F4FC] border border-slate-200/70 mx-auto flex items-center justify-center text-[#0077BE]">
                <CalendarBlank size={28} weight="duotone" />
              </div>
              <h2 className="text-base font-medium text-slate-900 font-heading">
                ዛሬ ስብሰባ የለም
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                ቀጣዩ የቤተሰብ ስብሰባ በሰብሳቢው ሲጀመር እዚህ መግቢያ ይከፈታል።
              </p>
            </div>
          ) : isUpcoming ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="p-5 sm:p-6 space-y-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B87D0B]">
                  <Clock size={14} weight="bold" />
                  <span>በቅርብ የሚካሄድ ስብሰባ</span>
                </span>
                <h2 className="text-lg sm:text-xl font-medium text-slate-900 font-heading">
                  {meeting?.title || "የመደበኛ ስብሰባ"}
                </h2>
                <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 tabular-nums">
                  <CalendarBlank size={16} />
                  <span>
                    {meeting?.actual_start_at
                      ? formatEthiopianTime(meeting.actual_start_at, {
                          lang: locale,
                        })
                      : "4:00 — 5:30 ጠዋት"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-12 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span>ዝርዝሩን ይመልከቱ</span>
                  <ArrowRight size={16} weight="bold" />
                </button>
              </div>
            </div>
          ) : isActive ? (
            <div className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-xs">
              <div className="p-5 sm:p-6 space-y-4">
                <div className="text-xs font-medium text-emerald-700">
                  አሁን በመካሄድ ላይ ነው
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-medium text-slate-900 font-heading">
                    {meeting?.title || "የመደበኛ ስብሰባ"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    ተገኝተው በስብሰባው QR ኮድ ወይም በባለ 4 አሃዝ የግል PINዎ መገኘትዎን ያረጋግጡ።
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-12 rounded-xl bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <QrCode size={18} weight="bold" />
                  <span>የመግቢያ QR ቃኝ</span>
                </button>
              </div>
            </div>
          ) : isVerified ? (
            <div className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-xs">
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                    <SealCheck size={22} weight="fill" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-medium text-slate-900 font-heading">
                      መግቢያዎ ተረጋግጧል
                    </h2>
                    <p className="text-xs text-slate-500">
                      በስኬት ስብሰባውን ተቀላቅለዋል
                    </p>
                  </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 flex items-center justify-between gap-2">
                  <span className="font-medium text-sm text-slate-900 truncate">
                    {meeting?.title}
                  </span>
                  <span className="text-xs font-medium text-emerald-700 shrink-0">
                    በስብሰባ ላይ
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/member/scan")}
                  className="w-full h-11 rounded-xl bg-[#E8F4FC] hover:bg-slate-200/80 border border-slate-200 text-slate-900 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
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
                  <div className="text-sm font-medium text-slate-900">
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
                className={`text-xs font-medium shrink-0 ${
                  member?.has_pin ? "text-emerald-700" : "text-[#B87D0B]"
                }`}
              >
                {member?.has_pin ? "ዝግጁ" : "PIN የለም"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/member/profile")}
              className="w-full h-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200/70 text-slate-900 text-xs font-semibold transition-colors"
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
              <div className="text-sm font-semibold text-slate-900">
                የመገኘት ታሪክ ይመልከቱ
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                ያለፉ ስብሰባዎች እና የቆይታ ሰዓት
              </div>
            </div>
            <ArrowRight size={17} className="text-[#0077BE]" weight="bold" />
          </button>
        </aside>
      </div>
    </div>
  );
}
