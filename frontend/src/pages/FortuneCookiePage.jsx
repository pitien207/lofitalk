import { HandIcon, HeartIcon, SparklesIcon } from "lucide-react";
import FortuneCookie from "../components/FortuneCookie";
import { useTranslation } from "../languages/useTranslation";

const STEP_ICONS = [SparklesIcon, HandIcon, HeartIcon];

const FortuneCookiePage = () => {
  const { t } = useTranslation();
  const stepsRaw = t("sidebar.fortune.ritualSteps");
  const steps = Array.isArray(stepsRaw) ? stepsRaw : [];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <FortuneCookie />

        {steps.length > 0 && (
          <section className="rounded-[1.75rem] border border-base-300 bg-base-200 p-5 sm:p-8">
            <h2 className="mb-4 text-lg font-semibold">{t("sidebar.fortune.stepsTitle")}</h2>
            <ol className="grid gap-3 md:grid-cols-3">
              {steps.map((step, index) => {
                const Icon = STEP_ICONS[index % STEP_ICONS.length];
                return (
                  <li
                    key={index}
                    className="flex items-start gap-3 rounded-2xl border border-base-300 bg-base-100 p-4"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-base-content/60">
                        {String(index + 1).padStart(2, "0")}
                      </p>
                      <p className="text-sm text-base-content/80">{step}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
};

export default FortuneCookiePage;
