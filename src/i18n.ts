import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ta from "./locales/ta.json";

const savedLang =
  typeof window !== "undefined" && typeof window.localStorage?.getItem === "function"
    ? window.localStorage.getItem("campusgpt-lang")
    : null;

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ta: { translation: ta },
  },
  lng: savedLang === "ta" ? "ta" : "en",
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
