import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDots,
  FileText,
  SignOut,
  SquaresFour,
  Translate,
  User,
  UsersThree,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

export function LeaderLayout() {
  const navigate = useNavigate();
  const { profile, currentGroup, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { unreadCount } = useNotifications();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const navItems = [
    { to: "/leader/dashboard", label: t.tabHome, icon: SquaresFour },
    { to: "/leader/meetings", label: t.tabMeetings, icon: CalendarDots },
    { to: "/leader/reports", label: t.tabReports, icon: FileText },
    { to: "/leader/group", label: t.tabGroup, icon: UsersThree },
    { to: "/leader/profile", label: t.tabProfile, icon: User },
  ];

  const handleSignOut = async () => {
    await signOut();
    setConfirmSignOut(false);
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F5F8FC] flex flex-col lg:flex-row">
      {/* Desktop Prosperity Royal Blue Left Rail */}
      <aside className="hidden lg:flex lg:w-[256px] bg-[#005894] text-white flex-col justify-between sticky top-0 h-screen shrink-0 border-r border-[#05386B]">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Lockup */}
          <div className="p-4 border-b border-white/[0.12]">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-white p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src="/images/logo.png"
                    alt="COMET"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white font-heading truncate">
                    COMET
                  </div>
                  <div className="text-[11px] text-sky-100/80 truncate">
                    {currentGroup?.name || t.roleLeader}
                    {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
                  </div>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-white overflow-hidden ring-1 ring-white/30 shrink-0">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 h-10 rounded-lg text-[13px] font-medium whitespace-nowrap transition-[background-color,color] duration-150 ${
                      isActive
                        ? "bg-[#0074CC] text-white"
                        : "text-sky-100/85 hover:bg-white/[0.08] hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        size={17}
                        weight={isActive ? "fill" : "regular"}
                        className={isActive ? "text-white" : "text-sky-200/80"}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                  )}
                </NavLink>
              );
            })}

            <NavLink
              to="/leader/notifications"
              className={({ isActive }) =>
                `flex items-center justify-between px-3 h-10 rounded-lg text-[13px] font-medium whitespace-nowrap transition-[background-color,color] duration-150 ${
                  isActive
                    ? "bg-[#0074CC] text-white"
                    : "text-sky-100/85 hover:bg-white/[0.08] hover:text-white"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Bell
                      size={17}
                      weight={isActive ? "fill" : "regular"}
                      className={isActive ? "text-white" : "text-sky-200/80"}
                    />
                    <span className="truncate">{t.notifications}</span>
                  </span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-white/20 text-white text-[11px] font-medium tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </nav>
        </div>

        {/* Footer Controls */}
        <div className="p-3 border-t border-white/[0.12] space-y-2.5">
          <button
            type="button"
            onClick={() => setLocale(locale === "am" ? "en" : "am")}
            className="w-full h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs text-sky-50 flex items-center justify-between transition-colors"
          >
            <span className="flex items-center gap-2">
              <Translate size={15} weight="bold" className="text-sky-100" />
              <span>{t.language}</span>
            </span>
            <span className="text-white font-medium">
              {locale === "am" ? "አማርኛ" : "English"}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0074CC] border border-white/20 text-white flex items-center justify-center font-medium text-xs shrink-0">
                {profile?.full_name?.charAt(0) || "L"}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {profile?.full_name || "ሰብሳቢ"}
                </div>
                <div className="text-[11px] text-sky-100/75 truncate">
                  {t.roleLeader}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmSignOut(true)}
              title={t.signOutBtn}
              className="w-8 h-8 rounded-lg text-sky-100 hover:text-white hover:bg-red-500/25 flex items-center justify-center transition-colors"
            >
              <SignOut size={16} weight="bold" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#005894] text-white border-b border-white/[0.12]">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img
                src="/images/logo.png"
                alt="COMET"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white font-heading truncate leading-tight">
                {currentGroup?.name || "COMET"}
              </div>
              <div className="text-[11px] text-sky-100/80 truncate leading-tight">
                {profile?.full_name || t.roleLeader}
                {currentGroup?.woreda ? ` · ${currentGroup.woreda}` : ""}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLocale(locale === "am" ? "en" : "am")}
              className="h-8 px-2.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap transition-colors"
            >
              {locale === "am" ? "EN" : "አማ"}
            </button>
            <NavLink
              to="/leader/notifications"
              className="relative w-8 h-8 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 flex items-center justify-center text-white transition-colors"
              aria-label={t.notifications}
            >
              <Bell size={16} weight="regular" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-medium flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-10">
        <div className="max-w-[1200px] mx-auto px-4 py-4 sm:p-6 lg:p-8">
          <Outlet />
        </div>
      </main>

      {/* Mobile Docked Bottom Navigation Bar */}
      <nav
        aria-label="Leader mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-900/[0.08] pb-safe shadow-[0_-1px_3px_rgba(15,23,42,0.04)]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 h-16 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className="flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium whitespace-nowrap transition-colors"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`w-11 h-7 rounded-full flex items-center justify-center transition-[background-color,color,transform] duration-150 ${
                        isActive
                          ? "bg-[#0077BE] text-white"
                          : "text-slate-500"
                      }`}
                    >
                      <Icon size={17} weight={isActive ? "fill" : "regular"} />
                    </span>
                    <span
                      className={`truncate max-w-full leading-none ${
                        isActive ? "text-[#0077BE] font-medium" : "text-slate-500"
                      }`}
                    >
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <ConfirmDialog
        open={confirmSignOut}
        title={t.confirmSignOutTitle}
        message={t.confirmSignOutMessage}
        confirmLabel={t.signOutBtn}
        cancelLabel={t.cancel}
        variant="danger"
        onConfirm={handleSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
