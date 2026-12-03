import { useEffect, useState } from "react";

export const workspaceLanguageKey = "smartQueueDashboardLanguage";

export function usePreferredLanguage(storageKey) {
  const [language, setLanguage] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) === "en" ? "en" : "et";
    } catch {
      return "et";
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(storageKey, language);
    } catch {
      // The selected language still works for the current page.
    }
  }, [language, storageKey]);

  return [language, setLanguage];
}
