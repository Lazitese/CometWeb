import { useRef, useState } from "react";
import { Camera, Check, Key, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { normalizeEthiopianPhone } from "@/lib/phone";
import { validatePinPair } from "@/lib/pin";
import { LeaderService } from "@/services/leaderService";
import { PinPadInput } from "@/components/common/PinPadInput";

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export function EditProfileModal({ open, onClose }: EditProfileModalProps) {
  const { profile, member, user, refreshProfile } = useAuth();
  const { locale } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [phoneNumber, setPhoneNumber] = useState(profile?.phone_number || "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    profile?.avatar_url || null,
  );
  const [saving, setSaving] = useState(false);

  // Optional 4-digit PIN setup/change
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);

    try {
      let finalAvatarUrl = profile?.avatar_url || null;

      if (selectedFile) {
        const ext = selectedFile.name.split(".").pop() || "jpg";
        const fileName = `${user.id}-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("avatars")
          .upload(fileName, selectedFile, { upsert: true });

        if (uploadErr) throw uploadErr;

        finalAvatarUrl = supabase.storage
          .from("avatars")
          .getPublicUrl(fileName).data.publicUrl;
      }

      const normalizedPhone = phoneNumber.trim()
        ? normalizeEthiopianPhone(phoneNumber.trim())
        : null;

      const { error: profErr } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone_number: normalizedPhone,
          avatar_url: finalAvatarUrl,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (profErr) throw profErr;

      await supabase
        .from("members")
        .update({
          full_name: fullName.trim(),
          phone_number: normalizedPhone,
          avatar_url: finalAvatarUrl,
          updated_at: new Date().toISOString(),
        })
        .eq("auth_user_id", user.id);

      await refreshProfile();
      toast.success(
        locale === "am" ? "መገለጫው በተሳካ ሁኔታ ታድሷል" : "Profile updated successfully",
      );
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : locale === "am"
            ? "መረጃውን ማደስ አልተቻለም"
            : "Failed to update profile",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async () => {
    if (!member) return;
    const check = validatePinPair(pin, confirmPin);
    if (!check.valid) {
      toast.error(
        check.reason === "INVALID_FORMAT"
          ? locale === "am"
            ? "እባክዎ 4 አሃዝ ቁጥር ብቻ (0-9) ያስገቡ"
            : "PIN must be 4 digits only"
          : locale === "am"
            ? "ሁለቱ ባለ 4 አሃዝ PIN ቁጥሮች አይመሳሰሉም"
            : "PINs do not match",
      );
      return;
    }

    setSavingPin(true);
    const res = await LeaderService.setMemberPin(member.id, pin);
    setSavingPin(false);

    if (!res.success) {
      toast.error(res.error || "Failed to update PIN");
      return;
    }

    setPin("");
    setConfirmPin("");
    await refreshProfile();
    toast.success(
      locale === "am"
        ? "ባለ 4 አሃዝ PINዎ በተሳካ ሁኔታ ተቀምጧል!"
        : "Your 4-digit PIN has been saved!",
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B1D33]/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B1D33] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-base font-medium font-heading">
            {locale === "am" ? "መገለጫ አድስ" : "Edit profile"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 pb-safe sm:pb-6">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            {/* Avatar Picker */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Avatar"
                    className="w-20 h-20 rounded-2xl object-cover border border-slate-900/12"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-[#113B7B] text-white flex items-center justify-center text-2xl font-medium">
                    {(fullName || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-lg bg-[#0B1D33] hover:bg-[#113B7B] text-white flex items-center justify-center border-2 border-white transition-colors"
                >
                  <Camera size={15} weight="bold" />
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {locale === "am" ? "ሙሉ ስም" : "Full name"}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F5F7FA] focus:bg-white focus:border-[#113B7B] outline-none text-sm transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {locale === "am" ? "ስልክ ቁጥር" : "Phone number"}
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="09..."
                className="w-full h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F5F7FA] focus:bg-white focus:border-[#113B7B] outline-none text-sm tabular-nums transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {saving ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Check size={16} weight="bold" />
                  <span>{locale === "am" ? "ለውጡን አስቀምጥ" : "Save profile"}</span>
                </>
              )}
            </button>
          </form>

          {/* 4-Digit Attendance PIN Section */}
          {member && (
            <div className="pt-5 border-t border-slate-900/[0.08] space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#FEF8EC] border border-amber-200/70 text-[#B87D0B] flex items-center justify-center shrink-0">
                  <Key size={17} weight="bold" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-slate-900">
                    {member.has_pin
                      ? locale === "am"
                        ? "ባለ 4 አሃዝ የመገኘት PIN ቀይር"
                        : "Change 4-digit PIN"
                      : locale === "am"
                        ? "ባለ 4 አሃዝ የመገኘት PIN ፍጠር"
                        : "Create 4-digit PIN"}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {locale === "am"
                      ? "በስብሰባ ወቅት መገኘትዎን ለማረጋገጥ 4 አሃዝ ቁጥር ብቻ ይፍጠሩ"
                      : "Numbers only (0-9) for attendance check-in"}
                  </p>
                </div>
              </div>

              <PinPadInput
                label={locale === "am" ? "አዲስ ባለ 4 አሃዝ PIN" : "New 4-digit PIN"}
                value={pin}
                onChange={setPin}
              />
              <PinPadInput
                label={
                  locale === "am" ? "PIN በድጋሚ ያረጋግጡ" : "Confirm 4-digit PIN"
                }
                value={confirmPin}
                onChange={setConfirmPin}
              />

              <button
                type="button"
                onClick={handleSavePin}
                disabled={savingPin}
                className="w-full h-11 rounded-lg bg-[#0B1D33] hover:bg-[#113B7B] text-white font-medium text-sm transition-colors disabled:opacity-50"
              >
                {savingPin
                  ? "..."
                  : locale === "am"
                    ? "ባለ 4 አሃዝ PIN አስቀምጥ"
                    : "Save 4-digit PIN"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
