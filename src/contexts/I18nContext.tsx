import React, { createContext, useContext, useState } from "react";
import { am } from "@/locales/am";
import { en } from "@/locales/en";

export type Locale = "am" | "en";
export type Translations = typeof am;

interface I18nContextType {
  locale: Locale;
  t: Translations;
  setLocale: (locale: Locale) => void;
  isAmharic: boolean;
}

const STORAGE_KEY = "comet_web_locale_v1";

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "am") return saved;
    } catch {
      // ignore
    }
    return "am";
  });

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  return (
    <I18nContext.Provider
      value={{
        locale,
        t: locale === "am" ? am : en,
        setLocale,
        isAmharic: locale === "am",
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextType {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return { locale: "am", t: am, setLocale: () => {}, isAmharic: true };
  }
  return ctx;
}
