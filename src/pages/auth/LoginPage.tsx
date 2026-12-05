import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChartBar,
  Check,
  DeviceMobile,
  Eye,
  EyeSlash,
  LockKey,
  MapPin,
  Microphone,
  QrCode,
  Translate,
  UserCircleGear,
} from "@phosphor-icons/react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import { normalizeEthiopianPhone } from "@/lib/phone";
import { ContactMainLeaderCard } from "@/components/auth/ContactMainLeaderCard";

const SAVED_PHONE_KEY = "comet_saved_phone";

export function LoginPage() {
  const navigate = useNavigate();
  const { t, locale, setLocale } = useI18n();
  const { signIn, user, isLoading } = useAuth();

  const phoneInputRef = useRef<HTMLInputElement>(null);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotCard, setShowForgotCard] = useState(false);

  const isAm = locale === "am";

  useEffect(() => {
    const savedPhone = localStorage.getItem(SAVED_PHONE_KEY);
    if (savedPhone) {
      setPhone(savedPhone);
      setRememberMe(true);
    }
  }, []);

  useEffect(() => {
    if (!isLoading && user) {
      navigate("/leader/dashboard", { replace: true });
    }
  }, [user, isLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!phone.trim() || !password) {
      setErrorMessage(
        isAm
          ? "እባክዎ ስልክ ቁጥር እና የይለፍ ቃል ያስገቡ"
          : "Please enter your phone number and password",
      );
      return;
    }

    setSubmitting(true);
    const res = await signIn(phone.trim(), password, "LEADER");
    setSubmitting(false);

    if (res.error) {
      const lower = res.error.toLowerCase();
      if (
        lower.includes("invalid login credentials") ||
        lower.includes("invalid credentials")
      ) {
        setErrorMessage(t.invalidCredentials);
      } else {
        setErrorMessage(res.error);
      }
      return;
    }

    if (rememberMe) {
      localStorage.setItem(
        SAVED_PHONE_KEY,
        phone.includes("@")
          ? phone.trim()
          : normalizeEthiopianPhone(phone.trim()),
      );
    } else {
      localStorage.removeItem(SAVED_PHONE_KEY);
    }

    navigate("/leader/dashboard", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#005894] lg:bg-white flex flex-col lg:grid lg:grid-cols-2">
      {/* Left Form Column (Desktop) / Compact Prosperity Header + Sheet (Mobile) */}
      <div className="flex flex-col flex-1 min-h-screen lg:justify-between lg:px-14 lg:py-8">
        {/* Mobile Compact Header (< lg) */}
        <div className="lg:hidden bg-[#005894] text-white px-5 pt-4 pb-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white p-0.5 ring-1 ring-white/30 overflow-hidden shrink-0">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <span className="text-sm font-medium text-white font-heading truncate">
                {isAm
                  ? "አቃቂ ቃሊቲ የሴቶች ክንፍ"
                  : "Akaki Kality Women's Wing"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setLocale(isAm ? "en" : "am")}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/20 bg-white/10 text-xs font-medium text-white hover:bg-white/15 transition-colors shrink-0"
            >
              <Translate size={14} weight="regular" />
              <span>{isAm ? "EN" : "አማ"}</span>
            </button>
          </div>

          <h1 className="mt-4 text-xl font-medium leading-snug text-white font-heading">
            {isAm ? "ወደ መለያዎ ይግቡ" : "Leader sign in"}
          </h1>
        </div>

        {/* Desktop Minimal Top Bar (lg+) */}
        <header className="hidden lg:flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full border border-slate-200 bg-white p-0.5 overflow-hidden shrink-0">
              <img
                src="/images/govlogo.jpeg"
                alt="Prosperity Party"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block text-[15px] font-medium text-slate-900 font-heading truncate">
                {isAm
                  ? "አቃቂ ቃሊቲ የሴቶች ክንፍ"
                  : "Akaki Kality Women's Wing"}
              </span>
              <span className="block text-[11px] text-slate-500 truncate">
                {isAm
                  ? "ብልፅግና ፓርቲ · የሴቶች ክንፍ ዘርፍ"
                  : "Prosperity Party · Women's Wing Sector"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLocale(isAm ? "en" : "am")}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-900/10 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors shrink-0"
          >
            <Translate size={14} weight="regular" className="text-slate-500" />
            <span>{isAm ? "EN" : "አማ"}</span>
          </button>
        </header>

        {/* Form Card Body */}
        <div className="flex-1 bg-white rounded-t-3xl lg:rounded-none -mt-3 lg:mt-0 px-5 pt-6 pb-6 sm:px-10 lg:p-0 flex flex-col justify-between lg:justify-center shadow-[0_-4px_16px_rgba(15,23,42,0.08)] lg:shadow-none">
          <main className="w-full max-w-[360px] mx-auto lg:my-auto lg:py-8">
            {/* Desktop Heading */}
            <div className="hidden lg:block space-y-1.5">
              <h1 className="text-[26px] font-medium text-slate-900 font-heading">
                {isAm ? "ወደ መለያዎ ይግቡ" : "Log in to your account"}
              </h1>
              <p className="text-sm text-slate-500">
                {isAm
                  ? "እባክዎ የቤተሰብ መሪ መረጃዎን ያስገቡ"
                  : "Please enter your family leader details"}
              </p>
            </div>

            {errorMessage && (
              <div className="mb-4 lg:mt-5 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg px-3.5 py-2.5">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="lg:mt-7 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-phone"
                  className="block text-[13px] font-medium text-slate-700"
                >
                  {isAm ? "ስልክ ቁጥር" : "Phone number"}
                </label>
                <div className="flex items-center gap-2.5 h-12 lg:h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#0077BE] focus-within:ring-2 focus-within:ring-[#0077BE]/15 transition-colors">
                  <DeviceMobile
                    size={17}
                    className="text-slate-400 shrink-0"
                    weight="regular"
                  />
                  <input
                    id="login-phone"
                    ref={phoneInputRef}
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={isAm ? "0911 22 33 44" : "0911 22 33 44"}
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-medium text-slate-700"
                >
                  {isAm ? "የይለፍ ቃል" : "Password"}
                </label>
                <div className="flex items-center gap-2.5 h-12 lg:h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#0077BE] focus-within:ring-2 focus-within:ring-[#0077BE]/15 transition-colors">
                  <LockKey
                    size={17}
                    className="text-slate-400 shrink-0"
                    weight="regular"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoCapitalize="none"
                    className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="text-slate-400 hover:text-slate-600 p-1 transition-colors"
                    aria-label="Toggle password"
                  >
                    {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5 text-[13px]">
                <button
                  type="button"
                  onClick={() => setRememberMe((r) => !r)}
                  className="inline-flex items-center gap-2 text-slate-600"
                >
                  <span
                    className={`w-4 h-4 rounded-[4px] flex items-center justify-center border transition-colors ${
                      rememberMe
                        ? "bg-[#0077BE] border-[#0077BE] text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {rememberMe && <Check size={11} weight="bold" />}
                  </span>
                  <span>
                    {isAm ? "ለ30 ቀናት አስታውስ" : "Remember for 30 days"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowForgotCard(true)}
                  className="text-[#0077BE] hover:text-[#005294] font-medium hover:underline transition-colors"
                >
                  {isAm ? "የይለፍ ቃል ረሱ?" : "Forgot password"}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting || isLoading}
                className="w-full h-12 lg:h-11 mt-2 rounded-lg bg-[#0077BE] hover:bg-[#005294] active:scale-[0.985] text-white text-sm font-medium flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 disabled:opacity-50"
              >
                {submitting ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>{isAm ? "ግባ" : "Log in"}</span>
                )}
              </button>
            </form>

            {/* Quick Main Leader Support Strip (Mobile & Desktop) */}
            <button
              type="button"
              onClick={() => setShowForgotCard(true)}
              className="w-full mt-5 p-3 rounded-xl bg-[#F5F8FC] hover:bg-[#EBF5FF] border border-slate-900/[0.06] flex items-center gap-3 text-left transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#EBF5FF] text-[#0077BE] flex items-center justify-center shrink-0">
                <UserCircleGear size={18} weight="regular" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-slate-900">
                  {isAm ? "የይለፍ ቃል እገዛ ይፈልጋሉ?" : "Need password assistance?"}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {isAm
                    ? "ዋና መሪዎን እንዴት ማነጋገር እንደሚችሉ ይመልከቱ"
                    : "See how to request a reset from your Main Leader"}
                </div>
              </div>
            </button>
          </main>

          {/* Subtle Footer */}
          <footer className="text-center text-xs text-slate-400 pt-6 lg:hidden">
            {isAm
              ? "ብልፅግና ፓርቲ · አቃቂ ቃሊቲ ክ/ከተማ የሴቶች ክንፍ ዘርፍ"
              : "Prosperity Party · Akaki Kality Sub-City Women's Wing Sector"}
          </footer>
        </div>

        {/* Desktop Subtle Footer */}
        <footer className="hidden lg:block text-center text-xs text-slate-400 pt-4">
          {isAm
            ? "ብልፅግና ፓርቲ · አቃቂ ቃሊቲ ክ/ከተማ የሴቶች ክንፍ ዘርፍ"
            : "Prosperity Party · Akaki Kality Sub-City Women's Wing Sector"}
        </footer>
      </div>

      {/* Right Prosperity Royal Blue Platform Highlights Panel (Desktop lg+) */}
      <div className="hidden lg:flex p-4 pl-0">
        <div className="relative w-full h-full rounded-[20px] bg-[#005894] border border-[#05386B] overflow-hidden flex flex-col justify-between p-10 xl:p-11 text-white select-none">
          <svg
            aria-hidden="true"
            viewBox="0 0 320 320"
            fill="none"
            className="pointer-events-none absolute -right-16 -top-16 w-[280px] h-[280px] text-white/[0.09]"
          >
            <circle cx="160" cy="160" r="72" stroke="currentColor" strokeWidth="1" />
            <circle cx="160" cy="160" r="110" stroke="currentColor" strokeWidth="1" />
            <circle cx="160" cy="160" r="148" stroke="currentColor" strokeWidth="1" />
          </svg>

          <div className="relative z-10 space-y-5 max-w-lg">
            <div className="inline-flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white p-0.5 ring-1 ring-white/30 overflow-hidden shrink-0">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <div className="leading-tight">
                <div className="text-xs font-medium text-white">
                  {isAm
                    ? "ብልፅግና ፓርቲ · አቃቂ ቃሊቲ ክፍለ ከተማ"
                    : "Prosperity Party · Akaki Kality Sub-City"}
                </div>
                <div className="text-[11px] text-[#FFE59A]">
                  {isAm ? "የሴቶች ክንፍ ዘርፍ" : "Women's Wing Sector"}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-[28px] xl:text-[31px] font-medium leading-[1.2] font-heading">
                {isAm
                  ? "የተደራጀ ቤተሰብ፣ የተረጋገጠ ተሳትፎ"
                  : "Organized families, verified meetings"}
              </h2>
              <p className="text-sm text-sky-100/85 leading-relaxed">
                {isAm
                  ? "ለአቃቂ ቃሊቲ ክፍለ ከተማ የሴቶች ክንፍ ዘርፍ የተገነባ ፈጣን የስብሰባ፣ የመገኘትና የሪፖርት ሥርዓት።"
                  : "Built for Akaki Kality Sub-City Women's Wing Sector to run GPS-verified sessions and instant field reports."}
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-3 my-auto py-6">
            {[
              {
                icon: MapPin,
                title: isAm
                  ? "በቋሚ ቦታ (GPS) የሚጀመሩ ስብሰባዎች"
                  : "Venue-Locked Sessions",
                desc: isAm
                  ? "ስብሰባ የሚጀመረውም ሆነ ሪፖርት የሚላከው በተመዘገበው የቤተሰቡ ቦታ ውስጥ ብቻ ነው።"
                  : "Sessions start and submit directly inside each family's registered venue.",
              },
              {
                icon: QrCode,
                title: isAm
                  ? "በየ 25 ሰከንድ QR እና ባለ 4-አሃዝ PIN"
                  : "Rotating QR & 4-Digit PIN",
                desc: isAm
                  ? "ተለዋዋጭ QR ኮድ እና PIN ኮድ የአባላትን ትክክለኛ መገኘት ወዲያውኑ ያረጋግጣሉ።"
                  : "Rotating 25-second QR codes and PIN check-in keep attendance genuine.",
              },
              {
                icon: Microphone,
                title: isAm
                  ? "የፊት ቆጠራ እና የአማርኛ ድምፅ ሪፖርት"
                  : "Camera Headcount + Voice Dictation",
                desc: isAm
                  ? "የቀጥታ ካሜራ የፊት ቆጠራ እና በአማርኛ ድምፅ ወደ ጽሑፍ ሪፖርት ማዘጋጃ አለው።"
                  : "Live camera count checks pair with Amharic voice-to-text report filling.",
              },
              {
                icon: ChartBar,
                title: isAm
                  ? "ቀጥታ የወረዳና ክ/ከተማ ክትትል"
                  : "Sub-City & Woreda Oversight",
                desc: isAm
                  ? "አጀንዳዎች፣ የስብሰባ ቆይታ ሰዓት እና የተፈረሙ ሪፖርቶች በቅጽበት ይደርሳሉ።"
                  : "Official agendas, session timers, and PDF reports sync in real time.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl bg-white/[0.07] border border-white/[0.12] px-4 py-3"
                >
                  <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/15 flex items-center justify-center shrink-0 mt-0.5 text-[#FFE59A]">
                    <Icon size={18} weight="fill" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-white font-heading">
                      {item.title}
                    </div>
                    <p className="text-xs text-sky-100/80 mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="relative z-10 pt-4 border-t border-white/15 flex items-center justify-between text-xs text-sky-100/80">
            <span>
              {isAm ? "ወረዳ 01 – 13 · አቃቂ ቃሊቲ" : "Woreda 01 – 13 · Akaki Kality"}
            </span>
            <span>
              {isAm ? "የሴቶች ክንፍ ዘርፍ" : "Women's Wing Sector"}
            </span>
          </div>
        </div>
      </div>

      {/* Contact Main Leader Modal (Opened on Forgot Password click) */}
      {showForgotCard && (
        <div
          className="fixed inset-0 z-50 bg-[#05386B]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowForgotCard(false)}
        >
          <div
            className="w-full sm:max-w-md animate-sheet-rise [&>div]:rounded-b-none sm:[&>div]:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ContactMainLeaderCard
              initialPhone={phone}
              onClose={() => setShowForgotCard(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
