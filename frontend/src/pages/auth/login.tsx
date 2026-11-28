import GridShape from "@/components/shared/grid-shape";
import LanguageSwitcher from "@/components/shared/header/language-switcher";
import ThemeToggleButton from "@/components/shared/header/theme-toggler";
import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import { useTranslations } from "@/i18n";
import { EyeCloseIcon, EyeIcon } from "@/icons";
import { submitResetRequest } from "@/services/auth";
import type { ApiError } from "@/services/auth";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router";

/**
 * Login (username + password, Arabic-first). The account is provisioned
 * by the administrator — there is no self-registration and no email
 * anywhere. A locked account shows how long the lock lasts; a forgotten
 * password is a request to the administrator, never an emailed link.
 *
 * Composition mirrors the Term-1 prototype's auth pages: a split layout
 * with the form column beside a branded brand-950 panel (grid shape,
 * logo tile, platform name), and the theme toggle fixed in the corner.
 * All behaviour — login, error mapping, the reset-request flow — is
 * unchanged.
 */
export default function LoginPage() {
  const t = useTranslations("auth");
  const { user, loading, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const [showReset, setShowReset] = useState(false);
  const [resetName, setResetName] = useState("");
  const [resetPhone, setResetPhone] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  if (loading) {
    return null;
  }

  if (user) {
    return <Navigate to={user.must_change_password ? "/change-password" : "/"} replace />;
  }

  const errorText = (err: ApiError): string => {
    switch (err.code) {
      case "account_locked": {
        const until = err.locked_until ? new Date(err.locked_until).getTime() : 0;
        const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000));
        return t("accountLocked", { minutes });
      }
      case "temp_password_expired":
        return t("tempPasswordExpired");
      case "account_disabled":
        return t("accountDisabled");
      default:
        return t("invalidCredentials");
    }
  };

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await login(username.trim(), password);
    setBusy(false);
    if (!result.ok && result.error) {
      setError(result.error);
    }
  };

  const handleReset = async (event: FormEvent) => {
    event.preventDefault();
    setResetBusy(true);
    try {
      // The answer is always the same generic message, whether the
      // details match or not — nothing leaks about the account.
      await submitResetRequest(username.trim(), resetName.trim(), resetPhone.trim());
      setResetDone(true);
    } catch {
      setResetDone(true);
    } finally {
      setResetBusy(false);
    }
  };

  const labelClass =
    "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";
  const inputClass =
    "h-11 w-full appearance-none rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-brand-800";
  const submitClass =
    "flex h-11 w-full items-center justify-center rounded-xl bg-brand-500 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-600 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:opacity-50 sm:h-12 sm:text-base";
  const linkClass =
    "w-full text-center text-sm text-brand-600 hover:underline dark:text-brand-400";

  return (
    <div className="relative z-1 bg-white p-6 dark:bg-gray-900 sm:p-0">
      <PageMeta title={`${t("loginTitle")} | منصة المعرفة التنظيمية`} description={t("loginSubtitle")} />
      <div className="relative flex h-screen w-full flex-col justify-center dark:bg-gray-900 sm:p-0 lg:flex-row">
        {/* Form column */}
        <div className="flex flex-1 flex-col">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
            <div className="mb-5 sm:mb-8">
              <h1 className="mb-2 text-[30px] leading-[38px] font-bold text-gray-800 dark:text-white sm:text-title-md">
                {t("appName")}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">{t("loginSubtitle")}</p>
            </div>

            {!showReset ? (
              <form onSubmit={handleLogin} className="space-y-4">
                {error && (
                  <div role="alert" className="rounded-xl bg-error-50 p-3 text-sm font-semibold text-error-600 dark:bg-error-950/30 dark:text-error-400">
                    <p>{errorText(error)}</p>
                  </div>
                )}

                <div>
                  <label htmlFor="username" className={labelClass}>
                    {t("username")}
                  </label>
                  <input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className={inputClass}
                    autoComplete="username"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="password" className={labelClass}>
                    {t("password")}
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputClass}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={t("password")}
                      className="absolute top-1/2 end-4 z-30 -translate-y-1/2 cursor-pointer text-gray-500"
                    >
                      {showPassword ? <EyeIcon className="size-5" /> : <EyeCloseIcon className="size-5" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={busy} className={submitClass}>
                  {busy ? t("loggingIn") : t("loginButton")}
                </button>

                <button type="button" onClick={() => setShowReset(true)} className={linkClass}>
                  {t("forgotPassword")}
                </button>
              </form>
            ) : resetDone ? (
              <div>
                <p role="status" className="rounded-xl bg-success-50 p-3 text-sm font-semibold text-success-600 dark:bg-success-950/30 dark:text-success-400">
                  {t("resetSent")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(false);
                    setResetDone(false);
                  }}
                  className={`mt-4 ${linkClass}`}
                >
                  {t("backToLogin")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleReset} className="space-y-4">
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("resetHint")}</p>
                <div>
                  <label htmlFor="reset-username" className={labelClass}>
                    {t("username")}
                  </label>
                  <input
                    id="reset-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="reset-name" className={labelClass}>
                    {t("fullName")}
                  </label>
                  <input
                    id="reset-name"
                    value={resetName}
                    onChange={(e) => setResetName(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="reset-phone" className={labelClass}>
                    {t("phone")}
                  </label>
                  <input
                    id="reset-phone"
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    className={inputClass}
                    inputMode="tel"
                    required
                  />
                </div>
                <button type="submit" disabled={resetBusy} className={submitClass}>
                  {resetBusy ? t("sending") : t("resetSubmit")}
                </button>
                <button type="button" onClick={() => setShowReset(false)} className={linkClass}>
                  {t("backToLogin")}
                </button>
              </form>
            )}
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
