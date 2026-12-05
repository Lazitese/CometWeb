import { useState } from "react";
import { Compass, Key, Phone, ShieldCheck, User, UserPlus, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { PinPadInput } from "@/components/common/PinPadInput";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { validatePinPair } from "@/lib/pin";
import { LeaderService, type GroupMemberItem } from "@/services/leaderService";

interface RegisterMemberModalProps {
  open: boolean;
  groupId: string;
  woredaDefault?: string;
  currentMemberCount: number;
  onClose: () => void;
  onSuccess: (member: GroupMemberItem) => void;
}

const FAMILY_ROLES = [
  "አባል",
  "ሰብሳቢ",
  "ም/ሰብሰብ",
  "ፖለቲካ ዘርፍ",
  "አደረጃጀት ዘርፍ",
  "ፋይናንስ ዘርፍ",
  "ገንዘብ ያዥ",
  "ህ/ ፀሀፊ",
];

export function RegisterMemberModal({
  open,
  groupId,
  woredaDefault = "",
  currentMemberCount,
  onClose,
  onSuccess,
}: RegisterMemberModalProps) {
  const [fullName, setFullName] = useState("");
  const [grandfatherName, setGrandfatherName] = useState("");
  const [phone, setPhone] = useState("");
  const [woreda, setWoreda] = useState(woredaDefault);
  const [gender, setGender] = useState<"F" | "M">("F");
  const [age, setAge] = useState("");
  const [ethnicity, setEthnicity] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [educationType, setEducationType] = useState("");
  const [membershipYear, setMembershipYear] = useState("");
  const [membershipLevel, setMembershipLevel] = useState("ሙሉ አባል");
  const [roleInFamily, setRoleInFamily] = useState("አባል");
  const [monthlyFee, setMonthlyFee] = useState("6");

  // 4-Digit Numeric PIN Creation & Confirmation (replaces signatures)
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [showOverLimitConfirm, setShowOverLimitConfirm] = useState(false);

  if (!open) return null;

  const resetForm = () => {
    setFullName("");
    setGrandfatherName("");
    setPhone("");
    setAge("");
    setEthnicity("");
    setEducationLevel("");
    setEducationType("");
    setMembershipYear("");
    setMembershipLevel("ሙሉ አባል");
    setRoleInFamily("አባል");
    setMonthlyFee("6");
    setPin("");
    setConfirmPin("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const executeRegistration = async () => {
    setShowOverLimitConfirm(false);
    setSubmitting(true);
    try {
      const res = await LeaderService.registerMemberInGroup({
        groupId,
        fullName: fullName.trim(),
        grandfatherName: grandfatherName.trim() || undefined,
        phone: phone.trim() || undefined,
        woreda: woreda.trim() || undefined,
        gender,
        age: age ? parseInt(age, 10) : undefined,
        ethnicity: ethnicity.trim() || undefined,
        educationLevel: educationLevel.trim() || undefined,
        educationType: educationType.trim() || undefined,
        membershipYear: membershipYear.trim() || undefined,
        membershipLevel: membershipLevel.trim() || undefined,
        roleInFamily: roleInFamily.trim() || "አባል",
        monthlyFee: monthlyFee ? parseFloat(monthlyFee) : 6,
        pin,
      });

      if (res.member) {
        toast.success(
          `${res.member.full_name} በባለ 4 አሃዝ PIN በተሳካ ሁኔታ ተመዝግበዋል!`,
        );
        resetForm();
        onSuccess(res.member);
      } else {
        toast.error(res.error || "አባል መመዝገብ አልተቻለም");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("እባክዎ ሙሉ ስም ያስገቡ (Please enter member full name)");
      return;
    }

    const pinCheck = validatePinPair(pin, confirmPin);
    if (!pinCheck.valid) {
      toast.error(
        pinCheck.reason === "INVALID_FORMAT"
          ? "እባክዎ ባለ 4 አሃዝ ቁጥር ብቻ (0-9) PIN ይፍጠሩ"
          : "ሁለቱ ባለ 4 አሃዝ PIN ቁጥሮች አይመሳሰሉም",
      );
      return;
    }

    if (currentMemberCount >= 35) {
      setShowOverLimitConfirm(true);
      return;
    }

    executeRegistration();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#004878]/55 backdrop-blur-[2px] p-0 sm:p-4"
        onClick={handleClose}
      >
        <div
          className="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-xl border border-slate-900/[0.08] animate-sheet-rise"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Prosperity Royal Blue Header */}
          <div className="bg-[#005894] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0077BE] border border-white/15 flex items-center justify-center shrink-0">
                <UserPlus size={18} weight="bold" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-medium font-heading truncate">
                  አዲስ አባል መመዝገብ
                </h3>
                <p className="text-xs text-slate-300 truncate">
                  የብልጽግና ቤተሰብ አባል ምዝገባ እና የPIN መፍጠሪያ
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <div className="px-5 py-2.5 bg-[#FEF8EC] border-b border-amber-200/70 text-xs text-amber-900 font-medium tabular-nums shrink-0">
            በአንድ የብልጽግና ቤተሰብ ውስጥ የአባላት ብዛት ከ11 – 35 መሆን አለበት (አሁን:{" "}
            <b>{currentMemberCount}</b>)
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 pb-safe sm:pb-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ሙሉ ስም *
                </label>
                <div className="flex items-center gap-2 border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] focus-within:bg-white focus-within:border-[#0077BE] transition-colors">
                  <User size={15} className="text-slate-400" />
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="ስም ከአባት"
                    className="flex-1 bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የአያት ስም
                </label>
                <input
                  value={grandfatherName}
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  placeholder="የአያት ስም"
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] focus:bg-white focus:border-[#0077BE] text-sm outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                በቤተሰብ ያለው ኃላፊነት (ሚና)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FAMILY_ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleInFamily(r)}
                    className={`px-3 h-8 rounded-lg text-xs font-medium border transition-colors ${
                      roleInFamily === r
                        ? "bg-[#0077BE] text-white border-[#0077BE]"
                        : "bg-[#F5F7FA] text-slate-600 border-slate-900/[0.08] hover:bg-slate-200/70"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ጾታ
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: "F", label: "ሴት" },
                      { id: "M", label: "ወንድ" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGender(g.id)}
                      className={`h-10 rounded-lg text-xs font-medium border transition-colors ${
                        gender === g.id
                          ? "bg-[#0077BE] text-white border-[#0077BE]"
                          : "bg-[#F5F7FA] text-slate-600 border-slate-900/[0.08]"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ዕድሜ
                </label>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="25"
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE] tabular-nums"
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ብሄር
                </label>
                <input
                  value={ethnicity}
                  onChange={(e) => setEthnicity(e.target.value)}
                  placeholder="አማራ፣ ኦሮሞ..."
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የትምህርት ደረጃ
                </label>
                <input
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  placeholder="8፣ 10፣ 12"
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የትምህርት ዓይነት
                </label>
                <input
                  value={educationType}
                  onChange={(e) => setEducationType(e.target.value)}
                  placeholder="ቀለም፣ ሙያ"
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የአባልነት ዘመን
                </label>
                <input
                  value={membershipYear}
                  onChange={(e) => setMembershipYear(e.target.value)}
                  placeholder="2014"
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የአባልነት ደረጃ
                </label>
                <input
                  value={membershipLevel}
                  onChange={(e) => setMembershipLevel(e.target.value)}
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  የወርሃዊ መዋጮ
                </label>
                <input
                  type="number"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  className="w-full border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] text-sm outline-none focus:bg-white focus:border-[#0077BE] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ስልክ ቁጥር
                </label>
                <div className="flex items-center gap-2 border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] focus-within:bg-white focus-within:border-[#0077BE]">
                  <Phone size={15} className="text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09..."
                    className="flex-1 bg-transparent text-sm outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ወረዳ
              </label>
              <div className="flex items-center gap-2 border border-slate-900/12 rounded-lg px-3 h-10 bg-[#F5F7FA] focus-within:bg-white focus-within:border-[#0077BE]">
                <Compass size={15} weight="regular" className="text-slate-400" />
                <input
                  value={woreda}
                  onChange={(e) => setWoreda(e.target.value)}
                  placeholder="ወረዳ"
                  className="flex-1 bg-transparent text-sm outline-none"
                />
              </div>
            </div>

            {/* 4-Digit Numeric PIN Enrollment Section */}
            <div className="rounded-xl bg-[#E8F4FC] border border-[#0077BE]/15 p-4 space-y-4">
              <div className="flex items-center gap-2.5">
                <Key size={17} color="#0077BE" weight="bold" />
                <div>
                  <h4 className="text-sm font-medium text-slate-900">
                    የአባሉ ባለ 4 አሃዝ የመገኘት PIN *
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    አባሉ በስብሰባ ወቅት መገኘታቸውን የሚያረጋግጡበት ባለ 4 አሃዝ ቁጥር ብቻ (0-9) ይፍጠሩ።
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <PinPadInput
                  label="ደረጃ 1: ባለ 4 አሃዝ PIN"
                  value={pin}
                  onChange={setPin}
                />
                <PinPadInput
                  label="ደረጃ 2: PIN በድጋሚ ያረጋግጡ"
                  value={confirmPin}
                  onChange={setConfirmPin}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-[#0077BE] hover:bg-[#005F99] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <ShieldCheck size={17} weight="fill" />
                  <span>አባሉን እና PIN መዝግብ</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={showOverLimitConfirm}
        title="የአባላት ጣሪያ (Limit Alert)"
        message="ይህ ቤተሰብ ከፍተኛው 35 አባላት ሞልቷል። አሁንም መመዝገብ ይፈልጋሉ?"
        confirmLabel="ቀጥል"
        cancelLabel="ሰርዝ"
        onConfirm={executeRegistration}
        onCancel={() => setShowOverLimitConfirm(false)}
      />
    </>
  );
}
