import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import { useTranslations } from "@/i18n";
import { apiErrorMessage, changePassword } from "@/services/auth";
import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";

/**
 * Forced password change: shown after the first login with a one-time
 * temporary password, and whenever the account still uses one. Minimum
 * 8 characters for everyone. Nothing else in the system is reachable
 * until this is done.
 */
export default function ChangePasswordPage() {
  const t = useTranslations("auth");
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 dark:bg-gray-900">
      <PageMeta title={`${t("changePasswordTitle")} | منصة المعرفة التنظيمية`} description={t("mustChangeNotice")} />
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
        <h1 className="text-center text-xl font-bold text-gray-800 dark:text-white">{t("changePasswordTitle")}</h1>
        <p className="mt-2 text-center text-sm text-gray-500 dark:text-gray-400">{t("mustChangeNotice")}</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="current" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {t("currentPassword")}
            </label>
            <input
              id="current"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={inputClass}
              autoComplete="current-password"
              required
            />
          </div>
          <div>
            <label htmlFor="new" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {t("newPassword")}
            </label>
            <input
              id="new"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={inputClass}
              autoComplete="new-password"
              required
            />
            <p className="mt-1 text-xs text-gray-400">{t("newPasswordHint")}</p>
          </div>
          <div>
            <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
              {t("confirmPassword")}
            </label>
            <input
              id="confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
              autoComplete="new-password"
              required
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-brand-500 px-4 py-2.5 font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {busy ? t("saving") : t("changeButton")}
          </button>
        </form>
      </div>
    </div>
  );
}
