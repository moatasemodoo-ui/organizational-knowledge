import { useTranslations } from "@/i18n";
import { useState } from "react";

/**
 * A one-time temporary password, shown ONCE. The administrator must
 * copy it now and deliver it to the registered phone / the verified
 * owner only (in person or by private message / SMS) — it is never
 * shown again by the system.
 */
export function TempPasswordBox({ password, username, onDismiss }: { password: string; username: string; onDismiss: () => void }) {
  const t = useTranslations("admin");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      // Clipboard unavailable — the password is still visible to copy by hand.
    }
  };

  return (
    <div role="status" className="mb-4 rounded-2xl border border-warning-200 bg-warning-50/60 p-5 dark:border-warning-900/40 dark:bg-warning-950/20">
      <p className="font-semibold text-warning-800 dark:text-warning-500">{t("tempPasswordOnce")}</p>
      <p className="mt-1 text-sm text-warning-700 dark:text-warning-500">{t("tempPasswordHint")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-300">
          {username}:
        </span>
        <code className="rounded-lg bg-white px-3 py-1.5 font-mono text-lg font-bold tracking-wider text-gray-900 shadow-theme-xs dark:bg-gray-800 dark:text-white">
          {password}
        </code>
        <button
          type="button"
          onClick={copy}
          className="rounded-xl bg-warning-500 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-warning-600"
        >
          {copied ? t("copied") : t("copy")}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
        >
          {t("dismiss")}
        </button>
      </div>
    </div>
  );
}
