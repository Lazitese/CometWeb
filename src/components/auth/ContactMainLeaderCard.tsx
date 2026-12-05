import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ShieldCheck,
  UserCircleGear,
  X,
} from "@phosphor-icons/react";
import { useI18n } from "@/contexts/I18nContext";

interface ContactMainLeaderCardProps {
  initialPhone?: string;
  onClose?: () => void;
  showBackLink?: boolean;
  onBackClick?: () => void;
}

export function ContactMainLeaderCard({
  initialPhone = "",
  onClose,
  showBackLink = false,
  onBackClick,
}: ContactMainLeaderCardProps) {
  const { locale } = useI18n();
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [copied, setCopied] = useState(false);

  const isAm = locale === "am";
  const displayPhone = phoneInput.trim() || "09________";

  const templateMessage = isAm
    ? `ሰላም ዋና መሪ፣ የአቃቂ ቃሊቲ የሴቶች ክንፍ መሪ መለያዬ የይለፍ ቃል ስለተረሳ እባክዎ ለስልክ ቁጥር ${displayPhone} የይለፍ ቃል ያድሱልኝ።`
    : `Hello Main Leader, please reset my Akaki Kality Women's Wing Leader password for registered phone ${displayPhone}.`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(templateMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="bg-white border border-slate-900/[0.08] rounded-2xl overflow-hidden shadow-lg">
      {/* Prosperity Royal Blue Top Band */}
      <div className="bg-[#005894] px-5 py-4 text-white flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0074CC] border border-white/20 flex items-center justify-center shrink-0 mt-0.5">
            <UserCircleGear size={20} weight="regular" className="text-white" />
          </div>
          <div>
            <h2 className="text-base font-medium leading-snug font-heading">
              {isAm ? "ዋና መሪዎን ያነጋግሩ" : "Talk to your Main Leader"}
            </h2>
            <p className="text-xs text-sky-100/80 mt-0.5">
              {isAm
                ? "የይለፍ ቃል ዳግም ማስጀመር በአስተባባሪ በኩል ይከናወናል"
                : "Password resets are handled by your Woreda Main Leader"}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={isAm ? "ዝጋ" : "Close"}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center text-white shrink-0 transition-colors"
          >
            <X size={16} weight="bold" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        {/* Why Notice */}
        <div className="rounded-xl bg-[#F5F8FC] border border-slate-900/[0.06] px-3.5 py-3 flex items-start gap-2.5">
          <ShieldCheck
            size={18}
            weight="fill"
            className="text-[#0077BE] shrink-0 mt-0.5"
          />
          <p className="text-xs text-slate-600 leading-relaxed">
            {isAm
              ? "ለደህንነት ሲባል የቤተሰብ መሪ የይለፍ ቃል በSMS ወይም በኢሜል በራስ-ሰር አይላክም። ዋና መሪዎ ወይም የወረዳ አስተባባሪ አዲስ ጊዜያዊ የይለፍ ቃል በአስተዳዳሪ ፖርታል ውስጥ ያዘጋጅልዎታል።"
              : "For account security, leader passwords are not sent automatically by email or SMS. Ask your Woreda Coordinator or Main Leader to issue a fresh password from the Admin portal."}
          </p>
        </div>

        {/* 3 Clear Steps */}
        <div className="space-y-2.5">
          <div className="text-xs font-medium text-slate-800">
            {isAm ? "የሚከተሉትን 3 ደረጃዎች ይከተሉ" : "Follow these steps"}
          </div>
          <ol className="space-y-2 text-xs text-slate-600">
            {[
              isAm
                ? "የተመዘገቡበትን ስልክ ቁጥር እና ሙሉ ስምዎን ለዋና መሪዎ ይስጡ"
                : "Share your registered phone number and full name with your Main Leader",
              isAm
                ? "ዋና መሪዎ በአስተዳዳሪ ፖርታል አዲስ የይለፍ ቃል ያዘጋጅልዎታል"
                : "Your Main Leader resets your login credential in the Coordinator portal",
              isAm
                ? "በተሰጠዎት አዲስ የይለፍ ቃል ወደ ፖርታሉ ተመልሰው ይግቡ"
                : "Sign back in here using your phone number and new password",
            ].map((step, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 bg-white border border-slate-900/[0.06] rounded-lg px-3 py-2"
              >
                <span className="w-5 h-5 rounded-md bg-[#EBF5FF] text-[#0077BE] text-[11px] font-medium flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <span className="leading-relaxed pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Copyable Request Template */}
        <div className="space-y-2 pt-1 border-t border-slate-900/[0.06]">
          <label className="block text-xs font-medium text-slate-700">
            {isAm
              ? "ለዋና መሪ መላኪያ መልዕክት ያዘጋጁ"
              : "Prepare reset message for your Main Leader"}
          </label>
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder={isAm ? "ስልክ ቁጥርዎን ያስገቡ (09...)" : "Your phone (09...)"}
            className="w-full h-10 px-3 rounded-lg border border-slate-900/12 bg-[#F8FAFC] focus:bg-white focus:border-[#0077BE] outline-none text-sm text-slate-900 tabular-nums"
          />

          <div className="rounded-xl bg-[#F5F8FC] border border-slate-900/[0.06] p-3 text-xs text-slate-700 leading-relaxed select-all">
            {templateMessage}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 h-10 rounded-lg bg-[#0077BE] hover:bg-[#005294] active:scale-[0.985] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150"
            >
              {copied ? (
                <>
                  <Check size={15} weight="bold" />
                  <span>{isAm ? "መልዕክቱ ተቀድቷል" : "Message copied"}</span>
                </>
              ) : (
                <>
                  <Copy size={15} weight="regular" />
                  <span>
                    {isAm ? "መልዕክቱን ቅዳ" : "Copy message to send"}
                  </span>
                </>
              )}
            </button>

            {(showBackLink || onClose) && (
              <button
                type="button"
                onClick={onBackClick ?? onClose}
                className="h-10 px-4 rounded-lg border border-slate-900/12 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft size={14} weight="bold" />
                <span>{isAm ? "ወደ መግቢያ" : "Back"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
