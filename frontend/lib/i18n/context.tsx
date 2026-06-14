"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { FaDict } from "./fa";
import fa from "./fa";
import en from "./en";

type Locale = "fa" | "en";

interface I18nContextType {
  locale: Locale;
  t: FaDict;
  toggleLocale: () => void;
  setLocale: (l: Locale) => void;
  dir: "rtl" | "ltr";
}

const STORAGE_KEY = "sl-locale";

const I18nContext = createContext<I18nContextType>({
  locale: "fa",
  t: fa,
  toggleLocale: () => {},
  setLocale: () => {},
  dir: "rtl",
});

const DICTIONARIES: Record<Locale, FaDict> = { fa, en };

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("fa");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (stored === "fa" || stored === "en") {
      setLocaleState(stored);
    }
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "fa" ? "en" : "fa");
  }, [locale, setLocale]);

  const value: I18nContextType = {
    locale,
    t: DICTIONARIES[locale],
    toggleLocale,
    setLocale,
    dir: locale === "fa" ? "rtl" : "ltr",
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
