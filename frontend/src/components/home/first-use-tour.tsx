import { EditorHelpDialog } from "@/components/notes/editor-help-dialog";
import { primaryBtnClass, secondaryBtnClass } from "@/components/shared/component-card";
import { useAuth } from "@/contexts/auth-context";
import { usePreferences } from "@/contexts/preferences-context";
import { useTranslations } from "@/i18n";
import { useEffect, useState } from "react";

const TOUR_STEPS = [0, 1, 2] as const;

export function homeTourStorageKey(userId: number): string {
  return `okp_home_tour_done_${userId}`;
}

/**
 * UI Principle 7: 3-step non-blocking first-use tour on the Home page only.
 * Persists per user (both localStorage and PUT /me/preferences) and never
 * reappears after completion or dismissal.
 */
export function FirstUseHomeTour() {
  const t = useTranslations("platform");
  const { user } = useAuth();
  const { preferences, setPreferences } = usePreferences();

  const [step, setStep] = useState(0);
  const [hidden, setHidden] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (!user) {
      setHidden(true);
      return;
    }
    let locallyDone = false;
    try {
      locallyDone = localStorage.getItem(homeTourStorageKey(user.id)) === "1";
    } catch {
      locallyDone = false;
    }
    const serverDone = Boolean(user.preferences?.home_tour_completed || preferences.home_tour_completed);
    setHidden(locallyDone || serverDone);
  }, [user, preferences.home_tour_completed]);

  const dismissTour = () => {
    setHidden(true);
    if (user) {
      try {
        localStorage.setItem(homeTourStorageKey(user.id), "1");
      } catch {
        /* ignore storage limits */
      }
      void setPreferences({ home_tour_completed: true }).catch(() => {
        /* localStorage already prevents reappearing offline */
      });
    }
  };

  if (hidden) {
    return helpOpen ? <EditorHelpDialog onClose={() => setHelpOpen(false)} /> : null;
  }

  return (
    <>
      <section
        aria-label={t("home.tour.badge")}
        className="mb-6 rounded-2xl border border-brand-200 bg-brand-50/70 p-5 shadow-xs dark:border-brand-500/30 dark:bg-brand-950/20"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-brand-500 px-2.5 py-0.5 text-theme-xs font-semibold text-white">
              {t("home.tour.badge")}
            </span>
            <span className="text-xs font-medium text-brand-700 dark:text-brand-300">
              {t("home.tour.stepLabel", { step: step + 1 })}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissTour}
            className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-gray-500 transition hover:bg-white/80 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white"
          >
            {t("home.tour.skip")}
          </button>
        </div>

        <h2 className="mt-3 text-base font-semibold text-gray-800 dark:text-white">
          {t(`home.tour.steps.${step}.title`)}
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          {t(`home.tour.steps.${step}.body`)}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? "w-6 bg-brand-500" : "w-2 bg-brand-200 dark:bg-brand-800"
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {step === 2 && (
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() => setHelpOpen(true)}
              >
                {t("home.tour.openHelpGuide")}
              </button>
            )}
            {step > 0 && (
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                {t("home.tour.back")}
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                className={primaryBtnClass}
                onClick={() => setStep((s) => Math.min(2, s + 1))}
              >
                {t("home.tour.next")}
              </button>
            ) : (
              <button type="button" className={primaryBtnClass} onClick={dismissTour}>
                {t("home.tour.done")}
              </button>
            )}
          </div>
        </div>
      </section>

      {helpOpen && <EditorHelpDialog onClose={() => setHelpOpen(false)} />}
    </>
  );
}
