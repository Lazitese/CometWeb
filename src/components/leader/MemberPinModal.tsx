import { useState } from "react";
import { Check, Compass, Key, ShieldCheck, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { PinPadInput } from "@/components/common/PinPadInput";
import { isValidFourDigitPin, validatePinPair } from "@/lib/pin";
import { cleanDisplayLocation } from "@/lib/geo";
import { LeaderService, type GroupMemberItem } from "@/services/leaderService";

interface MemberPinModalProps {
  open: boolean;
  member: GroupMemberItem | null;
  meetingId?: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  onClose: () => void;
  onVerified: (memberId: string, createdPinFirst: boolean) => void;
}

export function MemberPinModal({
  open,
  member,
  meetingId,
  locationName,
  latitude,
  longitude,
  accuracy,
  onClose,
  onVerified,
}: MemberPinModalProps) {
  const [setupMode, setSetupMode] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || !member) return null;

  const isSettingPin = setupMode || !member.has_pin;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isSettingPin) {
      const check = validatePinPair(pin, confirmPin);
      if (!check.valid) {
        setErrorMsg(
          check.reason === "INVALID_FORMAT"
            ? "እባክዎ 4 አሃዝ ቁጥር ብቻ (0-9) ያስገቡ"
            : "ሁለቱ ባለ 4 አሃዝ PIN ቁጥሮች አይመሳሰሉም",
        );
        return;
      }

      setSubmitting(true);
      const setRes = await LeaderService.setMemberPin(member.id, pin);
      if (!setRes.success) {
        setSubmitting(false);
        setErrorMsg(setRes.error || "PIN ማስቀመጥ አልተቻለም");
        return;
      }

      if (meetingId) {
        const verRes = await LeaderService.verifyMemberPinAttendance({
          meetingId,
          memberId: member.id,
          pin,
          latitude,
          longitude,
          accuracy,
          locationName,
        });
        setSubmitting(false);
        if (!verRes.success) {
          setErrorMsg(verRes.error || "መገኘት ማረጋገጥ አልተሳካም");
          return;
        }
      } else {
        setSubmitting(false);
      }

      toast.success(`${member.full_name} ባለ 4 አሃዝ PIN ተመዝግቧል!`);
      setPin("");
      setConfirmPin("");
      setSetupMode(false);
      onVerified(member.id, true);
      return;
    }

    if (!isValidFourDigitPin(pin)) {
      setErrorMsg("እባክዎ ትክክለኛ ባለ 4 አሃዝ ቁጥር ብቻ ያስገቡ");
      return;
    }

    if (!meetingId) {
      setErrorMsg("ንቁ ስብሰባ አልተገኘም");
      return;
    }

    setSubmitting(true);
    const res = await LeaderService.verifyMemberPinAttendance({
      meetingId,
      memberId: member.id,
      pin,
      latitude,
      longitude,
      accuracy,
      locationName,
    });
    setSubmitting(false);

    if (!res.success) {
      if (res.needsPinSetup) {
        setSetupMode(true);
        setPin("");
        setConfirmPin("");
        setErrorMsg("አባሉ ገና ባለ 4 አሃዝ PIN አልፈጠሩም። እባክዎ አሁን ይፍጠሩ።");
        return;
      }
      setErrorMsg(res.error || "የተሳሳተ PIN ነው");
      return;
    }

    toast.success(`${member.full_name} በPIN ተረጋግጠዋል!`);
    setPin("");
    onVerified(member.id, false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise">
        {/* Prosperity Royal Blue Header */}
        <div className="bg-[#005894] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0086D1] border border-white/20 text-white flex items-center justify-center shrink-0">
              <Key size={17} weight="bold" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-medium font-heading truncate">
                {isSettingPin
                  ? "ባለ 4 አሃዝ PIN መፍጠሪያ"
                  : "የአባል 4-አሃዝ PIN ማረጋገጫ"}
              </h3>
              <p className="text-xs text-sky-100/80 tabular-nums truncate">
                {member.full_name} • {member.unique_member_id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPin("");
              setConfirmPin("");
              setErrorMsg(null);
              setSetupMode(false);
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 pb-safe sm:pb-6">
          {locationName && (
            <div className="flex items-center gap-2 bg-[#E8F4FC] border border-[#0077BE]/15 rounded-lg px-3 py-2 text-xs text-[#005F99]">
              <Compass size={14} weight="regular" className="text-[#0077BE] shrink-0" />
              <span className="truncate">
                {cleanDisplayLocation(locationName)}
              </span>
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            {isSettingPin
              ? "አባሉ የራሳቸውን ባለ 4 አሃዝ ቁጥር ብቻ (0-9) የሆነ ሚስጥራዊ PIN ይፍጠሩና ያረጋግጡ።"
              : "መገኘታቸውን ለማረጋገጥ አባሉ ባለ 4 አሃዝ PIN ቁጥራቸውን ያስገቡ"}
          </p>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <PinPadInput
              label={isSettingPin ? "አዲስ 4 አሃዝ PIN" : "የአባል 4 አሃዝ PIN"}
              value={pin}
              onChange={setPin}
              showKeypad={!isSettingPin}
              autoFocus
              disabled={submitting}
            />

            {isSettingPin && (
              <PinPadInput
                label="PIN በድጋሚ ያረጋግጡ"
                value={confirmPin}
                onChange={setConfirmPin}
                disabled={submitting}
              />
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {isSettingPin ? (
                    <ShieldCheck size={17} weight="fill" />
                  ) : (
                    <Check size={17} weight="bold" />
                  )}
                  <span>
                    {isSettingPin
                      ? meetingId
                        ? "PIN መዝግብ እና መገኘት አረጋግጥ"
                        : "PIN መዝግብ"
                      : "PIN አረጋግጥ"}
                  </span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
