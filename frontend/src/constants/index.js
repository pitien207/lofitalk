// Themes offered in the settings menu (each must also be listed in tailwind.config.js).
// Swatches are rendered from the real daisyUI colours (ThemeSelector), so nothing here can
// drift out of sync. `dark` groups the list and picks the emoji picker scheme.
export const THEMES = [
  // Custom theme (tailwind.config.js), not daisyUI's built-in lofi.
  { name: "lofi", label: "Lofi", dark: true },
  { name: "coffee", label: "Coffee", dark: true },
  { name: "dark", label: "Dark", dark: true },
  { name: "night", label: "Night", dark: true },
  { name: "dim", label: "Dim", dark: true },
  { name: "dracula", label: "Dracula", dark: true },
  { name: "sunset", label: "Sunset", dark: true },
  { name: "forest", label: "Forest", dark: true },
  { name: "light", label: "Light", dark: false },
  { name: "cupcake", label: "Cupcake", dark: false },
  { name: "valentine", label: "Valentine", dark: false },
  { name: "retro", label: "Retro", dark: false },
  { name: "nord", label: "Nord", dark: false },
];

export const DEFAULT_THEME = "coffee";

export const isKnownTheme = (name) => THEMES.some((theme) => theme.name === name);

export const isDarkTheme = (name) =>
  THEMES.find((theme) => theme.name === name)?.dark ?? false;

export const LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Mandarin",
  "Japanese",
  "Korean",
  "Hindi",
  "Russian",
  "Portuguese",
  "Arabic",
  "Italian",
  "Turkish",
  "Dutch",
];

export const LANGUAGE_TO_FLAG = {
  english: "gb",
  spanish: "es",
  french: "fr",
  german: "de",
  mandarin: "cn",
  japanese: "jp",
  korean: "kr",
  hindi: "in",
  russian: "ru",
  portuguese: "pt",
  arabic: "sa",
  italian: "it",
  turkish: "tr",
  dutch: "nl",
};
