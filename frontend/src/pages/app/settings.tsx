import {
  useBackups,
  useCreateBackup,
  useDeleteBackup,
  useRestoreBackup,
  useSettings,
  useUpdateSettings,
  useUploadLogo,
} from "@/hooks/use-platform";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { useEffect, useState } from "react";
import { Link } from "react-router";

/**
 * Module 11 — ONE settings page, five sections: Organization,
 * Departments (summary + link — managed on their own page), Content,
 * Security, Backup. Admin only (the API enforces it; the route too).
 * There are no email/SMTP settings anywhere, by design.
 */
export default function SettingsPage() {
  const t = useTranslations("platform");
  const settings = useSettings();
  const data = settings.data;

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <h1 className="mb-6 text-2xl font-semibold text-gray-800 dark:text-white">{t("settings.title")}</h1>
      {settings.isLoading && <p className="text-gray-500">…</p>}
      {data && (
        <div className="grid gap-6">
          <OrganizationSection
            orgName={data.organization.org_name}
            defaultLanguage={data.organization.default_language}
            logoPath={data.organization.org_logo_path}
          />
          <section className={sectionClass}>
            <h2 className={titleClass}>{t("settings.sections.departments")}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t("settings.departments.summary", {
                total: data.departments.total,
                active: data.departments.active,
                archived: data.departments.archived,
              })}
            </p>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{t("settings.departments.manage")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/admin/departments" className={linkButtonClass}>
                {t("settings.departments.goToDepartments")}
              </Link>
              <Link to="/admin/templates" className={linkButtonClass}>
                {t("settings.departments.goToTemplates")}
              </Link>
            </div>
            <p className="mt-2 text-xs text-gray-400">{t("settings.departments.templatesNote")}</p>
          </section>
          <NumberSection
            title={t("settings.sections.content")}
            section="content"
            fields={[
              { key: "files_max_mb", label: t("settings.content.filesMaxMb"), value: data.content.files_max_mb },
              { key: "trash_days", label: t("settings.content.trashDays"), value: data.content.trash_days },
            ]}
          />
          <NumberSection
            title={t("settings.sections.security")}
            section="security"
            fields={[
              { key: "password_min_length", label: t("settings.security.passwordMinLength"), value: data.security.password_min_length },
              { key: "login_max_attempts", label: t("settings.security.loginMaxAttempts"), value: data.security.login_max_attempts },
              { key: "login_lock_minutes", label: t("settings.security.loginLockMinutes"), value: data.security.login_lock_minutes },
              { key: "reset_temp_block_attempts", label: t("settings.security.resetTempBlockAttempts"), value: data.security.reset_temp_block_attempts },
              { key: "reset_permanent_block_attempts", label: t("settings.security.resetPermanentBlockAttempts"), value: data.security.reset_permanent_block_attempts },
              { key: "max_sessions", label: t("settings.security.maxSessions"), value: data.security.max_sessions },
            ]}
          />
          <BackupSection />
        </div>
      )}
    </div>
  );
}

const sectionClass =
  "rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900";
const titleClass = "mb-4 font-medium text-gray-800 dark:text-white";
const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-white";
const saveButtonClass =
  "rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50";
const linkButtonClass =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800";

function OrganizationSection({
  orgName,
  defaultLanguage,
  logoPath,
}: {
  orgName: string;
  defaultLanguage: string;
  logoPath: string | null;
}) {
  const t = useTranslations("platform");
  const update = useUpdateSettings();
  const uploadLogo = useUploadLogo();
  const [name, setName] = useState(orgName);
  const [language, setLanguage] = useState(defaultLanguage);

  useEffect(() => setName(orgName), [orgName]);
  useEffect(() => setLanguage(defaultLanguage), [defaultLanguage]);

  return (
    <section className={sectionClass}>
      <h2 className={titleClass}>{t("settings.sections.organization")}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("settings.organization.orgName")}</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("settings.organization.defaultLanguage")}</span>
          <select className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          className={saveButtonClass}
          disabled={update.isPending}
          onClick={() =>
            update.mutate({ section: "organization", values: { org_name: name, default_language: language } })
          }
        >
          {t("settings.save")}
        </button>
        {update.isSuccess && <span className="text-sm text-green-600">{t("settings.saved")}</span>}
      </div>
      <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
        <span className="mb-2 block text-sm text-gray-600 dark:text-gray-300">{t("settings.organization.logo")}</span>
        {logoPath && <p className="mb-2 text-xs text-gray-400">{logoPath}</p>}
        <input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
          className="text-sm"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadLogo.mutate(file);
          }}
        />
        {uploadLogo.isSuccess && <span className="ms-2 text-sm text-green-600">{t("settings.saved")}</span>}
      </div>
    </section>
  );
}

function NumberSection({
  title,
  section,
  fields,
}: {
  title: string;
  section: "content" | "security";
  fields: { key: string; label: string; value: number }[];
}) {
  const t = useTranslations("platform");
  const update = useUpdateSettings();
  const [values, setValues] = useState<Record<string, number>>({});

  useEffect(() => {
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.value])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields.map((f) => f.value).join(",")]);

  return (
    <section className={sectionClass}>
      <h2 className={titleClass}>{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{field.label}</span>
            <input
              type="number"
              className={inputClass}
              value={values[field.key] ?? field.value}
              onChange={(e) => setValues((v) => ({ ...v, [field.key]: Number(e.target.value) }))}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          className={saveButtonClass}
          disabled={update.isPending}
          onClick={() => update.mutate({ section, values })}
        >
          {t("settings.save")}
        </button>
        {update.isSuccess && <span className="text-sm text-green-600">{t("settings.saved")}</span>}
        {update.isError && (
          <span className="text-sm text-red-600">
            {(update.error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? ""}
          </span>
        )}
      </div>
    </section>
  );
}

function BackupSection() {
  const t = useTranslations("platform");
  const { formatDate, formatNumber } = useFormat();
  const backups = useBackups();
  const create = useCreateBackup();
  const restore = useRestoreBackup();
  const remove = useDeleteBackup();
  const [confirming, setConfirming] = useState<string | null>(null);

  const size = (bytes: number) =>
    bytes > 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  return (
    <section className={sectionClass}>
      <h2 className={titleClass}>{t("settings.sections.backup")}</h2>
      <button type="button" className={saveButtonClass} disabled={create.isPending} onClick={() => create.mutate()}>
        {t("settings.backup.create")}
      </button>

      {backups.data && backups.data.length === 0 && (
        <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{t("settings.backup.empty")}</p>
      )}
      {backups.data && backups.data.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-gray-500 dark:text-gray-400">
              <th className="pb-2 text-start font-medium">{t("settings.backup.name")}</th>
              <th className="pb-2 text-start font-medium">{t("settings.backup.size")}</th>
              <th className="pb-2 text-start font-medium">{t("settings.backup.createdAt")}</th>
              <th className="pb-2"></th>
            </tr>
          </thead>
          <tbody>
            {backups.data.map((backup) => (
              <tr key={backup.name} className="border-t border-gray-100 dark:border-gray-800">
                <td className="py-2 font-mono text-xs text-gray-800 dark:text-white" dir="ltr">
                  {backup.name}
                </td>
                <td className="py-2">{size(backup.size)}</td>
                <td className="py-2">{formatDate(backup.created_at)}</td>
                <td className="py-2">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className={linkButtonClass}
                      onClick={() => setConfirming(backup.name)}
                    >
                      {t("settings.backup.restore")}
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
                      onClick={() => remove.mutate(backup.name)}
                    >
                      {t("settings.backup.delete")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-xs text-gray-400">{formatNumber(backups.data?.length ?? 0)}</p>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 dark:bg-gray-900">
            <h3 className="font-medium text-gray-800 dark:text-white">{t("settings.backup.restoreConfirmTitle")}</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{t("settings.backup.restoreConfirmBody")}</p>
            <p className="mt-2 font-mono text-xs text-gray-400" dir="ltr">
              {confirming}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={linkButtonClass} onClick={() => setConfirming(null)}>
                {t("settings.backup.cancel")}
              </button>
              <button
                type="button"
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                disabled={restore.isPending}
                onClick={() =>
                  restore.mutate(confirming, { onSuccess: () => setConfirming(null) })
                }
              >
                {t("settings.backup.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
