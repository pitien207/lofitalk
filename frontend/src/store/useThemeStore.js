import { create } from "zustand";
import { DEFAULT_THEME, isKnownTheme } from "../constants";

const THEME_KEY = "lofitalk-theme";
const LEGACY_THEME_KEY = "streamify-theme"; // older builds; migrated on first read

const readTheme = () => {
  try {
    const current = localStorage.getItem(THEME_KEY);
    // A theme that is no longer offered falls back to the default.
    if (current) return isKnownTheme(current) ? current : DEFAULT_THEME;
    const legacy = localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy) {
      const migrated = isKnownTheme(legacy) ? legacy : DEFAULT_THEME;
      localStorage.setItem(THEME_KEY, migrated);
      localStorage.removeItem(LEGACY_THEME_KEY);
      return migrated;
    }
  } catch {
    // storage unavailable (private mode): fall back to the default theme
  }
  return DEFAULT_THEME;
};

export const useThemeStore = create((set) => ({
  theme: readTheme(),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore: the theme still applies for this session
    }
    set({ theme });
  },
}));
