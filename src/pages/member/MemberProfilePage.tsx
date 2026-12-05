import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CaretRight,
  IdentificationCard,
  Key,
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
import { ProsperityHeaderCard } from "@/components/common/ProsperityHeaderCard";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EditProfileModal } from "@/components/shared/EditProfileModal";

export function MemberProfilePage() {
  const navigate = useNavigate();
  const { profile, user, member, currentGroup, signOut } = useAuth();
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
      <ProsperityHeaderCard
        leading={
          profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt="Avatar"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover ring-2 ring-white/30 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center text-2xl font-medium shrink-0">
              {(profile?.full_name || user?.email || "M")
                .charAt(0)
                .toUpperCase()}
            </div>
          )
        }
        title={profile?.full_name || user?.email || "አባል"}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} weight="regular" className="text-sky-100" />
            <span>አባል (Member)</span>
          </span>
        }
        actions={
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="h-9 px-3.5 rounded-lg bg-white hover:bg-sky-50 text-[#005F99] inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
          >
            <PencilSimple size={15} weight="bold" />
            <span>
              {locale === "am" ? "መገለጫ እና PIN አድስ" : "Edit Profile & PIN"}
            </span>
          </button>
        }
      />

      {/* Info List */}
      <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-xs">
        <div className="p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center shrink-0">
            <Phone size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs text-slate-500">{t.phoneNumber}</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums">
              {profile?.phone_number || "-"}
            </div>
          </div>
        </div>

        <div className="p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center shrink-0">
            <UsersThree size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs text-slate-500">{t.assignedGroup}</div>
            <div className="text-sm font-semibold text-slate-900">
              {currentGroup?.name || "-"}
            </div>
          </div>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#FEF8EC] border border-amber-200/60 text-[#B87D0B] flex items-center justify-center shrink-0">
              <Key size={18} weight="bold" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.pinLabel}</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums">
                {member?.has_pin ? "•••• (ተመዝግቧል)" : "አልተፈጠረም"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="h-8 px-3 rounded-lg bg-[#FEF8EC] hover:bg-amber-100 border border-amber-200/70 text-[#B87D0B] text-xs font-semibold transition-colors"
          >
            {member?.has_pin ? "ቀይር" : "ፍጠር"}
          </button>
        </div>

        {member?.unique_member_id && (
          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center shrink-0">
              <IdentificationCard size={18} weight="bold" />
            </div>
            <div>
              <div className="text-xs text-slate-500">{t.memberIdBadge}</div>
              <div className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                {member.unique_member_id}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Settings */}
      <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setLocale(locale === "am" ? "en" : "am")}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center">
              <Translate size={18} weight="bold" />
            </span>
            <span className="text-sm font-semibold text-slate-900">
              {t.languagePreference}
            </span>
          </span>
          <span className="text-xs font-semibold text-slate-900">
            {locale === "am" ? "አማርኛ" : "English"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate("/member/notifications")}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
        >
          <span className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#E8F4FC] text-[#0077BE] flex items-center justify-center">
              <Bell size={18} weight="bold" />
            </span>
            <span className="text-sm font-semibold text-slate-900">
              {t.notifications}
            </span>
          </span>
          <span className="flex items-center gap-2">
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-xs font-semibold tabular-nums">
                {unreadCount}
              </span>
            )}
            <CaretRight size={15} className="text-slate-400" />
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setConfirmSignOut(true)}
        className="w-full h-11 rounded-xl bg-white hover:bg-red-50 border border-red-200 text-red-600 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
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
