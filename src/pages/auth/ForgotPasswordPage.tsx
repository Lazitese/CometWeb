import { useNavigate } from "react-router-dom";
import { Translate } from "@phosphor-icons/react";
import { useI18n } from "@/contexts/I18nContext";
import { ContactMainLeaderCard } from "@/components/auth/ContactMainLeaderCard";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { locale, setLocale } = useI18n();

  return (
    <div className="min-h-screen bg-[#F5F8FC] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 px-5 sm:px-8 border-b border-slate-900/[0.08] bg-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full border border-slate-200 overflow-hidden bg-white p-0.5 shrink-0">
            <img
              src="/images/govlogo.jpeg"
              alt="Prosperity Party"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
          <span className="text-sm sm:text-base font-medium text-slate-900 font-heading truncate">
            {locale === "am"
              ? "አቃቂ ቃሊቲ የሴቶች ክንፍ"
              : "Akaki Kality Women's Wing"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setLocale(locale === "am" ? "en" : "am")}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-900/10 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Translate size={14} weight="bold" className="text-[#0077BE]" />
          <span>{locale === "am" ? "EN" : "አማ"}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md animate-sheet-rise">
          <ContactMainLeaderCard
            showBackLink
            onBackClick={() => navigate("/")}
          />
        </div>
      </main>
    </div>
  );
}
