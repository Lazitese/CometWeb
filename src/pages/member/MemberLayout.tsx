import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarCheck,
  House,
  QrCode,
  SignOut,
  Translate,
  User,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

export function MemberLayout() {
  const navigate = useNavigate();
  const { profile, currentGroup, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { unreadCount } = useNotifications();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const navItems = [
    { to: "/member/dashboard", label: t.tabHome, icon: House },
    { to: "/member/scan", label: t.tabScan, icon: QrCode },
    { to: "/member/history", label: t.tabHistory, icon: CalendarCheck },
    { to: "/member/profile", label: t.tabProfile, icon: User },
  ];

  const handleSignOut = async () => {
    await signOut();
    setConfirmSignOut(false);
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 xl:w-[272px] bg-white border-r border-slate-200/80 flex-col justify-between sticky top-0 h-screen shrink-0">
        <div className="flex flex-col flex-1 min-h-0">
          <div className="civic-rule shrink-0" />
          <div className="p-4 space-y-6 flex-1 overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
                  <img
                    src="/images/logo.png"
                    alt="COMET"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#005894] font-heading truncate">
                    COMET አባል
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {currentGroup?.name || "የብልጽግና ቤተሰብ"}
                  </div>
                </div>
              </div>
              <img
                src="/images/govlogo.jpeg"
                alt="Prosperity"
                className="w-7 h-7 rounded-full object-contain border border-slate-200/80 shrink-0"
              />
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 h-10 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-[#E8F4FC] text-[#005894] font-semibold border border-slate-200/80"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          size={18}
                          weight={isActive ? "fill" : "regular"}
                          className={
                            isActive ? "text-[#0077BE]" : "text-slate-500"
                          }
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}

              <NavLink
                to="/member/notifications"
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 h-10 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#E8F4FC] text-[#005894] font-semibold border border-slate-200/80"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Bell
                        size={18}
                        weight={isActive ? "fill" : "regular"}
                        className={
                          isActive ? "text-[#0077BE]" : "text-slate-500"
                        }
                      />
                      <span className="truncate">{t.notifications}</span>
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-semibold tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </nav>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 space-y-3 bg-slate-50/50">
          <button
            type="button"
            onClick={() => setLocale(locale === "am" ? "en" : "am")}
            className="w-full h-9 px-3 rounded-lg bg-white border border-slate-200/80 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-between transition-colors"
          >
            <span className="flex items-center gap-2">
              <Translate size={15} weight="bold" className="text-[#0077BE]" />
              <span>{t.language}</span>
            </span>
            <span className="text-[#005894] font-semibold">
              {locale === "am" ? "አማርኛ" : "English"}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0077BE] text-white flex items-center justify-center font-semibold text-xs shrink-0">
                {profile?.full_name?.charAt(0) || "M"}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {profile?.full_name || "አባል"}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {t.roleMember}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmSignOut(true)}
              title={t.signOutBtn}
              className="w-8 h-8 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
            >
              <SignOut size={16} weight="bold" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg border border-slate-200 bg-white p-1 flex items-center justify-center shrink-0">
              <img
                src="/images/logo.png"
                alt="COMET"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#005894] font-heading truncate leading-tight">
                {currentGroup?.name || "COMET አባል"}
              </div>
              <div className="text-[11px] text-slate-500 truncate leading-tight">
                {profile?.full_name || t.roleMember}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLocale(locale === "am" ? "en" : "am")}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-[#005894]"
            >
              {locale === "am" ? "EN" : "አማ"}
            </button>
            <NavLink
              to="/member/notifications"
              className="relative w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-700"
              aria-label={t.notifications}
            >
              <Bell size={18} weight="regular" />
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
      <main className="flex-1 min-w-0 pb-24 lg:pb-10">
        <div className="max-w-[1160px] mx-auto px-4 py-4 sm:p-6 lg:p-8">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2 pt-1 pb-safe grid grid-cols-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive ? "text-[#005894] font-semibold" : "text-slate-400"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 w-8 h-0.5 rounded-full bg-[#0077BE]" />
                  )}
                  <Icon size={20} weight={isActive ? "fill" : "regular"} />
                  <span className="truncate max-w-full px-1">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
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
