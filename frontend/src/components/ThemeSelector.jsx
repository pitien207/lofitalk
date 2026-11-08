import { CheckIcon } from "lucide-react";
import { useThemeStore } from "../store/useThemeStore";
import { THEMES } from "../constants";
import { useTranslation } from "../languages/useTranslation";

const GROUPS = [
  { key: "dark", labelKey: "nav.themeDark", themes: THEMES.filter((theme) => theme.dark) },
  { key: "light", labelKey: "nav.themeLight", themes: THEMES.filter((theme) => !theme.dark) },
];

// The preview carries the theme's own data-theme, so its colours are exactly what the
// app will look like (primary, secondary, accent, text on the theme background).
const ThemePreview = ({ name }) => (
  <span
    data-theme={name}
    className="flex shrink-0 items-center gap-1 rounded-lg border border-base-content/15 bg-base-100 px-1.5 py-1"
    aria-hidden="true"
  >
    <span className="size-2.5 rounded-full bg-primary" />
    <span className="size-2.5 rounded-full bg-secondary" />
    <span className="size-2.5 rounded-full bg-accent" />
    <span className="size-2.5 rounded-full bg-base-content" />
  </span>
);

const ThemeSelector = () => {
  const { theme, setTheme } = useThemeStore();
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      {GROUPS.map((group) => (
        <div key={group.key} className="space-y-1">
          <p className="px-3 pt-1 text-xs font-semibold uppercase tracking-wide opacity-60">
            {t(group.labelKey)}
          </p>
          {group.themes.map((themeOption) => {
            const active = theme === themeOption.name;
            return (
              <button
                key={themeOption.name}
                type="button"
                className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors ${
                  active ? "bg-primary/10 text-primary" : "hover:bg-base-content/5"
                }`}
                onClick={() => setTheme(themeOption.name)}
                aria-pressed={active}
              >
                <ThemePreview name={themeOption.name} />
                <span className="text-sm font-medium">{themeOption.label}</span>
                {active && <CheckIcon className="ml-auto size-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
export default ThemeSelector;
