import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import { useTranslations } from "@/i18n";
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
 */
export default function LoginPage() {
  const t = useTranslations("auth");
  const { user, loading, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 dark:bg-gray-900">
      <PageMeta title={`${t("loginTitle")} | منصة المعرفة التنظيمية`} description={t("loginSubtitle")} />
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
        <h1 className="text-center text-2xl font-bold text-gray-800 dark:text-white">{t("appName")}</h1>
        <p className="mt-2 text-center text-sm text-gray-500 dark:text-gray-400">{t("loginSubtitle")}</p>

        {!showReset ? (
          <form onSubmit={handleLogin} className="mt-8 space-y-4">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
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
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t("password")}
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                autoComplete="current-password"
                required
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">
                {errorText(error)}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-brand-500 px-4 py-2.5 font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {busy ? t("loggingIn") : t("loginButton")}
            </button>

            <button
              type="button"
              onClick={() => setShowReset(true)}
              className="w-full text-center text-sm text-brand-600 hover:underline dark:text-brand-400"
            >
              {t("forgotPassword")}
            </button>
          </form>
        ) : resetDone ? (
          <div className="mt-8">
            <p role="status" className="rounded-lg bg-green-50 px-3 py-3 text-sm text-green-700 dark:bg-green-500/10 dark:text-green-400">
              {t("resetSent")}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowReset(false);
                setResetDone(false);
              }}
              className="mt-4 w-full text-center text-sm text-brand-600 hover:underline dark:text-brand-400"
            >
              {t("backToLogin")}
            </button>
          </div>
        ) : (
          <form onSubmit={handleReset} className="mt-8 space-y-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("resetHint")}</p>
            <div>
              <label htmlFor="reset-username" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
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
              <label htmlFor="reset-name" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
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
              <label htmlFor="reset-phone" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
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
            <button
              type="submit"
              disabled={resetBusy}
              className="w-full rounded-lg bg-brand-500 px-4 py-2.5 font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {resetBusy ? t("sending") : t("resetSubmit")}
            </button>
            <button
              type="button"
              onClick={() => setShowReset(false)}
              className="w-full text-center text-sm text-brand-600 hover:underline dark:text-brand-400"
            >
              {t("backToLogin")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
