import { useNavigate } from "react-router-dom";
import {
  Bell,
  CaretLeft,
  Checks,
  UsersThree,
  SealCheck,
  FileText,
  CalendarCheck,
} from "@phosphor-icons/react";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useI18n } from "@/contexts/I18nContext";
import { formatEthiopianDate } from "@/lib/ethiopianDate";
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";

export function NotificationsView() {
  const navigate = useNavigate();
  const { notifications, markAsRead, markAllAsRead, unreadCount } =
    useNotifications();
  const { locale } = useI18n();

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "FAMILY_ALERT":
        return <UsersThree size={20} color="#D97706" weight="duotone" />;
      case "REPORT_SUBMITTED":
        return <SealCheck size={20} color="#059669" weight="duotone" />;
      case "TOPIC_PUBLISHED":
        return <FileText size={20} color="#0077BE" weight="duotone" />;
      case "MEETING":
        return <CalendarCheck size={20} color="#0077BE" weight="duotone" />;
      default:
        return <Bell size={20} color="#0077BE" weight="duotone" />;
    }
  };

  const getNotificationTag = (type: string) => {
    switch (type) {
      case "FAMILY_ALERT":
        return { label: "የአባላት ማስታወሻ", color: "#D97706", bg: "#FFFBEB" };
      case "REPORT_SUBMITTED":
        return { label: "የውይይት ሪፖርት", color: "#059669", bg: "#ECFDF5" };
      case "TOPIC_PUBLISHED":
        return { label: "ይፋዊ አጀንዳ", color: "#005F99", bg: "#E8F4FC" };
      case "MEETING":
        return { label: "ስብሰባ", color: "#0077BE", bg: "#E8F4FC" };
      default:
        return { label: "ማሳወቂያ", color: "#64748B", bg: "#F1F5F9" };
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <ProsperityHeaderCard
        title={
          <span className="inline-flex items-center gap-2">
            <span>{locale === "am" ? "ማሳወቂያዎች" : "Notifications"}</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded bg-white text-[#005F99] text-xs font-medium tabular-nums">
                {unreadCount}
              </span>
            )}
          </span>
        }
        subtitle={
          locale === "am"
            ? "አዳዲስ የስብሰባ፣ የአጀንዳ እና የቤተሰብ ማሳወቂያዎች"
            : "Session, agenda, and family updates"
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-medium transition-colors"
            >
              <CaretLeft size={15} weight="bold" />
              <span>{locale === "am" ? "ተመለስ" : "Back"}</span>
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllAsRead()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white hover:bg-sky-50 text-[#005F99] text-xs font-medium transition-colors"
              >
                <Checks size={15} weight="bold" />
                <span>{locale === "am" ? "ሁሉንም አንብብ" : "Read all"}</span>
              </button>
            )}
          </>
        }
      />

      {notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] p-12 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-xl bg-[#E8F4FC] mx-auto flex items-center justify-center text-[#0077BE]">
            <Bell size={24} weight="duotone" />
          </div>
          <h3 className="text-base font-medium text-slate-900 font-heading">
            {locale === "am" ? "ምንም ማሳወቂያ የለም" : "No notifications"}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            {locale === "am"
              ? "አዳዲስ የስብሰባ፣ የአጀንዳ እና የቤተሰብ ማሳወቂያዎች ሲኖሩ እዚህ ይደርሳሉ።"
              : "New announcements, topics, and meeting alerts appear here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {notifications.map((item) => {
            const isUnread = item.status !== "READ" && !item.read_at;
            const tag = getNotificationTag(item.type);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => isUnread && markAsRead(item.id)}
                className={`text-left rounded-xl p-4 sm:p-5 border transition-colors ${
                  isUnread
                    ? "bg-[#E8F4FC]/70 border-[#0077BE]/25 hover:bg-[#E8F4FC]"
                    : "bg-white border-slate-900/[0.08] hover:bg-[#F5F8FC]"
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center">
                      {getNotificationIcon(item.type)}
                    </div>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                      style={{ color: tag.color, backgroundColor: tag.bg }}
                    >
                      {tag.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                    <span>
                      {formatEthiopianDate(item.created_at, {
                        lang: locale,
                        compact: true,
                      })}
                    </span>
                    {isUnread && (
                      <span className="text-[11px] font-medium text-[#0077BE]">
                        {locale === "am" ? "አዲስ" : "New"}
                      </span>
                    )}
                  </div>
                </div>
                <h4
                  className={`text-sm mb-1 ${
                    isUnread
                      ? "font-semibold text-slate-900"
                      : "font-medium text-slate-700"
                  }`}
                >
                  {item.title}
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {item.body}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
