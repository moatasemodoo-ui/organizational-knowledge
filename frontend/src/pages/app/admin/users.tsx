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
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div>
      <PageMeta title={`${t("usersTitle")} | منصة المعرفة التنظيمية`} description={t("usersHint")} />
      <PageBreadcrumb pageTitle={t("usersTitle")} />

      {issued && <TempPasswordBox password={issued.password} username={issued.username} onDismiss={() => setIssued(null)} />}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("usersHint")}</p>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
          >
            {t("createUser")}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="mb-6 grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-2 dark:border-gray-700">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-username">{t("username")}</label>
              <input id="new-username" value={username} onChange={(e) => setUsername(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-fullname">{t("fullName")}</label>
              <input id="new-fullname" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-phone">{t("phone")}</label>
              <input id="new-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} inputMode="tel" required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-role">{t("role")}</label>
              <select id="new-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputClass}>
                <option value="system_administrator">{roleLabel("system_administrator")}</option>
                <option value="knowledge_manager">{roleLabel("knowledge_manager")}</option>
                <option value="contributor">{roleLabel("contributor")}</option>
                <option value="viewer">{roleLabel("viewer")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-clearance">{t("clearance")}</label>
              <select id="new-clearance" value={clearance} onChange={(e) => setClearance(e.target.value as Clearance)} className={inputClass}>
                <option value="public">{clearanceLabel("public")}</option>
                <option value="internal">{clearanceLabel("internal")}</option>
                <option value="confidential">{clearanceLabel("confidential")}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="new-department">{t("department")}</label>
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
                <input type="checkbox" checked={manageProjects} onChange={(e) => setManageProjects(e.target.checked)} className="size-4" />
                {t("manageProjects")}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={reviewApprove} onChange={(e) => setReviewApprove(e.target.checked)} className="size-4" />
                {t("reviewApprove")}
              </label>
            </div>
            {formError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2 dark:bg-red-500/10 dark:text-red-400">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={createAccount.isPending}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {createAccount.isPending ? t("creating") : t("create")}
              </button>
            </div>
          </form>
        )}

        {usersQuery.isLoading && <p className="text-sm text-gray-500">{t("loading")}</p>}
        {usersQuery.isError && <p className="text-sm text-red-600">{t("loadFailed")}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-start text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400">
                <th className="py-2 pe-4 text-start font-medium">{t("username")}</th>
                <th className="py-2 pe-4 text-start font-medium">{t("fullName")}</th>
                <th className="py-2 pe-4 text-start font-medium">{t("role")}</th>
                <th className="py-2 pe-4 text-start font-medium">{t("department")}</th>
                <th className="py-2 pe-4 text-start font-medium">{t("clearance")}</th>
                <th className="py-2 pe-4 text-start font-medium">{t("status")}</th>
                <th className="py-2 text-start font-medium">{t("actions")}</th>
              </tr>
            </thead>
            <tbody>
              {(usersQuery.data ?? []).map((user) => (
                <tr key={user.id} className="border-b border-gray-100 dark:border-gray-800">
                  <td className="py-2.5 pe-4 font-mono text-gray-800 dark:text-white">{user.username}</td>
                  <td className="py-2.5 pe-4 text-gray-700 dark:text-gray-300">{user.full_name}</td>
                  <td className="py-2.5 pe-4 text-gray-700 dark:text-gray-300">
                    {roleLabel(user.role)}
                    {user.capabilities.includes("manage_projects") && <span className="block text-xs text-gray-400">{t("manageProjects")}</span>}
                    {user.capabilities.includes("review_approve") && <span className="block text-xs text-gray-400">{t("reviewApprove")}</span>}
                  </td>
                  <td className="py-2.5 pe-4 text-gray-700 dark:text-gray-300">{user.department_name ?? "—"}</td>
                  <td className="py-2.5 pe-4 text-gray-700 dark:text-gray-300">{clearanceLabel(user.clearance)}</td>
                  <td className="py-2.5 pe-4">
                    <span
                      className={
                        user.status === "active"
                          ? "rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700 dark:bg-green-500/10 dark:text-green-400"
                          : "rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-400"
                      }
                    >
                      {statusLabel(user.status)}
                      {user.must_change_password && ` — ${t("mustChange")}`}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleIssueTemp(user)}
                        className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-white/5"
                      >
                        {t("issueTempPassword")}
                      </button>
                      {user.status === "disabled" ? (
                        <button
                          type="button"
                          onClick={() => void unblockAccount.mutateAsync(user.id).then((r) => setIssued({ username: r.user.username, password: r.temporary_password }))}
                          className="rounded-lg border border-green-300 px-2.5 py-1 text-xs text-green-700 hover:bg-green-50 dark:border-green-500/40 dark:text-green-400"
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
                          className="rounded-lg border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-400"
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
