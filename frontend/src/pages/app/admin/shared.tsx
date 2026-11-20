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
    <div role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <p className="font-medium text-amber-800 dark:text-amber-300">{t("tempPasswordOnce")}</p>
      <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">{t("tempPasswordHint")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-300">
          {username}:
        </span>
        <code className="rounded-lg bg-white px-3 py-1.5 font-mono text-lg font-bold tracking-wider text-gray-900 dark:bg-gray-800 dark:text-white">
          {password}
        </code>
        <button
          type="button"
          onClick={copy}
          className="rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700"
        >
          {copied ? t("copied") : t("copy")}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-white dark:border-gray-600 dark:text-gray-300"
        >
          {t("dismiss")}
        </button>
      </div>
    </div>
  );
}
