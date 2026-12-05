import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CaretRight,
  IdentificationCard,
  PencilSimple,
  Phone,
  ShieldCheck,
  SignOut,
  Translate,
  UsersThree,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EditProfileModal } from "@/components/shared/EditProfileModal";

export function LeaderProfilePage() {
  const navigate = useNavigate();
  const { profile, user, currentGroup, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { unreadCount } = useNotifications();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    setConfirmSignOut(false);
    navigate("/", { replace: true });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Solid Brand Navy Profile Hero Card */}
      <div className="rounded-2xl bg-[#0B1D33] border border-slate-900/10 text-white p-5 sm:p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt="Avatar"
              className="w-16 h-16 rounded-2xl object-cover border border-white/25 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#113B7B] border border-white/20 text-white flex items-center justify-center text-2xl font-medium shrink-0">
              {(profile?.full_name || user?.email || "L")
                .charAt(0)
                .toUpperCase()}
            </div>
          )}

          <div className="min-w-0 space-y-1.5">
            <h1 className="text-lg sm:text-xl font-medium text-white truncate font-heading">
              {profile?.full_name || user?.email || "ሰብሳቢ"}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white/12 border border-white/15 text-white text-xs font-medium">
                <ShieldCheck size={13} weight="fill" className="text-[#E5B84B]" />
                <span>{t.roleLeader}</span>
              </span>
              {profile?.unique_member_id && (
                <span className="text-xs text-slate-300 font-mono tabular-nums">
                  {profile.unique_member_id}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditOpen(true)}
          className="h-10 px-3.5 rounded-lg bg-white hover:bg-slate-100 text-[#0B1D33] inline-flex items-center gap-1.5 text-xs font-medium transition-colors shrink-0"
        >
          <PencilSimple size={15} weight="bold" />
          <span className="hidden sm:inline">
            {locale === "am" ? "አድስ" : "Edit"}
          </span>
        </button>
      </div>

      {/* Account Info */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-slate-500 px-1">
          {t.accountInfo}
        </h3>
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] divide-y divide-slate-900/[0.06]">
          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center shrink-0">
              <Phone size={18} weight="bold" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.phoneNumber}</div>
              <div className="text-sm font-medium text-slate-900 tabular-nums">
                {profile?.phone_number ||
                  (locale === "am" ? "አልተመዘገበም" : "Not registered")}
              </div>
            </div>
          </div>

          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center shrink-0">
              <UsersThree size={18} weight="bold" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.assignedGroup}</div>
              <div className="text-sm font-medium text-slate-900">
                {currentGroup?.name || "-"}
              </div>
            </div>
          </div>

          {profile?.unique_member_id && (
            <div className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center shrink-0">
                <IdentificationCard size={18} weight="bold" />
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.memberIdBadge}</div>
                <div className="text-sm font-medium text-slate-900 font-mono tabular-nums">
                  {profile.unique_member_id}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* App Settings */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-slate-500 px-1">
          {t.appSettings}
        </h3>
        <div className="bg-white rounded-2xl border border-slate-900/[0.08] divide-y divide-slate-900/[0.06] overflow-hidden">
          <button
            type="button"
            onClick={() => setLocale(locale === "am" ? "en" : "am")}
            className="w-full p-4 flex items-center justify-between hover:bg-[#F5F7FA] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center">
                <Translate size={18} weight="bold" />
              </span>
              <span className="text-sm font-medium text-slate-900">
                {t.languagePreference}
              </span>
            </span>
            <span className="text-xs font-medium text-[#113B7B]">
              {locale === "am" ? "አማርኛ" : "English"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/leader/notifications")}
            className="w-full p-4 flex items-center justify-between hover:bg-[#F5F7FA] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center">
                <Bell size={18} weight="bold" />
              </span>
              <span className="text-sm font-medium text-slate-900">
                {t.notifications}
              </span>
            </span>
            <span className="flex items-center gap-2">
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-red-600 text-white text-xs font-medium tabular-nums">
                  {unreadCount}
                </span>
              )}
              <CaretRight size={15} className="text-slate-400" />
            </span>
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setConfirmSignOut(true)}
        className="w-full h-11 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-600 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
      >
        <SignOut size={17} weight="bold" />
        <span>{t.signOutBtn}</span>
      </button>

      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} />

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
