import {
  ComponentCard,
  dangerBtnClass,
  dangerOutlineBtnClass,
  emptyStateClass,
  filterInputClass,
  formInputClass,
  formLabelClass,
  modalBackdropClass,
  modalPanelClass,
  pillClass,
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
import { PageMeta } from "@/components/shared/page-meta";
import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useArchiveProject,
  useCreateProject,
  useDeleteProject,
  useDepartments,
  useProject,
  useProjectOwners,
  useProjects,
  useUpdateProject,
} from "@/hooks/use-content";
import { useLocale, useTranslations } from "@/i18n";
import { PlusIcon } from "@/icons";
import { localizeSystemName } from "@/lib/localize-system-text";
import { contentError, type Confidentiality, type Project } from "@/services/content";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useParams } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Projects (PR-01): lightweight containers with title, optional description,
 * owning department, responsible owner, confidentiality level, and Active /
 * Archived status. Managed by System Admin, Knowledge Manager, or users
 * granted the manage_projects capability.
 */
export default function ProjectsPage() {
  const t = useTranslations("content");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const { user } = useAuth();
  const params = useParams<{ id?: string }>();
  const canManage =
    user?.role === "system_administrator" ||
    user?.role === "knowledge_manager" ||
    user?.capabilities.includes("manage_projects") === true;

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState<number | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deptId, setDeptId] = useState<number>(user?.last_department_id ?? user?.department_id ?? 0);
  const [ownerId, setOwnerId] = useState<number>(user?.id ?? 0);
  const [level, setLevel] = useState<Confidentiality>("internal");
  const [formError, setFormError] = useState<string | null>(null);
  const [formBlockers, setFormBlockers] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewingId, setViewingId] = useState<number | null>(
    params.id ? Number(params.id) : null,
  );
  const [archiveTarget, setArchiveTarget] = useState<Project | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  useEffect(() => {
    if (params.id) setViewingId(Number(params.id));
  }, [params.id]);

  const departments = useDepartments();
  const flatDepts = useMemo(() => flattenDepartments(departments.data ?? []), [departments.data]);
  const effectiveDeptId = deptId || flatDepts[0]?.id || 0;

  const projectsQuery = useProjects({
    status: statusFilter,
    archived: statusFilter === "archived" ? true : statusFilter === "all" ? "all" : undefined,
    department_id: departmentFilter,
    search: search.trim() || undefined,
  });
  const detailQuery = useProject(viewingId);
  const ownersQuery = useProjectOwners(effectiveDeptId || undefined, canManage && showForm);

  const createProject = useCreateProject();
  const updateProject = useUpdateProject();
  const archiveProject = useArchiveProject();
  const deleteProject = useDeleteProject();

  const startCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setDeptId(user?.last_department_id ?? user?.department_id ?? flatDepts[0]?.id ?? 0);
    setOwnerId(user?.id ?? 0);
    setLevel("internal");
    setFormError(null);
    setFormBlockers([]);
    setShowForm(true);
  };

  const startEdit = (project: Project) => {
    setEditing(project);
    setName(project.name);
    setDescription(project.description ?? "");
    setDeptId(project.department_id);
    setOwnerId(project.owner_id);
    setLevel(project.confidentiality_level ?? "internal");
    setFormError(null);
    setFormBlockers([]);
    setShowForm(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormBlockers([]);
    const trimmedName = name.trim();
    if (!trimmedName) return;

    try {
      if (editing) {
        await updateProject.mutateAsync({
          id: editing.id,
          payload: {
            name: trimmedName,
            description: description.trim() || null,
            department_id: effectiveDeptId,
            owner_id: ownerId || user?.id,
            confidentiality_level: level,
          },
        });
        setNotice(t("projects.updated"));
      } else {
        await createProject.mutateAsync({
          name: trimmedName,
          description: description.trim() || null,
          department_id: effectiveDeptId,
          owner_id: ownerId || user?.id,
          confidentiality_level: level,
        });
        setNotice(t("projects.created"));
      }
      setShowForm(false);
      setEditing(null);
    } catch (error) {
      const err = contentError(error);
      setFormError(err.message);
      setFormBlockers(err.blockers ?? []);
    }
  };

  const handleArchive = async (e: FormEvent) => {
    e.preventDefault();
    if (!archiveTarget || !archiveReason.trim()) return;
    setFormError(null);
    try {
      await archiveProject.mutateAsync({ id: archiveTarget.id, reason: archiveReason.trim() });
      setArchiveTarget(null);
      setArchiveReason("");
      setNotice(t("projects.archivedMsg"));
    } catch (error) {
      setFormError(contentError(error).message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteProject.mutateAsync(deleteTarget.id);
      if (viewingId === deleteTarget.id) setViewingId(null);
      setDeleteTarget(null);
      setNotice(t("projects.deletedMsg"));
    } catch (error) {
      setFormError(contentError(error).message);
    }
  };

  const items = projectsQuery.data ?? [];
  const rowBtnCls = `${secondaryBtnClass} h-9 rounded-lg px-3 text-xs`;

  return (
    <div>
      <PageMeta title={`${t("projects.title")} | ${tAuth("appName")}`} description={t("projects.title")} />
      <PageBreadcrumb pageTitle={t("projects.title")} />

      <div className="-mt-2 mb-5 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("projects.searchPlaceholder")}
          className={`${filterInputClass} min-w-40 flex-1`}
        />
        <select
          value={departmentFilter ?? ""}
          onChange={(e) => setDepartmentFilter(e.target.value ? Number(e.target.value) : undefined)}
          className={filterInputClass}
        >
          <option value="">{t("notes.allDepartments")}</option>
          {flatDepts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "active" | "archived" | "all")}
          className={filterInputClass}
        >
          <option value="active">{t("projects.activeOnly")}</option>
          <option value="archived">{t("projects.archivedOnly")}</option>
          <option value="all">{t("projects.allStatuses")}</option>
        </select>
        {canManage && (
          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => (showForm ? setShowForm(false) : startCreate())}
              className={`${primaryBtnClass} h-11 rounded-xl px-4 text-sm`}
            >
              <PlusIcon className="size-4" />
              {t("projects.new")}
            </button>
          </div>
        )}
      </div>

      {notice && (
        <p className="mb-4 rounded-xl bg-success-50 p-4 text-sm font-medium text-success-700 dark:bg-success-950/30 dark:text-success-400">
          {notice}
        </p>
      )}

      {showForm && canManage && (
        <div className="mb-5">
          <ComponentCard title={editing ? `${t("projects.edit")}: ${editing.name}` : t("projects.new")}>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={formLabelClass} htmlFor="project-name">
                  {t("projects.name")}
                </label>
                <input
                  id="project-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={formInputClass}
                  maxLength={255}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className={formLabelClass} htmlFor="project-desc">
                  {t("projects.description")}
                </label>
                <textarea
                  id="project-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  className="w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className={formLabelClass} htmlFor="project-dept">
                  {t("projects.department")}
                </label>
                <select
                  id="project-dept"
                  value={effectiveDeptId}
                  onChange={(e) => setDeptId(Number(e.target.value))}
                  className={formInputClass}
                  required
                >
                  {flatDepts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={formLabelClass} htmlFor="project-owner">
                  {t("projects.owner")}
                </label>
                <select
                  id="project-owner"
                  value={ownerId}
                  onChange={(e) => setOwnerId(Number(e.target.value))}
                  className={formInputClass}
                >
                  {(ownersQuery.data ?? []).length === 0 && user && (
                    <option value={user.id}>{user.full_name}</option>
                  )}
                  {(ownersQuery.data ?? []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.full_name} ({o.username})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={formLabelClass} htmlFor="project-level">
                  {t("projects.confidentiality")}
                </label>
                <select
                  id="project-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as Confidentiality)}
                  className={formInputClass}
                >
                  <option value="public">🟢 {t("editor.levels.public")}</option>
                  <option value="internal">🟡 {t("editor.levels.internal")}</option>
                  <option value="confidential">🔴 {t("editor.levels.confidential")}</option>
                </select>
              </div>
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-error-50 px-4 py-3 text-sm font-medium text-error-700 sm:col-span-2 dark:bg-error-950/30 dark:text-error-400"
                >
                  <p>{formError}</p>
                  {formBlockers.length > 0 && (
                    <ul className="mt-1 list-inside list-disc text-xs">
                      {formBlockers.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={createProject.isPending || updateProject.isPending}
                  className={`${primaryBtnClass} h-11 rounded-xl px-5 text-sm`}
                >
                  {editing ? t("projects.save") : t("projects.create")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditing(null);
                  }}
                  className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
                >
                  {t("projects.cancel")}
                </button>
              </div>
            </form>
          </ComponentCard>
        </div>
      )}

      {projectsQuery.isLoading && <p className="py-12 text-center text-xs text-gray-400">…</p>}
      {projectsQuery.data && items.length === 0 && (
        <p className={emptyStateClass}>{t("projects.empty")}</p>
      )}

      {items.length > 0 && (
        <div className={tableWrapClass}>
          <div className={tableScrollClass}>
            <table className="w-full min-w-180">
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>{t("projects.name")}</th>
                  <th className={thClass}>{t("projects.department")}</th>
                  <th className={thClass}>{t("projects.owner")}</th>
                  <th className={thClass}>{t("projects.confidentiality")}</th>
                  <th className={thClass}>{t("projects.statusLabel")}</th>
                  <th className={thClass} />
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {items.map((proj) => {
                  const archived = !!proj.archived_at;
                  return (
                    <tr key={proj.id} className="h-14 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                      <td className={`${tdClass} max-w-[240px]`}>
                        <button
                          type="button"
                          title={proj.name}
                          onClick={() => setViewingId(proj.id)}
                          className="block max-w-full truncate text-start font-semibold text-gray-800 hover:text-brand-600 dark:text-white dark:hover:text-brand-400"
                        >
                          {proj.name}
                        </button>
                        {proj.description && (
                          <p title={proj.description} className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                            {proj.description}
                          </p>
                        )}
                      </td>
                      <td className={`${tdClass} max-w-[150px]`}>
                        <span className="block truncate" title={proj.department_name ?? "—"}>
                          {proj.department_name ?? "—"}
                        </span>
                      </td>
                      <td className={`${tdClass} max-w-[150px]`}>
                        <span className="block truncate" title={localizeSystemName(proj.owner_name, locale) || "—"}>
                          {localizeSystemName(proj.owner_name, locale) || "—"}
                        </span>
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        <LevelBadge level={proj.confidentiality_level ?? "internal"} />
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        <span
                          className={`${pillClass} ${
                            archived
                              ? "bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400"
                              : "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500"
                          }`}
                        >
                          {archived ? t("projects.archivedBadge") : t("projects.activeBadge")}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button type="button" onClick={() => setViewingId(proj.id)} className={rowBtnCls}>
                            {t("projects.view")}
                          </button>
                          {canManage && !archived && (
                            <>
                              <button type="button" onClick={() => startEdit(proj)} className={rowBtnCls}>
                                {t("projects.edit")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setArchiveTarget(proj);
                                  setArchiveReason("");
                                }}
                                className={rowBtnCls}
                              >
                                {t("projects.archive")}
                              </button>
                            </>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(proj)}
                              className={`${dangerOutlineBtnClass} h-9 rounded-lg px-3 text-xs`}
                            >
                              {t("projects.delete")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View project detail modal */}
      {viewingId !== null && (
        <div className={modalBackdropClass} onClick={() => setViewingId(null)}>
          <div className={`${modalPanelClass} !max-w-2xl`} onClick={(e) => e.stopPropagation()}>
            {detailQuery.isLoading && <p className="py-6 text-center text-xs text-gray-400">…</p>}
            {detailQuery.data && (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                    {detailQuery.data.name}
                  </h3>
                  <LevelBadge level={detailQuery.data.confidentiality_level ?? "internal"} />
                </div>
                {detailQuery.data.description && (
                  <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">{detailQuery.data.description}</p>
                )}
                <div className="mb-4 flex flex-wrap gap-4 text-xs text-gray-500 dark:text-gray-400">
                  <span>{t("projects.department")}: {detailQuery.data.department_name}</span>
                  <span>{t("projects.owner")}: {detailQuery.data.owner_name}</span>
                  <span>
                    {t("projects.statusLabel")}:{" "}
                    {detailQuery.data.archived_at ? t("projects.archivedBadge") : t("projects.activeBadge")}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                    <h4 className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
                      {t("projects.detailNotes")} ({detailQuery.data.notes.length})
                    </h4>
                    {detailQuery.data.notes.length === 0 ? (
                      <p className="text-xs text-gray-400">{t("projects.noLinked")}</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {detailQuery.data.notes.map((n) => (
                          <li key={n.id}>
                            <Link to={`/notes/${n.id}`} className="text-brand-600 hover:underline dark:text-brand-400">
                              {n.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                    <h4 className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
                      {t("projects.detailFiles")} ({detailQuery.data.files.length})
                    </h4>
                    {detailQuery.data.files.length === 0 ? (
                      <p className="text-xs text-gray-400">{t("projects.noLinked")}</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {detailQuery.data.files.map((f) => (
                          <li key={f.id}>
                            <Link
                              to={`/files?project_id=${detailQuery.data!.id}`}
                              className="text-brand-600 hover:underline dark:text-brand-400"
                            >
                              {f.original_name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                    <h4 className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
                      {t("projects.detailDocuments")} ({detailQuery.data.documents.length})
                    </h4>
                    {detailQuery.data.documents.length === 0 ? (
                      <p className="text-xs text-gray-400">{t("projects.noLinked")}</p>
                    ) : (
                      <ul className="space-y-1 text-xs">
                        {detailQuery.data.documents.map((d) => (
                          <li key={d.id}>
                            <Link
                              to={`/documents/${d.id}`}
                              className="text-brand-600 hover:underline dark:text-brand-400"
                            >
                              {d.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setViewingId(null)}
                    className={`${secondaryBtnClass} h-10 rounded-xl px-4 text-sm`}
                  >
                    {t("files.close")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Archive project modal with mandatory reason (PR-01.16) */}
      {archiveTarget && (
        <div className={modalBackdropClass}>
          <form onSubmit={handleArchive} className={modalPanelClass}>
            <h3 className="mb-2 text-base font-semibold text-gray-800 dark:text-white">
              {t("projects.archiveTitle")}: {archiveTarget.name}
            </h3>
            <label className={formLabelClass} htmlFor="archive-reason">
              {t("projects.archiveReasonLabel")}
            </label>
            <textarea
              id="archive-reason"
              rows={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              required
              maxLength={500}
              className="mb-4 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className={`${secondaryBtnClass} h-10 rounded-xl px-4 text-sm`}
              >
                {t("projects.cancel")}
              </button>
              <button
                type="submit"
                disabled={!archiveReason.trim() || archiveProject.isPending}
                className={`${primaryBtnClass} h-10 rounded-xl px-4 text-sm`}
              >
                {t("projects.archiveConfirm")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete project confirmation modal */}
      {deleteTarget && (
        <div className={modalBackdropClass}>
          <div className={modalPanelClass}>
            <h3 className="mb-2 text-base font-semibold text-gray-800 dark:text-white">
              {t("projects.confirmDeleteTitle")}
            </h3>
            <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
              {t("projects.confirmDeleteBody", { name: deleteTarget.name })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className={`${secondaryBtnClass} h-10 rounded-xl px-4 text-sm`}
              >
                {t("projects.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleteProject.isPending}
                className={`${dangerBtnClass} h-10 rounded-xl px-4 text-sm`}
              >
                {t("projects.delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
