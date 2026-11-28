import {
  checkboxClass,
  ComponentCard,
  dangerOutlineBtnClass,
  formInputClass,
  formLabelClass,
  modalBackdropClass,
  modalPanelClass,
  primaryBtnClass,
  secondaryBtnClass,
  tbodyClass,
  tdClass,
  thClass,
  theadClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import {
  useAccountSessions,
  useApproveClearanceRequest,
  useBlockAccount,
  useClearanceRequests,
  useCreateAccount,
  useDepartmentsQuery,
  useIssueTempPassword,
  useRejectClearanceRequest,
  useRevokeAllSessions,
  useRevokeSession,
  useUnblockAccount,
  useUpdateAccount,
  useUsersQuery,
} from "@/hooks/use-admin";
import { useTranslations } from "@/i18n";
import { useFormat } from "@/lib/format";
import { apiErrorMessage } from "@/services/auth";
import type { Capability, Clearance, DepartmentNode, Role, User } from "@/services/auth";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { TempPasswordBox } from "./shared";

/**
 * Admin — Users: list accounts, provision account, issue temporary password,
 * edit roles & capabilities (UA-04), view/revoke active sessions (UA-03.9),
 * block/unblock, and decide handover clearance upgrade requests (KH-03.4).
 */
export default function UsersPage() {
  const t = useTranslations("admin");
  const { user: currentUser, refreshUser } = useAuth();
  const { formatDate } = useFormat();

  const usersQuery = useUsersQuery();
  const departmentsQuery = useDepartmentsQuery();
  const clearanceRequestsQuery = useClearanceRequests();
  const createAccount = useCreateAccount();
  const issueTemp = useIssueTempPassword();
  const blockAccount = useBlockAccount();
  const unblockAccount = useUnblockAccount();
  const updateAccount = useUpdateAccount();
  const revokeSession = useRevokeSession();
  const revokeAllSessions = useRevokeAllSessions();
  const approveClearance = useApproveClearanceRequest();
  const rejectClearance = useRejectClearanceRequest();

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
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingBlock, setConfirmingBlock] = useState<number | null>(null);

  // Edit Role & Capabilities modal state (UA-04)
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState<Role>("contributor");
  const [editClearance, setEditClearance] = useState<Clearance>("internal");
  const [editManageProjects, setEditManageProjects] = useState(false);
  const [editReviewApprove, setEditReviewApprove] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Active Sessions modal state (UA-03.9)
  const [sessionsUser, setSessionsUser] = useState<User | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);
  const sessionsQuery = useAccountSessions(sessionsUser?.id ?? null);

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
    if (role !== "viewer") {
      if (manageProjects) capabilities.push("manage_projects");
      if (reviewApprove) capabilities.push("review_approve");
    }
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

  const openEditAccess = (user: User) => {
    setEditingUser(user);
    setEditRole(user.role);
    setEditClearance(user.clearance);
    setEditManageProjects(user.capabilities.includes("manage_projects"));
    setEditReviewApprove(user.capabilities.includes("review_approve"));
    setEditError(null);
  };

  const handleSaveAccess = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    const caps: Capability[] = [];
    if (editRole !== "viewer") {
      if (editManageProjects) caps.push("manage_projects");
      if (editReviewApprove) caps.push("review_approve");
    }
    try {
      await updateAccount.mutateAsync({
        userId: editingUser.id,
        input: {
          role: editRole,
          capabilities: caps,
          clearance: editClearance,
        },
      });
      if (editingUser.id === currentUser?.id) {
        await refreshUser();
      }
      setEditingUser(null);
      setNotice(t("accessUpdated"));
    } catch (error) {
      setEditError(apiErrorMessage(error).message);
    }
  };

  const inputClass = formInputClass;
  const labelClass = formLabelClass;
  const smallBtn = `${secondaryBtnClass} h-9 rounded-lg px-2.5 text-xs`;
  const successOutlineBtn =
    "inline-flex h-9 items-center rounded-lg border border-success-300 bg-white px-2.5 text-xs font-semibold text-success-700 shadow-xs transition hover:bg-success-50 dark:border-success-800 dark:bg-gray-900 dark:text-success-500 dark:hover:bg-success-950/30";
  const errorOutlineBtn = `${dangerOutlineBtnClass} h-9 rounded-lg px-2.5 text-xs`;

  const clearanceRequests = clearanceRequestsQuery.data ?? [];
  const pendingClearanceRequests = clearanceRequests.filter((r) => r.status === "pending");

  return (
    <div>
      <PageMeta title={`${t("usersTitle")} | منصة المعرفة التنظيمية`} description={t("usersHint")} />
      <PageBreadcrumb pageTitle={t("usersTitle")} />

      {issued && <TempPasswordBox password={issued.password} username={issued.username} onDismiss={() => setIssued(null)} />}

      {notice && (
        <p className="mb-4 rounded-xl bg-success-50 p-4 text-sm font-medium text-success-700 dark:bg-success-950/30 dark:text-success-400">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="mb-4 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
          {actionError}
        </p>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("usersHint")}</p>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className={`${primaryBtnClass} h-11 rounded-xl px-4 text-sm`}
          >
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
                <input
                  type="checkbox"
                  checked={manageProjects}
                  disabled={role === "viewer"}
                  onChange={(e) => setManageProjects(e.target.checked)}
                  className={checkboxClass}
                />
                {t("manageProjects")}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={reviewApprove}
                  disabled={role === "viewer"}
                  onChange={(e) => setReviewApprove(e.target.checked)}
                  className={checkboxClass}
                />
                {t("reviewApprove")}
              </label>
            </div>
            {formError && (
              <p role="alert" className="rounded-xl bg-error-50 px-4 py-3 text-sm font-medium text-error-700 sm:col-span-2 dark:bg-error-950/30 dark:text-error-400">
                {formError}
              </p>
            )}
            <div className="sm:col-span-2">
              <button type="submit" disabled={createAccount.isPending} className={`${primaryBtnClass} h-11 rounded-xl px-5 text-sm`}>
                {createAccount.isPending ? t("creating") : t("create")}
              </button>
            </div>
          </form>
        )}

        {usersQuery.isLoading && <p className="text-center text-xs text-gray-400">{t("loading")}</p>}
        {usersQuery.isError && <p className="text-sm font-medium text-error-600">{t("loadFailed")}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-180">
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
                      <button type="button" onClick={() => openEditAccess(user)} className={smallBtn}>
                        {t("editAccess")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSessionsUser(user);
                          setConfirmRevokeAll(false);
                        }}
                        className={smallBtn}
                      >
                        {t("sessions")}
                      </button>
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
                              setActionError(null);
                              void blockAccount.mutateAsync(user.id).catch((err) => setActionError(apiErrorMessage(err).message));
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

      {/* Handover Clearance Upgrade Requests (KH-03.4) */}
      {(pendingClearanceRequests.length > 0 || clearanceRequests.length > 0) && (
        <div className="mt-6">
          <ComponentCard
            title={`${t("clearanceRequestsTitle")} (${pendingClearanceRequests.length})`}
            desc={t("clearanceRequestsHint")}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-160">
                <thead className={theadClass}>
                  <tr>
                    <th className={thClass}>{t("fullName")}</th>
                    <th className={thClass}>{t("requestedBy")}</th>
                    <th className={thClass}>{t("currentClearance")}</th>
                    <th className={thClass}>{t("requiredClearance")}</th>
                    <th className={thClass}>{t("status")}</th>
                    <th className={thClass}>{t("actions")}</th>
                  </tr>
                </thead>
                <tbody className={tbodyClass}>
                  {clearanceRequests.map((req) => (
                    <tr key={req.id} className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                      <td className={tdClass}>
                        <span className="font-medium text-gray-800 dark:text-white">{req.successor_name}</span>
                        <span className="block text-xs text-gray-400">{req.item_title}</span>
                      </td>
                      <td className={tdClass}>{req.requester_name ?? "—"}</td>
                      <td className={tdClass}>
                        {req.successor_current_clearance ? clearanceLabel(req.successor_current_clearance) : "—"}
                      </td>
                      <td className={tdClass}>{clearanceLabel(req.required_clearance)}</td>
                      <td className={tdClass}>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-theme-xs font-medium ${
                            req.status === "approved"
                              ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500"
                              : req.status === "rejected"
                                ? "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500"
                                : "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400"
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className={tdClass}>
                        {req.status === "pending" && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={approveClearance.isPending}
                              onClick={() =>
                                void approveClearance.mutateAsync(req.id).then(() => setNotice(t("upgradeApproved")))
                              }
                              className={successOutlineBtn}
                            >
                              {t("approveUpgrade")}
                            </button>
                            <button
                              type="button"
                              disabled={rejectClearance.isPending}
                              onClick={() =>
                                void rejectClearance.mutateAsync(req.id).then(() => setNotice(t("upgradeRejected")))
                              }
                              className={errorOutlineBtn}
                            >
                              {t("rejectUpgrade")}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ComponentCard>
        </div>
      )}

      {/* Edit Role & Capabilities Modal (UA-04) */}
      {editingUser && (
        <div className={modalBackdropClass} onClick={() => setEditingUser(null)}>
          <form
            onSubmit={handleSaveAccess}
            onClick={(e) => e.stopPropagation()}
            className={modalPanelClass}
          >
            <h3 className="mb-1 text-base font-semibold text-gray-800 dark:text-white">
              {t("editAccessTitle")}
            </h3>
            <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
              {editingUser.full_name} ({editingUser.username})
            </p>
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor="edit-user-role">
                  {t("role")}
                </label>
                <select
                  id="edit-user-role"
                  value={editRole}
                  onChange={(e) => {
                    const next = e.target.value as Role;
                    setEditRole(next);
                    if (next === "viewer") {
                      setEditManageProjects(false);
                      setEditReviewApprove(false);
                    }
                  }}
                  className={inputClass}
                >
                  <option value="system_administrator">{roleLabel("system_administrator")}</option>
                  <option value="knowledge_manager">{roleLabel("knowledge_manager")}</option>
                  <option value="contributor">{roleLabel("contributor")}</option>
                  <option value="viewer">{roleLabel("viewer")}</option>
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="edit-user-clearance">
                  {t("clearance")}
                </label>
                <select
                  id="edit-user-clearance"
                  value={editClearance}
                  onChange={(e) => setEditClearance(e.target.value as Clearance)}
                  className={inputClass}
                >
                  <option value="public">{clearanceLabel("public")}</option>
                  <option value="internal">{clearanceLabel("internal")}</option>
                  <option value="confidential">{clearanceLabel("confidential")}</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={editManageProjects}
                    disabled={editRole === "viewer"}
                    onChange={(e) => setEditManageProjects(e.target.checked)}
                    className={checkboxClass}
                  />
                  {t("manageProjects")}
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={editReviewApprove}
                    disabled={editRole === "viewer"}
                    onChange={(e) => setEditReviewApprove(e.target.checked)}
                    className={checkboxClass}
                  />
                  {t("reviewApprove")}
                </label>
                {editRole === "viewer" && (
                  <p className="text-xs text-gray-400">{t("viewerCapNote")}</p>
                )}
              </div>
              {editError && (
                <p role="alert" className="rounded-xl bg-error-50 px-3 py-2 text-xs font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
                  {editError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className={`${secondaryBtnClass} h-10 rounded-xl px-4 text-sm`}
                >
                  {t("dismiss")}
                </button>
                <button
                  type="submit"
                  disabled={updateAccount.isPending}
                  className={`${primaryBtnClass} h-10 rounded-xl px-4 text-sm`}
                >
                  {updateAccount.isPending ? t("savingAccess") : t("saveAccess")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Active Sessions Modal (UA-03.9) */}
      {sessionsUser && (
        <div className={modalBackdropClass} onClick={() => setSessionsUser(null)}>
          <div className={`${modalPanelClass} !max-w-2xl`} onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-gray-800 dark:text-white">
                {t("sessionsTitle", { name: sessionsUser.full_name })}
              </h3>
              {(sessionsQuery.data?.length ?? 0) > 0 && (
                <button
                  type="button"
                  disabled={revokeAllSessions.isPending}
                  onClick={() => {
                    if (confirmRevokeAll) {
                      setConfirmRevokeAll(false);
                      void revokeAllSessions.mutateAsync(sessionsUser.id);
                    } else {
                      setConfirmRevokeAll(true);
                    }
                  }}
                  className={`${dangerOutlineBtnClass} h-9 rounded-lg px-3 text-xs`}
                >
                  {confirmRevokeAll ? t("confirmRevokeAll") : t("revokeAllSessions")}
                </button>
              )}
            </div>

            {sessionsQuery.isLoading && <p className="py-6 text-center text-xs text-gray-400">{t("loading")}</p>}
            {sessionsQuery.data && sessionsQuery.data.length === 0 && (
              <p className="py-6 text-center text-xs text-gray-400">{t("noActiveSessions")}</p>
            )}

            {sessionsQuery.data && sessionsQuery.data.length > 0 && (
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-xs">
                  <thead className={theadClass}>
                    <tr>
                      <th className={thClass}>{t("sessionDevice")}</th>
                      <th className={thClass}>{t("sessionIp")}</th>
                      <th className={thClass}>{t("sessionLastUsed")}</th>
                      <th className={thClass} />
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {sessionsQuery.data.map((sess) => (
                      <tr key={sess.id}>
                        <td className={tdClass}>
                          <span className="block max-w-52 truncate font-medium text-gray-800 dark:text-white" title={sess.device}>
                            {sess.device}
                          </span>
                          {sess.is_current && (
                            <span className="mt-0.5 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-600 dark:bg-brand-950/40 dark:text-brand-300">
                              {t("currentSession")}
                            </span>
                          )}
                        </td>
                        <td className={`${tdClass} font-mono text-xs`}>{sess.ip_address}</td>
                        <td className={tdClass}>
                          {sess.last_used_at ? formatDate(sess.last_used_at) : sess.created_at ? formatDate(sess.created_at) : "—"}
                        </td>
                        <td className={tdClass}>
                          <button
                            type="button"
                            disabled={revokeSession.isPending}
                            onClick={() =>
                              void revokeSession.mutateAsync({ userId: sessionsUser.id, tokenId: sess.id })
                            }
                            className={errorOutlineBtn}
                          >
                            {t("revokeSession")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setSessionsUser(null)}
                className={`${secondaryBtnClass} h-10 rounded-xl px-4 text-sm`}
              >
                {t("dismiss")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
