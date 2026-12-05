import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarBlank,
  Camera,
  Check,
  DeviceMobile,
  Eye,
  EyeSlash,
  FileText,
  House,
  Key,
  LockKey,
  MagnifyingGlass,
  QrCode,
  SignOut,
  Translate,
  UserCircleGear,
  UsersThree,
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
    <div className="min-h-screen bg-[#0B1D33] lg:bg-white flex flex-col lg:grid lg:grid-cols-2">
      {/* Left Form Column (Desktop) / Stacked Navy Band + Sheet (Mobile) */}
      <div className="flex flex-col flex-1 min-h-screen lg:justify-between lg:px-14 lg:py-8">
        {/* Mobile Navy Header Band (< lg) */}
        <div className="lg:hidden bg-[#0B1D33] text-white px-5 pt-5 pb-9">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
                <img
                  src="/images/logo.png"
                  alt="COMET"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="leading-tight">
                <span className="block text-base font-medium tracking-tight font-heading">
                  COMET
                </span>
                <span className="block text-[11px] text-slate-300">
                  {isAm ? "የቤተሰብ መሪ ፖርታል" : "Family Leader Portal"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-white p-0.5 overflow-hidden border border-white/20">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <button
                type="button"
                onClick={() => setLocale(isAm ? "en" : "am")}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-white/10 text-xs font-medium text-white hover:bg-white/15 transition-colors"
              >
                <Translate size={14} weight="bold" />
                <span>{isAm ? "EN" : "አማ"}</span>
              </button>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#113B7B] border border-white/10 text-[11px] text-blue-100">
              <span>
                {isAm
                  ? "አቃቂ ቃሊቲ ክ/ከተማ · የሴቶች ክንፍ"
                  : "Akaki Kality · Women's Wing"}
              </span>
            </div>
            <h1 className="text-[22px] font-medium leading-snug text-white font-heading">
              {isAm ? "ወደ መሪ መለያዎ ይግቡ" : "Log in to your account"}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAm
                ? "የስብሰባ ክትትል፣ QR ማረጋገጫ እና የቤተሰብ ሪፖርት መቆጣጠሪያ"
                : "Manage official sessions, verified turnout, and family reports"}
            </p>
          </div>
        </div>

        {/* Desktop Minimal Top Bar (lg+) */}
        <header className="hidden lg:flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/logo.png"
              alt="COMET"
              className="w-7 h-7 object-contain"
            />
            <span className="text-[19px] font-medium tracking-tight text-slate-900 font-heading">
              COMET
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLocale(isAm ? "en" : "am")}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-900/10 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <Translate size={14} weight="bold" className="text-[#113B7B]" />
            <span>{isAm ? "EN" : "አማ"}</span>
          </button>
        </header>

        {/* Form Card Body */}
        <div className="flex-1 bg-white rounded-t-[24px] lg:rounded-none -mt-4 lg:mt-0 px-5 pt-6 pb-6 sm:px-10 lg:p-0 flex flex-col justify-between lg:justify-center shadow-[0_-8px_24px_rgba(11,29,51,0.16)] lg:shadow-none">
          <main className="w-full max-w-[360px] mx-auto lg:my-auto lg:py-8">
            {/* Desktop Heading */}
            <div className="hidden lg:block space-y-1.5">
              <h1 className="text-[26px] font-medium tracking-tight text-slate-900 font-heading">
                {isAm ? "ወደ መለያዎ ይግቡ" : "Log in to your account"}
              </h1>
              <p className="text-sm text-slate-500">
                {isAm
                  ? "እባክዎ የቤተሰብ መሪ መረጃዎን ያስገቡ"
                  : "Please enter your family leader details"}
              </p>
            </div>

            {/* Mobile Form Header Strip */}
            <div className="lg:hidden flex items-center justify-between pb-3 mb-4 border-b border-slate-900/[0.06]">
              <span className="text-sm font-medium text-slate-900">
                {isAm ? "የመሪ መግቢያ" : "Leader credentials"}
              </span>
              <span className="text-[11px] font-medium text-[#113B7B] bg-[#EBF2FC] px-2 py-0.5 rounded">
                {isAm ? "ፈጣን መግቢያ" : "Secure sign in"}
              </span>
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
                <div className="flex items-center gap-2.5 h-12 lg:h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#113B7B] focus-within:ring-2 focus-within:ring-[#113B7B]/15 transition-colors">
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
                <div className="flex items-center gap-2.5 h-12 lg:h-11 px-3.5 rounded-lg border border-slate-900/12 bg-[#F8FAFC] focus-within:bg-white focus-within:border-[#113B7B] focus-within:ring-2 focus-within:ring-[#113B7B]/15 transition-colors">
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
                        ? "bg-[#113B7B] border-[#113B7B] text-white"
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
                  className="text-[#113B7B] hover:text-[#0B1D33] font-medium hover:underline transition-colors"
                >
                  {isAm ? "የይለፍ ቃል ረሱ?" : "Forgot password"}
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting || isLoading}
                className="w-full h-12 lg:h-11 mt-2 rounded-lg bg-[#113B7B] hover:bg-[#0D2F64] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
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
              className="w-full mt-5 p-3 rounded-xl bg-[#F5F7FA] hover:bg-[#ECEFF4] border border-slate-900/[0.06] flex items-center gap-3 text-left transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#EBF2FC] text-[#113B7B] flex items-center justify-center shrink-0">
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
              ? "አቃቂ ቃሊቲ ክ/ከተማ የሴቶች ክንፍ · COMET"
              : "Prosperity Party Women's Wing · COMET Portal"}
          </footer>
        </div>

        {/* Desktop Subtle Footer */}
        <footer className="hidden lg:block text-center text-xs text-slate-400 pt-4">
          {isAm
            ? "አቃቂ ቃሊቲ ክ/ከተማ የሴቶች ክንፍ · የስብሰባና መገኘት ፖርታል"
            : "Prosperity Party Women's Wing · Official COMET Portal"}
        </footer>
      </div>

      {/* Right Solid Navy Brand Showcase Panel + Angled Tablet Preview (Desktop lg+) */}
      <div className="hidden lg:flex p-4 pl-0">
        <div className="relative w-full h-full rounded-[20px] bg-[#0B1D33] border border-slate-900/10 overflow-hidden flex flex-col p-10 xl:p-11 select-none">
          {/* Top Partner Seal & Headline */}
          <div className="relative z-10 max-w-[340px] space-y-4">
            <div className="inline-flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-white p-0.5 ring-1 ring-white/25 overflow-hidden shrink-0">
                <img
                  src="/images/govlogo.jpeg"
                  alt="Prosperity Party"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div className="leading-tight text-white">
                <div className="text-xs font-medium">
                  {isAm ? "ብልፅግና ፓርቲ" : "Prosperity Party"}
                </div>
                <div className="text-[11px] text-slate-300">
                  {isAm ? "አቃቂ ቃሊቲ የሴቶች ክንፍ" : "Akaki Kality Women's Wing"}
                </div>
              </div>
            </div>

            <h2 className="text-[28px] xl:text-[32px] font-medium tracking-tight leading-[1.2] text-white font-heading">
              {isAm ? (
                <>
                  የተደራጀና የተጠናከረ
                  <br />
                  የቤተሰብ ማህበረሰብ
                </>
              ) : (
                <>
                  Empowering stronger
                  <br />
                  communities
                </>
              )}
            </h2>
          </div>

          {/* Tilted Tablet Preview */}
          <div className="relative flex-1 min-h-[420px]">
            <div className="absolute left-[18%] xl:left-[20%] top-[22%] w-[560px] xl:w-[600px] -rotate-[25deg] origin-top-left bg-[#091224] p-2.5 rounded-[24px] shadow-[0_28px_60px_-12px_rgba(4,12,28,0.65)] ring-1 ring-white/15">
              <div className="bg-white rounded-[16px] overflow-hidden flex min-h-[440px] text-slate-900">
                {/* Inside Tablet: Mini Sidebar */}
                <div className="w-[136px] border-r border-slate-100 bg-white p-3 flex flex-col justify-between shrink-0">
                  <div className="space-y-3.5">
                    <div className="flex items-center gap-2 px-1">
                      <img
                        src="/images/logo.png"
                        alt=""
                        className="w-4 h-4 object-contain"
                      />
                      <span className="text-[11px] font-medium text-slate-900">
                        COMET
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <div className="px-2 pb-0.5 text-[9px] font-medium text-slate-400">
                        Workspace
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#EBF2FC] text-[10px] font-medium text-[#113B7B]">
                        <House size={11} weight="fill" />
                        <span>Dashboard</span>
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <UsersThree size={11} />
                        <span>Family Group</span>
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <CalendarBlank size={11} />
                        <span>Meetings</span>
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <FileText size={11} />
                        <span>Reports</span>
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="px-2 pb-0.5 text-[9px] font-medium text-slate-400">
                        Verification
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <QrCode size={11} />
                        <span>Dynamic QR</span>
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <Key size={11} />
                        <span>Member PIN</span>
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <Camera size={11} />
                        <span>Crowd AI</span>
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="px-2 pb-0.5 text-[9px] font-medium text-slate-400">
                        Support
                      </div>
                      <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-500">
                        <Bell size={11} />
                        <span>Notices</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 px-2 py-1 text-[10px] text-slate-400 border-t border-slate-100 pt-2">
                    <SignOut size={11} />
                    <span>Logout</span>
                  </div>
                </div>

                {/* Inside Tablet: Main Workspace */}
                <div className="flex-1 bg-[#F5F7FA] p-3.5 space-y-3 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 bg-white border border-slate-900/[0.08] rounded-md px-2 py-1 text-[9px] text-slate-400 w-32">
                      <MagnifyingGlass size={10} />
                      <span>Search member...</span>
                    </div>
                    <span className="text-[9px] font-medium px-2 py-0.5 rounded bg-[#EBF2FC] text-[#113B7B] shrink-0">
                      ወረዳ 09 · የቤተሰብ መዝገብ
                    </span>
                  </div>

                  <div>
                    <div className="text-[13px] font-medium text-slate-900">
                      Family Session Overview
                    </div>
                    <div className="text-[9px] text-slate-500">
                      Manage official agendas &amp; verified turnout
                    </div>
                  </div>

                  {/* Single Metric Strip */}
                  <div className="bg-white rounded-lg border border-slate-900/[0.08] px-3 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9px] text-slate-500">
                        Session Attendance
                      </div>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-lg font-medium text-slate-900 tabular-nums">
                          18/19
                        </span>
                        <span className="text-[9px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          +6% turnout
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] text-slate-400">
                        AI Headcount
                      </div>
                      <div className="text-[10px] font-medium text-[#113B7B] tabular-nums">
                        18 · Matched
                      </div>
                    </div>
                  </div>

                  {/* Roster Table */}
                  <div className="bg-white rounded-lg border border-slate-900/[0.08] p-2.5 space-y-1.5">
                    <div>
                      <div className="text-[10px] font-medium text-slate-900">
                        Family Attendance Roster
                      </div>
                      <div className="text-[8px] text-slate-400">
                        Recently verified members
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 text-[9px]">
                      {[
                        {
                          initials: "TC",
                          name: "Tsehay Cheru",
                          method: "Auto",
                          status: "Present",
                        },
                        {
                          initials: "MA",
                          name: "Mahder Abraham",
                          method: "QR + GPS",
                          status: "Present",
                        },
                        {
                          initials: "ES",
                          name: "Ethiopia Shimels",
                          method: "4-Digit PIN",
                          status: "Present",
                        },
                        {
                          initials: "SM",
                          name: "Seada Mifta",
                          method: "4-Digit PIN",
                          status: "Present",
                        },
                        {
                          initials: "HG",
                          name: "Hana Getachew",
                          method: "QR + GPS",
                          status: "Present",
                        },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-600 text-[7px] font-medium flex items-center justify-center shrink-0">
                              {row.initials}
                            </span>
                            <span className="font-medium text-slate-800 truncate">
                              {row.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-slate-400">{row.method}</span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[8px] font-medium">
                              {row.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bottom Split Modules Row */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white rounded-lg border border-slate-900/[0.08] p-2">
                      <div className="text-[9px] font-medium text-slate-800">
                        Discussion Report
                      </div>
                      <div className="text-[8px] text-slate-400 mt-0.5">
                        Camera proof ready
                      </div>
                    </div>
                    <div className="bg-white rounded-lg border border-slate-900/[0.08] p-2">
                      <div className="text-[9px] font-medium text-slate-800">
                        Admin Agenda
                      </div>
                      <div className="text-[8px] text-[#113B7B] mt-0.5 font-medium">
                        Document attached
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Contact Main Leader Modal (Opened on Forgot Password click) */}
      {showForgotCard && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1D33]/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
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
