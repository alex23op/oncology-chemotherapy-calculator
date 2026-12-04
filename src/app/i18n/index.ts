// Romanian only (decision of 04.12.2026). ro.json is the dictionary of the current app
// (732 keys), extracted from it on 04.12.2026; it is now the editable source of the texts.
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ro from "./ro.json";

i18n.use(initReactI18next).init({
  resources: { ro: { translation: ro } },
  lng: "ro",
  fallbackLng: "ro",
  supportedLngs: ["ro"],
  interpolation: { escapeValue: false },
});

export default i18n;
