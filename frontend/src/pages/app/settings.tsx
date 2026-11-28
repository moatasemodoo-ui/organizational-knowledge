import { DepartmentTreeSection } from "@/components/settings/department-tree-section";
import { ReasonField, isValidReason } from "@/components/settings/reason-field";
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
import { apiErrorMessage } from "@/services/auth";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ComponentCard,
  dangerBtnClass,
  dangerOutlineBtnClass,
  formInputClass,
  formLabelClass,
  modalBackdropClass,
  modalPanelClass,
  primaryBtnClass,
  secondaryBtnClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
  thClass,
  theadClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";

/**
 * Module 11 / SC-01, SC-02, SC-04, SC-05 — System settings (Admin-only).
 * Five sections: Organization, Departments (full tree lifecycle in-screen),
 * Content, Security (with fixed read-only policies), Backup (reason + error reporting).
 */
export default function SettingsPage() {
  const t = useTranslations("platform");
  const settings = useSettings();
  const data = settings.data;

  return (
    <div className="mx-auto max-w-4xl">
      <PageBreadcrumb pageTitle={t("settings.title")} />
      {settings.isLoading && <p className="text-center text-xs text-gray-400">…</p>}
      {data && (
        <div className="grid gap-6">
          <OrganizationSection
            orgName={data.organization.org_name}
            defaultLanguage={data.organization.default_language}
            logoPath={data.organization.org_logo_path}
          />
          <DepartmentTreeSection
            summary={data.departments}
            footer={
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                <span className="text-xs text-gray-400">{t("settings.departments.templatesNote")}</span>
                <Link to="/admin/templates" className={secondaryBtnClass}>
                  {t("settings.departments.goToTemplates")}
                </Link>
              </div>
            }
          />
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
            extra={
              <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
                <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                  {t("settings.security.fixedPoliciesTitle")}
                </h4>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {t("settings.security.fixedNote")}
                </p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.02]">
                    <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      {t("settings.security.tempPasswordValidityLabel")}
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-gray-800 dark:text-white">
                      {t("settings.security.tempPasswordValidityValue", {
                        days: data.security_fixed?.temp_password_validity_days ?? 7,
                      })}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.02]">
                    <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                      {t("settings.security.auditRetentionLabel")}
                    </dt>
                    <dd className="mt-1 text-base font-semibold text-gray-800 dark:text-white">
                      {t("settings.security.auditRetentionValue", {
                        years: data.security_fixed?.audit_retention_years ?? 5,
                      })}
                    </dd>
                  </div>
                </dl>
              </div>
            }
          />
          <BackupSection />
        </div>
      )}
    </div>
  );
}

const inputClass = formInputClass;
const labelClass = formLabelClass;
const saveButtonClass = primaryBtnClass;
const linkButtonClass = secondaryBtnClass;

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(orgName);
  const [language, setLanguage] = useState(defaultLanguage);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedLogo, setSelectedLogo] = useState<File | null>(null);
  const [logoReason, setLogoReason] = useState("");
  const [logoError, setLogoError] = useState<string | null>(null);

  useEffect(() => setName(orgName), [orgName]);
  useEffect(() => setLanguage(defaultLanguage), [defaultLanguage]);

  const handleSaveOrg = () => {
    setFormError(null);
    if (!isValidReason(reason)) {
      setFormError(t("settings.reasonRequired"));
      return;
    }
    update.mutate(
      { section: "organization", values: { org_name: name, default_language: language }, reason: reason.trim() },
      {
        onSuccess: () => setReason(""),
        onError: (err) => setFormError(apiErrorMessage(err).message),
      },
    );
  };

  const handleUploadLogo = () => {
    setLogoError(null);
    if (!selectedLogo) {
      setLogoError(t("settings.organization.noFileSelected"));
      return;
    }
    if (!isValidReason(logoReason)) {
      setLogoError(t("settings.reasonRequired"));
      return;
    }
    uploadLogo.mutate(
      { file: selectedLogo, reason: logoReason.trim() },
      {
        onSuccess: () => {
          setSelectedLogo(null);
          setLogoReason("");
          if (fileInputRef.current) fileInputRef.current.value = "";
        },
        onError: (err) => setLogoError(apiErrorMessage(err).message),
      },
    );
  };

  return (
    <ComponentCard title={t("settings.sections.organization")}>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className={labelClass}>{t("settings.organization.orgName")}</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelClass}>{t("settings.organization.defaultLanguage")}</span>
          <select className={`${inputClass} pe-8`} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <div className="mt-4">
        <ReasonField value={reason} onChange={setReason} />
      </div>
      {formError && (
        <p role="alert" className="mt-2 text-sm font-medium text-error-600 dark:text-error-400">
          {formError}
        </p>
      )}
      <div className="mt-4 flex items-center gap-3">
        <button type="button" className={saveButtonClass} disabled={update.isPending} onClick={handleSaveOrg}>
          {t("settings.save")}
        </button>
        {update.isSuccess && !formError && (
          <span className="text-sm font-medium text-success-600">{t("settings.saved")}</span>
        )}
      </div>

      <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
        {logoPath && <p className="mb-2 text-xs text-gray-400" dir="ltr">{logoPath}</p>}
        <div className="grid items-end gap-3 md:grid-cols-2">
          <div className="block">
            <span className={`${labelClass} mb-1.5`}>{t("settings.organization.logo")}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="flex h-11 w-full items-center rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-300"
              onChange={(e) => setSelectedLogo(e.target.files?.[0] ?? null)}
            />
          </div>
          <ReasonField value={logoReason} onChange={setLogoReason} />
        </div>
        {logoError && (
          <p role="alert" className="mt-2 text-sm font-medium text-error-600 dark:text-error-400">
            {logoError}
          </p>
        )}
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            className={linkButtonClass}
            disabled={uploadLogo.isPending}
            onClick={handleUploadLogo}
          >
            {t("settings.organization.uploadLogo")}
          </button>
          {uploadLogo.isSuccess && !logoError && (
            <span className="text-sm font-medium text-success-600">{t("settings.saved")}</span>
          )}
        </div>
      </div>
    </ComponentCard>
  );
}

function NumberSection({
  title,
  section,
  fields,
  extra,
}: {
  title: string;
  section: "content" | "security";
  fields: { key: string; label: string; value: number }[];
  extra?: React.ReactNode;
}) {
  const t = useTranslations("platform");
  const update = useUpdateSettings();
  const [values, setValues] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.value])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields.map((f) => f.value).join(",")]);

  const handleSave = () => {
    setFormError(null);
    if (!isValidReason(reason)) {
      setFormError(t("settings.reasonRequired"));
      return;
    }
    update.mutate(
      { section, values, reason: reason.trim() },
      {
        onSuccess: () => setReason(""),
        onError: (err) => setFormError(apiErrorMessage(err).message),
      },
    );
  };

  return (
    <ComponentCard title={title}>
      <div className="grid gap-4 md:grid-cols-2">
        {fields.map((field) => (
          <label key={field.key} className="block">
            <span className={labelClass}>{field.label}</span>
            <input
              type="number"
              className={inputClass}
              value={values[field.key] ?? field.value}
              onChange={(e) => setValues((v) => ({ ...v, [field.key]: Number(e.target.value) }))}
            />
          </label>
        ))}
      </div>
      <div className="mt-4">
        <ReasonField value={reason} onChange={setReason} />
      </div>
      {formError && (
        <p role="alert" className="mt-2 text-sm font-medium text-error-600 dark:text-error-400">
          {formError}
        </p>
      )}
      <div className="mt-4 flex items-center gap-3">
        <button type="button" className={saveButtonClass} disabled={update.isPending} onClick={handleSave}>
          {t("settings.save")}
        </button>
        {update.isSuccess && !formError && (
          <span className="text-sm font-medium text-success-600">{t("settings.saved")}</span>
        )}
      </div>
      {extra}
    </ComponentCard>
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
  const [restoreReason, setRestoreReason] = useState("");
  const [backupError, setBackupError] = useState<string | null>(null);

  const size = (bytes: number) =>
    bytes > 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const handleCreate = () => {
    setBackupError(null);
    create.mutate(undefined, {
      onError: (err) => setBackupError(apiErrorMessage(err).message || t("settings.backup.createFailed")),
    });
  };

  const handleConfirmRestore = () => {
    if (!confirming) return;
    setBackupError(null);
    if (!isValidReason(restoreReason)) {
      setBackupError(t("settings.reasonRequired"));
      return;
    }
    restore.mutate(
      { name: confirming, reason: restoreReason.trim() },
      {
        onSuccess: () => {
          setConfirming(null);
          setRestoreReason("");
        },
        onError: (err) => {
          setConfirming(null);
          setRestoreReason("");
          setBackupError(apiErrorMessage(err).message || t("settings.backup.restoreFailed"));
        },
      },
    );
  };

  return (
    <ComponentCard title={t("settings.sections.backup")}>
      {backupError && !confirming && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-sm font-medium text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
        >
          {backupError}
        </div>
      )}

      <button type="button" className={saveButtonClass} disabled={create.isPending} onClick={handleCreate}>
        {t("settings.backup.create")}
      </button>

      {backups.data && backups.data.length === 0 && (
        <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{t("settings.backup.empty")}</p>
      )}
      {backups.data && backups.data.length > 0 && (
        <div className={`${tableWrapClass} mt-4`}>
          <div className={tableScrollClass}>
            <table className="w-full">
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>{t("settings.backup.name")}</th>
                  <th className={thClass}>{t("settings.backup.size")}</th>
                  <th className={thClass}>{t("settings.backup.createdAt")}</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {backups.data.map((backup) => (
                  <tr key={backup.name} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                    <td className={`${tdClass} font-mono text-xs`} dir="ltr">
                      {backup.name}
                    </td>
                    <td className={tdClass}>{size(backup.size)}</td>
                    <td className={tdClass}>{formatDate(backup.created_at)}</td>
                    <td className={tdClass}>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className={linkButtonClass}
                          onClick={() => {
                            setBackupError(null);
                            setRestoreReason("");
                            setConfirming(backup.name);
                          }}
                        >
                          {t("settings.backup.restore")}
                        </button>
                        <button
                          type="button"
                          className={dangerOutlineBtnClass}
                          onClick={() =>
                            remove.mutate(backup.name, {
                              onError: (err) => setBackupError(apiErrorMessage(err).message),
                            })
                          }
                        >
                          {t("settings.backup.delete")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-gray-400">{formatNumber(backups.data?.length ?? 0)}</p>

      {confirming && (
        <div className={modalBackdropClass}>
          <div className={modalPanelClass}>
            <h3 className="text-base font-semibold text-gray-800 dark:text-white">
              {t("settings.backup.restoreConfirmTitle")}
            </h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {t("settings.backup.restoreConfirmBody")}
            </p>
            <p className="mt-2 font-mono text-xs text-gray-400" dir="ltr">
              {confirming}
            </p>
            <div className="mt-4">
              <ReasonField
                label={t("settings.backup.restoreReasonLabel")}
                value={restoreReason}
                onChange={setRestoreReason}
              />
            </div>
            {backupError && (
              <p role="alert" className="mt-2 text-sm font-medium text-error-600 dark:text-error-400">
                {backupError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className={linkButtonClass}
                onClick={() => {
                  setConfirming(null);
                  setBackupError(null);
                }}
              >
                {t("settings.backup.cancel")}
              </button>
              <button
                type="button"
                className={dangerBtnClass}
                disabled={restore.isPending}
                onClick={handleConfirmRestore}
              >
                {t("settings.backup.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ComponentCard>
  );
}
