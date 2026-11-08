import daisyui from "daisyui";

// LofiTalk's own theme (replaces daisyUI's black-and-white "lofi"): a late-night study
// room - dusk plum walls, warm desk-lamp peach, dusty rose and sage. Every text colour
// passes WCAG AA on all three base colours (base-content 12.8:1, brand red 5.4:1).
// The film grain + lamp glow overlay lives in src/index.css ([data-theme="lofi"]).
const lofi = {
  "color-scheme": "dark",
  primary: "#f4a582",
  "primary-content": "#2b1710",
  secondary: "#d8a7c9",
  "secondary-content": "#2a1626",
  accent: "#93c5b4",
  "accent-content": "#14261f",
  neutral: "#2d2943",
  "neutral-content": "#ece4da",
  "base-100": "#221e33",
  "base-200": "#1b182a",
  "base-300": "#141221",
  "base-content": "#ece4da",
  info: "#8ab4e0",
  success: "#a3d39c",
  warning: "#f2c88a",
  error: "#f0938f",
  // Softer, rounder shapes and slower press animations than the other themes.
  "--rounded-box": "1.25rem",
  "--rounded-btn": "0.875rem",
  "--rounded-badge": "1.9rem",
  "--animation-btn": "0.3s",
  "--animation-input": "0.25s",
  "--btn-focus-scale": "0.97",
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {},
  },
  plugins: [daisyui],
  daisyui: {
    // Keep in sync with THEMES in src/constants/index.js (forest is also used by login/signup).
    // The first entry is the default before the app applies the stored theme.
    themes: [
      "coffee",
      { lofi },
      "dark",
      "night",
      "dim",
      "dracula",
      "sunset",
      "forest",
      "light",
      "cupcake",
      "valentine",
      "retro",
      "nord",
    ],
  },
};
