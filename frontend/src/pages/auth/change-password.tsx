import GridShape from "@/components/shared/grid-shape";
import LanguageSwitcher from "@/components/shared/header/language-switcher";
import ThemeToggleButton from "@/components/shared/header/theme-toggler";
import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import { useTranslations } from "@/i18n";
import { EyeCloseIcon, EyeIcon } from "@/icons";
import { apiErrorMessage, changePassword } from "@/services/auth";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";

/**
 * Forced password change: shown after the first login with a one-time
 * temporary password, and whenever the account still uses one. Minimum
 * 8 characters for everyone. Nothing else in the system is reachable
 * until this is done.
 *
 * Composition mirrors the login page (stage 1): the same split auth
 * layout — form column beside the branded brand-950 panel — so the
 * forced-change step looks like part of the same sign-in flow. All
 * behaviour is unchanged.
 */
export default function ChangePasswordPage() {
  const t = useTranslations("auth");
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError(t("passwordTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("passwordsDoNotMatch"));
      return;
    }
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      await refreshUser();
      navigate("/", { replace: true });
    } catch (err) {
      const apiError = apiErrorMessage(err);
      setError(apiError.code === "invalid_current_password" ? t("wrongCurrentPassword") : apiError.message);
    } finally {
      setBusy(false);
    }
  };

  const labelClass =
    "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";
  const inputClass =
    "h-11 w-full appearance-none rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-brand-800";
  const submitClass =
    "flex h-11 w-full items-center justify-center rounded-xl bg-brand-500 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-600 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-50 sm:h-12 sm:text-base";

  const eyeButton = (shown: boolean, toggle: () => void) => (
    <button
      type="button"
      onClick={toggle}
      aria-label={t("password")}
      className="absolute top-1/2 end-4 z-30 -translate-y-1/2 cursor-pointer text-gray-500"
    >
      {shown ? <EyeIcon className="size-5" /> : <EyeCloseIcon className="size-5" />}
    </button>
  );

  return (
    <div className="relative z-1 bg-white p-6 dark:bg-gray-900 sm:p-0">
      <PageMeta title={`${t("changePasswordTitle")} | منصة المعرفة التنظيمية`} description={t("mustChangeNotice")} />
      <div className="relative flex h-screen w-full flex-col justify-center dark:bg-gray-900 sm:p-0 lg:flex-row">
        {/* Form column */}
        <div className="flex flex-1 flex-col">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
            <div className="mb-5 sm:mb-8">
              <h1 className="mb-2 text-[30px] leading-[38px] font-bold text-gray-800 dark:text-white sm:text-title-md">
                {t("changePasswordTitle")}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">{t("mustChangeNotice")}</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <p role="alert" className="rounded-xl bg-error-50 p-3 text-sm font-semibold text-error-600 dark:bg-error-950/30 dark:text-error-400">
                  {error}
                </p>
              )}

              <div>
                <label htmlFor="current" className={labelClass}>
                  {t("currentPassword")}
                </label>
                <div className="relative">
                  <input
                    id="current"
                    type={showCurrent ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className={inputClass}
                    autoComplete="current-password"
                    required
                  />
                  {eyeButton(showCurrent, () => setShowCurrent((v) => !v))}
                </div>
              </div>
              <div>
                <label htmlFor="new" className={labelClass}>
                  {t("newPassword")}
                </label>
                <div className="relative">
                  <input
                    id="new"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClass}
                    autoComplete="new-password"
                    required
                  />
                  {eyeButton(showNew, () => setShowNew((v) => !v))}
                </div>
                <p className="mt-1 text-xs text-gray-400">{t("newPasswordHint")}</p>
              </div>
              <div>
                <label htmlFor="confirm" className={labelClass}>
                  {t("confirmPassword")}
                </label>
                <div className="relative">
                  <input
                    id="confirm"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputClass}
                    autoComplete="new-password"
                    required
                  />
                  {eyeButton(showConfirm, () => setShowConfirm((v) => !v))}
                </div>
              </div>

              <button type="submit" disabled={busy} className={submitClass}>
                {busy ? t("saving") : t("changeButton")}
              </button>
            </form>
          </div>
        </div>

        {/* Branded panel */}
        <div className="relative hidden h-full w-full items-center bg-brand-950 lg:grid lg:w-1/2 dark:bg-white/5">
          <div className="relative z-1 flex items-center justify-center">
            <GridShape />
            <div className="flex max-w-md flex-col items-center justify-center px-6 text-center">
              <span className="mb-3 flex size-14 items-center justify-center overflow-hidden rounded-2xl bg-brand-500 shadow-lg sm:size-16">
                <img src="/images/logo/logo-icon.svg" alt="" className="size-14 sm:size-16" />
              </span>
              <span className="text-2xl leading-tight font-bold tracking-tight text-white sm:text-3xl">
                {t("appName")}
              </span>
            </div>
          </div>
        </div>

        <div className="fixed end-6 top-6 z-50 flex items-center gap-2 sm:top-auto sm:bottom-6">
          <LanguageSwitcher />
          <div className="hidden sm:block">
            <ThemeToggleButton />
          </div>
        </div>
      </div>
    </div>
  );
}
