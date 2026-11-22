import {
  primaryBtnClass,
  secondaryBtnClass,
  tbodyClass,
  tdClass,
  thClass,
  theadClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useCreateAccount, useDepartmentsQuery, useIssueTempPassword, useBlockAccount, useUnblockAccount, useUsersQuery } from "@/hooks/use-admin";
import { useTranslations } from "@/i18n";
import { apiErrorMessage } from "@/services/auth";
import type { Capability, Clearance, DepartmentNode, Role, User } from "@/services/auth";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { TempPasswordBox } from "./shared";

/** Admin — Users: list accounts, create an account (temp password shown once), issue a temp password, block / unblock. */
export default function UsersPage() {
  const t = useTranslations("admin");
  const usersQuery = useUsersQuery();
  const departmentsQuery = useDepartmentsQuery();
  const createAccount = useCreateAccount();
  const issueTemp = useIssueTempPassword();
  const blockAccount = useBlockAccount();
  const unblockAccount = useUnblockAccount();

  const [showForm, setShowForm] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<Role>("contributor");
  const [clearance, setClearance] = useState<Clearance>("internal");
  const [departmentId, setDepartmentId] = useState("");
  const [manageProjects, setManageProjects] = useState(false);
  const [reviewApprove, setReviewApprove] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [issued, setIssued] = useState<{ username: string; password: string } | null>(null);
  const [confirmingBlock, setConfirmingBlock] = useState<number | null>(null);

  const departments = useMemo(() => {
    const flat: { id: number; name: string; depth: number }[] = [];
    const walk = (nodes: DepartmentNode[], depth: number) => {
      for (const node of nodes) {
        flat.push({ id: node.id, name: node.name, depth });
        walk(node.children, depth + 1);
      }
    };
    if (departmentsQuery.data) {
      walk(departmentsQuery.data, 0);
    }
    return flat;
  }, [departmentsQuery.data]);

  const roleLabel = (r: Role) => t(`roles.${r}`);
  const clearanceLabel = (c: Clearance) => t(`clearances.${c}`);
  const statusLabel = (s: User["status"]) => t(`statuses.${s}`);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const capabilities: Capability[] = [];
    if (manageProjects) capabilities.push("manage_projects");
    if (reviewApprove) capabilities.push("review_approve");
    try {
      const result = await createAccount.mutateAsync({
        username: username.trim(),
        full_name: fullName.trim(),
        phone: phone.trim(),
        role,
        capabilities,
        department_id: Number(departmentId),
        clearance,
      });
      setIssued({ username: result.user.username, password: result.temporary_password });
      setShowForm(false);
      setUsername("");
      setFullName("");
      setPhone("");
      setManageProjects(false);
      setReviewApprove(false);
    } catch (error) {
      const apiError = apiErrorMessage(error);
      setFormError(apiError.code === "validation" || apiError.message.includes("username") ? t("usernameTaken") : apiError.message);
    }
  };

  const handleIssueTemp = async (user: User) => {
    const password = await issueTemp.mutateAsync(user.id);
    setIssued({ username: user.username, password });
  };

  const inputClass =
    "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
  const labelClass = "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";
  const smallBtn = `${secondaryBtnClass} !px-2.5 !py-1.5`;
  const successOutlineBtn =
    "rounded-xl border border-success-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-success-700 shadow-xs transition hover:bg-success-50 dark:border-success-800 dark:bg-gray-900 dark:text-success-500 dark:hover:bg-success-950/30";
  const errorOutlineBtn =
    "rounded-xl border border-error-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-error-600 shadow-xs transition hover:bg-error-50 dark:border-error-800 dark:bg-gray-900 dark:text-error-500 dark:hover:bg-error-950/30";

  return (
    <div>
      <PageMeta title={`${t("usersTitle")} | منصة المعرفة التنظيمية`} description={t("usersHint")} />
      <PageBreadcrumb pageTitle={t("usersTitle")} />

      {issued && <TempPasswordBox password={issued.password} username={issued.username} onDismiss={() => setIssued(null)} />}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("usersHint")}</p>
          <button type="button" onClick={() => setShowForm((v) => !v)} className={primaryBtnClass}>
            {t("createUser")}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="mb-6 grid gap-4 rounded-2xl border border-gray-200 bg-gray-50/50 p-5 sm:grid-cols-2 dark:border-gray-800 dark:bg-white/[0.02]">
            <div>
              <label className={labelClass} htmlFor="new-username">{t("username")}</label>
              <input id="new-username" value={username} onChange={(e) => setUsername(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass} htmlFor="new-fullname">{t("fullName")}</label>
              <input id="new-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass} htmlFor="new-phone">{t("phone")}</label>
              <input id="new-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} inputMode="tel" required />
            </div>
            <div>
              <label className={labelClass} htmlFor="new-role">{t("role")}</label>
              <select id="new-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputClass}>
                <option value="system_administrator">{roleLabel("system_administrator")}</option>
                <option value="knowledge_manager">{roleLabel("knowledge_manager")}</option>
                <option value="contributor">{roleLabel("contributor")}</option>
                <option value="viewer">{roleLabel("viewer")}</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="new-clearance">{t("clearance")}</label>
              <select id="new-clearance" value={clearance} onChange={(e) => setClearance(e.target.value as Clearance)} className={inputClass}>
                <option value="public">{clearanceLabel("public")}</option>
                <option value="internal">{clearanceLabel("internal")}</option>
                <option value="confidential">{clearanceLabel("confidential")}</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="new-department">{t("department")}</label>
              <select id="new-department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={inputClass} required>
                <option value="">{t("chooseDepartment")}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {"— ".repeat(d.depth)}
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-6 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={manageProjects} onChange={(e) => setManageProjects(e.target.checked)} className="size-4 accent-brand-500" />
                {t("manageProjects")}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={reviewApprove} onChange={(e) => setReviewApprove(e.target.checked)} className="size-4 accent-brand-500" />
                {t("reviewApprove")}
              </label>
            </div>
            {formError && (
              <p role="alert" className="rounded-xl bg-error-50 px-4 py-3 text-sm font-medium text-error-700 sm:col-span-2 dark:bg-error-950/30 dark:text-error-400">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2">
              <button type="submit" disabled={createAccount.isPending} className={primaryBtnClass}>
                {createAccount.isPending ? t("creating") : t("create")}
              </button>
            </div>
          </form>
        )}

        {usersQuery.isLoading && <p className="text-center text-xs text-gray-400">{t("loading")}</p>}
        {usersQuery.isError && <p className="text-sm font-medium text-error-600">{t("loadFailed")}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-160">
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>{t("username")}</th>
                <th className={thClass}>{t("fullName")}</th>
                <th className={thClass}>{t("role")}</th>
                <th className={thClass}>{t("department")}</th>
                <th className={thClass}>{t("clearance")}</th>
                <th className={thClass}>{t("status")}</th>
                <th className={thClass}>{t("actions")}</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {(usersQuery.data ?? []).map((user) => (
                <tr key={user.id} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                  <td className={`${tdClass} font-mono text-xs font-semibold`}>{user.username}</td>
                  <td className={`${tdClass} font-medium text-gray-800 dark:text-white`}>{user.full_name}</td>
                  <td className={tdClass}>
                    {roleLabel(user.role)}
                    {user.capabilities.includes("manage_projects") && <span className="block text-xs text-gray-400">{t("manageProjects")}</span>}
                    {user.capabilities.includes("review_approve") && <span className="block text-xs text-gray-400">{t("reviewApprove")}</span>}
                  </td>
                  <td className={tdClass}>{user.department_name ?? "—"}</td>
                  <td className={tdClass}>{clearanceLabel(user.clearance)}</td>
                  <td className={tdClass}>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-theme-xs font-medium ${
                        user.status === "active"
                          ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500"
                          : "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500"
                      }`}
                    >
                      {statusLabel(user.status)}
                      {user.must_change_password && ` — ${t("mustChange")}`}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void handleIssueTemp(user)} className={smallBtn}>
                        {t("issueTempPassword")}
                      </button>
                      {user.status === "disabled" ? (
                        <button
                          type="button"
                          onClick={() => void unblockAccount.mutateAsync(user.id).then((r) => setIssued({ username: r.user.username, password: r.temporary_password }))}
                          className={successOutlineBtn}
                        >
                          {t("unblock")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirmingBlock === user.id) {
                              setConfirmingBlock(null);
                              void blockAccount.mutateAsync(user.id);
                            } else {
                              setConfirmingBlock(user.id);
                            }
                          }}
                          className={errorOutlineBtn}
                        >
                          {confirmingBlock === user.id ? t("confirmBlock") : t("block")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
