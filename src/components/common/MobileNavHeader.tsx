import { type ComponentType, useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Bell, List, SignOut, Translate, X } from "@phosphor-icons/react";

export interface MobileNavItem {
  to: string;
  label: string;
  icon: ComponentType<{
    size?: number;
    weight?: "regular" | "fill" | "bold";
    className?: string;
  }>;
}

interface MobileNavHeaderProps {
  brandTitle: string;
  brandSubtitle: string;
  headerTitle: string;
  headerSubtitle: string;
  navItems: MobileNavItem[];
  notificationsPath: string;
  notificationsLabel: string;
  unreadCount: number;
  locale: "am" | "en";
  languageLabel: string;
  onToggleLocale: () => void;
  userInitial: string;
  userName: string;
  userRole: string;
  signOutLabel: string;
  onSignOutClick: () => void;
}

/**
 * Sticky Prosperity Blue mobile header with a hamburger menu button that opens
 * a slide-out navigation drawer (replacing the mobile bottom tab bar).
 */
export function MobileNavHeader({
  brandTitle,
  brandSubtitle,
  headerTitle,
  headerSubtitle,
  navItems,
  notificationsPath,
  notificationsLabel,
  unreadCount,
  locale,
  languageLabel,
  onToggleLocale,
  userInitial,
  userName,
  userRole,
  signOutLabel,
  onSignOutClick,
}: MobileNavHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close drawer automatically after client-side route navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleClose = () => setMenuOpen(false);

  return (
    <>
      <header className="lg:hidden sticky top-0 z-30 bg-[#005894] text-white border-b border-white/[0.12]">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={locale === "am" ? "ምናሌ ክፈት" : "Open menu"}
              aria-expanded={menuOpen}
              className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 flex items-center justify-center text-white shrink-0 transition-colors cursor-pointer"
            >
              <List size={20} weight="bold" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white font-heading truncate leading-tight">
                {headerTitle}
              </div>
              <div className="text-[11px] text-sky-100/80 truncate leading-tight">
                {headerSubtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLocale}
              className="h-8 px-2.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap transition-colors cursor-pointer"
            >
              {locale === "am" ? "EN" : "አማ"}
            </button>
            <NavLink
              to={notificationsPath}
              className="relative w-8 h-8 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 flex items-center justify-center text-white transition-colors"
              aria-label={notificationsLabel}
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

      {/* Mobile Slide-Out Navigation Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={locale === "am" ? "የሞባይል ምናሌ" : "Mobile navigation menu"}
        className={`lg:hidden fixed inset-0 z-50 transition-[visibility] duration-200 ${
          menuOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"
        }`}
      >
        <div
          onClick={handleClose}
          className={`fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-200 ${
            menuOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        <aside
          className={`relative w-[280px] max-w-[85vw] h-full bg-[#005894] text-white border-r border-[#05386B] flex flex-col justify-between shadow-xl transition-transform duration-200 ease-out ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-4 border-b border-white/[0.12] flex items-center justify-between gap-2.5">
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
                    {brandTitle}
                  </div>
                  <div className="text-[11px] text-sky-100/80 truncate">
                    {brandSubtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="w-7 h-7 rounded-full bg-white overflow-hidden ring-1 ring-white/30">
                  <img
                    src="/images/govlogo.jpeg"
                    alt="Prosperity Party"
                    className="w-full h-full object-cover rounded-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={locale === "am" ? "ምናሌ ዝጋ" : "Close menu"}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>
            </div>

            <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={handleClose}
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
                          size={18}
                          weight={isActive ? "fill" : "regular"}
                          className={
                            isActive ? "text-white" : "text-sky-200/80"
                          }
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                    )}
                  </NavLink>
                );
              })}

              <NavLink
                to={notificationsPath}
                onClick={handleClose}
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
                        size={18}
                        weight={isActive ? "fill" : "regular"}
                        className={isActive ? "text-white" : "text-sky-200/80"}
                      />
                      <span className="truncate">{notificationsLabel}</span>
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

          <div className="p-3 border-t border-white/[0.12] space-y-2.5">
            <button
              type="button"
              onClick={onToggleLocale}
              className="w-full h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs text-sky-50 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Translate size={15} weight="bold" className="text-sky-100" />
                <span>{languageLabel}</span>
              </span>
              <span className="text-white font-medium">
                {locale === "am" ? "አማርኛ" : "English"}
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0074CC] border border-white/20 text-white flex items-center justify-center font-medium text-xs shrink-0">
                  {userInitial}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">
                    {userName}
                  </div>
                  <div className="text-[11px] text-sky-100/75 truncate">
                    {userRole}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onSignOutClick();
                }}
                title={signOutLabel}
                aria-label={signOutLabel}
                className="w-8 h-8 rounded-lg text-sky-100 hover:text-white hover:bg-red-500/25 flex items-center justify-center transition-colors cursor-pointer"
              >
                <SignOut size={16} weight="bold" />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
