import { ReasonField, isValidReason } from "@/components/settings/reason-field";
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
} from "@/components/shared/component-card";
import {
  useArchiveDepartment,
  useCreateDepartment,
  useDepartmentArchiveBlockers,
  useDepartmentsQuery,
  useMoveDepartment,
  useRenameDepartment,
  useResolveDepartmentBlockers,
} from "@/hooks/use-admin";
import { useLocale, useTranslations } from "@/i18n";
import {
  apiErrorMessage,
  previewMoveDepartment,
  type DepartmentMovePreview,
  type DepartmentNode,
} from "@/services/auth";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

interface FlatDept {
  id: number;
  name: string;
  displayName: string;
  parentId: number | null;
  archivedAt: string | null;
  depth: number;
  node: DepartmentNode;
}

function localizedDeptName(
  node: { name: string; name_ar?: string | null; name_en?: string | null },
  locale: string,
): string {
  if (locale === "ar") {
    return node.name_ar?.trim() || node.name;
  }
  return node.name_en?.trim() || node.name;
}

function collectDescendantIds(node: DepartmentNode): Set<number> {
  const ids = new Set<number>();
  const walk = (n: DepartmentNode) => {
    for (const c of n.children) {
      ids.add(c.id);
      walk(c);
    }
  };
  walk(node);
  return ids;
}

/**
 * SC-02 Department Tree Manager: create, rename, move (with scope impact preview),
 * and archive (with in-screen guided blocker resolution). No permanent deletion exists.
 */
export function DepartmentTreeSection({
  summary,
  footer,
}: {
  summary?: { total: number; active: number; archived: number };
  footer?: React.ReactNode;
}) {
  const t = useTranslations("platform");
  const locale = useLocale();
  const departmentsQuery = useDepartmentsQuery();
  const createDepartment = useCreateDepartment();

  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState("");
  const [createNameAr, setCreateNameAr] = useState("");
  const [createNameEn, setCreateNameEn] = useState("");
  const [createDesc, setCreateDesc] = useState("");
  const [createParentId, setCreateParentId] = useState<string>("");
  const [createReason, setCreateReason] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  // Active modal targets
  const [renamingDept, setRenamingDept] = useState<DepartmentNode | null>(null);
  const [movingDept, setMovingDept] = useState<DepartmentNode | null>(null);
  const [archivingDept, setArchivingDept] = useState<DepartmentNode | null>(null);

  const flatAll = useMemo<FlatDept[]>(() => {
    const list: FlatDept[] = [];
    const walk = (nodes: DepartmentNode[], depth: number) => {
      for (const node of nodes) {
        list.push({
          id: node.id,
          name: node.name,
          displayName: localizedDeptName(node, locale),
          parentId: node.parent_id,
          archivedAt: node.archived_at,
          depth,
          node,
        });
        walk(node.children, depth + 1);
      }
    };
    if (departmentsQuery.data) {
      walk(departmentsQuery.data, 0);
    }
    return list;
  }, [departmentsQuery.data, locale]);

  const activeDepts = useMemo(() => flatAll.filter((d) => !d.archivedAt), [flatAll]);

  const computedSummary = useMemo(() => {
    if (summary) return summary;
    const total = flatAll.length;
    const archived = flatAll.filter((d) => Boolean(d.archivedAt)).length;
    return { total, active: total - archived, archived };
  }, [summary, flatAll]);

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createName.trim()) {
      setCreateError(t("settings.departments.name"));
      return;
    }
    if (!isValidReason(createReason)) {
      setCreateError(t("settings.reasonRequired"));
      return;
    }
    try {
      await createDepartment.mutateAsync({
        name: createName.trim(),
        name_ar: createNameAr.trim() || null,
        name_en: createNameEn.trim() || null,
        description: createDesc.trim() || null,
        parent_id: createParentId === "" ? null : Number(createParentId),
        reason: createReason.trim(),
      });
      setCreateName("");
      setCreateNameAr("");
      setCreateNameEn("");
      setCreateDesc("");
      setCreateParentId("");
      setCreateReason("");
      setShowCreateForm(false);
    } catch (err) {
      setCreateError(apiErrorMessage(err).message);
    }
  };

  const nodeMatchesFilter = (node: DepartmentNode): boolean => {
    if (!showArchived && node.archived_at) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const selfMatch =
      node.name.toLowerCase().includes(q) ||
      (node.name_ar ?? "").toLowerCase().includes(q) ||
      (node.name_en ?? "").toLowerCase().includes(q);
    if (selfMatch) return true;
    return node.children.some(nodeMatchesFilter);
  };

  const renderNode = (node: DepartmentNode, depth: number) => {
    if (!nodeMatchesFilter(node)) return null;
    const display = localizedDeptName(node, locale);
    const secondary = display !== node.name ? node.name : null;

    return (
      <div key={node.id}>
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 py-3 dark:border-gray-800"
          style={{ paddingInlineStart: `${depth * 1.25}rem` }}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-gray-800 dark:text-white">{display}</span>
              {secondary && (
                <span className="text-xs text-gray-400 dark:text-gray-500">({secondary})</span>
              )}
              {node.archived_at ? (
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-theme-xs font-medium text-gray-600 dark:bg-white/5 dark:text-white/70">
                  {t("settings.departments.archivedBadge")}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-success-50 px-2.5 py-0.5 text-theme-xs font-medium text-success-700 dark:bg-success-500/15 dark:text-success-400">
                  {t("settings.departments.activeBadge")}
                </span>
              )}
            </div>
            {node.description && (
              <p className="text-xs text-gray-500 dark:text-gray-400">{node.description}</p>
            )}
            {!node.archived_at && (
              <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 dark:text-gray-500">
                <span>{t("settings.departments.usersCount", { count: node.users_count ?? 0 })}</span>
                <span>{t("settings.departments.projectsCount", { count: node.active_projects_count ?? 0 })}</span>
                <span>{t("settings.departments.docsCount", { count: node.in_review_documents_count ?? 0 })}</span>
              </div>
            )}
          </div>

          {!node.archived_at && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-white/[0.05]"
                onClick={() => setRenamingDept(node)}
              >
                {t("settings.departments.rename")}
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-white/[0.05]"
                onClick={() => setMovingDept(node)}
              >
                {t("settings.departments.move")}
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-error-300 bg-white px-3 text-xs font-medium text-error-600 transition hover:bg-error-50 dark:border-error-500/30 dark:bg-gray-800 dark:text-error-400 dark:hover:bg-error-500/10"
                onClick={() => setArchivingDept(node)}
              >
                {t("settings.departments.archive")}
              </button>
            </div>
          )}
        </div>
        {node.children.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <ComponentCard
      title={t("settings.sections.departments")}
      desc={t("settings.departments.summary", computedSummary)}
      action={
        <button
          type="button"
          className={primaryBtnClass}
          onClick={() => setShowCreateForm((v) => !v)}
        >
          {t("settings.departments.addDepartment")}
        </button>
      }
    >
      <p className="text-sm text-gray-500 dark:text-gray-400">{t("settings.departments.manage")}</p>

      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="mt-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]"
        >
          <h4 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white">
            {t("settings.departments.createTitle")}
          </h4>
          {createError && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
            >
              {createError}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.name")}</span>
              <input
                type="text"
                className={formInputClass}
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.parent")}</span>
              <select
                className={`${formInputClass} pe-8`}
                value={createParentId}
                onChange={(e) => setCreateParentId(e.target.value)}
              >
                <option value="">{t("settings.departments.rootOption")}</option>
                {activeDepts.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {"— ".repeat(d.depth)}
                    {d.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.nameAr")}</span>
              <input
                type="text"
                className={formInputClass}
                value={createNameAr}
                onChange={(e) => setCreateNameAr(e.target.value)}
              />
            </label>
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.nameEn")}</span>
              <input
                type="text"
                className={formInputClass}
                value={createNameEn}
                onChange={(e) => setCreateNameEn(e.target.value)}
              />
            </label>
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.description")}</span>
              <input
                type="text"
                maxLength={2000}
                className={formInputClass}
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
              />
            </label>
            <ReasonField value={createReason} onChange={setCreateReason} />
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => {
                setShowCreateForm(false);
                setCreateError(null);
              }}
            >
              {t("settings.departments.cancel")}
            </button>
            <button type="submit" className={primaryBtnClass} disabled={createDepartment.isPending}>
              {t("settings.departments.createButton")}
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          className={`${formInputClass} flex-1 min-w-[200px]`}
          placeholder={t("settings.departments.searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3.5 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-300">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="size-4 rounded border-gray-300 text-brand-500"
          />
          <span>{t("settings.departments.showArchived")}</span>
        </label>
      </div>

      <div className="mt-3">
        {departmentsQuery.isLoading && <p className="py-4 text-center text-xs text-gray-400">…</p>}
        {departmentsQuery.data?.map((node) => renderNode(node, 0))}
      </div>

      {footer && <div className="mt-4">{footer}</div>}

      {renamingDept && (
        <RenameDepartmentModal
          department={renamingDept}
          onClose={() => setRenamingDept(null)}
        />
      )}

      {movingDept && (
        <MoveDepartmentModal
          department={movingDept}
          activeDepts={activeDepts}
          locale={locale}
          onClose={() => setMovingDept(null)}
        />
      )}

      {archivingDept && (
        <ArchiveDepartmentModal
          department={archivingDept}
          locale={locale}
          onClose={() => setArchivingDept(null)}
        />
      )}
    </ComponentCard>
  );
}

function RenameDepartmentModal({
  department,
  onClose,
}: {
  department: DepartmentNode;
  onClose: () => void;
}) {
  const t = useTranslations("platform");
  const rename = useRenameDepartment();
  const [name, setName] = useState(department.name);
  const [nameAr, setNameAr] = useState(department.name_ar ?? "");
  const [nameEn, setNameEn] = useState(department.name_en ?? "");
  const [description, setDescription] = useState(department.description ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(t("settings.departments.name"));
      return;
    }
    if (!isValidReason(reason)) {
      setError(t("settings.reasonRequired"));
      return;
    }
    try {
      await rename.mutateAsync({
        id: department.id,
        name: name.trim(),
        name_ar: nameAr.trim() || null,
        name_en: nameEn.trim() || null,
        description: description.trim() || null,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  return (
    <div className={modalBackdropClass}>
      <div className={modalPanelClass}>
        <h3 className="text-base font-semibold text-gray-800 dark:text-white">
          {t("settings.departments.renameTitle")}
        </h3>
        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
          >
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <label className="block">
            <span className={formLabelClass}>{t("settings.departments.name")}</span>
            <input type="text" className={formInputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.nameAr")}</span>
              <input type="text" className={formInputClass} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
            </label>
            <label className="block">
              <span className={formLabelClass}>{t("settings.departments.nameEn")}</span>
              <input type="text" className={formInputClass} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className={formLabelClass}>{t("settings.departments.description")}</span>
            <input type="text" maxLength={2000} className={formInputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <ReasonField value={reason} onChange={setReason} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryBtnClass} onClick={onClose}>
              {t("settings.departments.cancel")}
            </button>
            <button type="submit" className={primaryBtnClass} disabled={rename.isPending}>
              {t("settings.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MoveDepartmentModal({
  department,
  activeDepts,
  locale,
  onClose,
}: {
  department: DepartmentNode;
  activeDepts: FlatDept[];
  locale: string;
  onClose: () => void;
}) {
  const t = useTranslations("platform");
  const move = useMoveDepartment();
  const excludedIds = useMemo(() => {
    const s = collectDescendantIds(department);
    s.add(department.id);
    return s;
  }, [department]);

  const validTargets = useMemo(
    () => activeDepts.filter((d) => !excludedIds.has(d.id) && d.id !== department.parent_id),
    [activeDepts, excludedIds, department.parent_id],
  );

  const initialTarget = department.parent_id !== null ? "" : (validTargets[0] ? String(validTargets[0].id) : "");
  const [targetParentId, setTargetParentId] = useState<string>(initialTarget);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<DepartmentMovePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const parsedTarget = targetParentId === "" ? null : Number(targetParentId);
    if (parsedTarget === (department.parent_id ?? null)) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    setError(null);
    previewMoveDepartment(department.id, parsedTarget)
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null);
          setError(apiErrorMessage(err).message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [department.id, department.parent_id, targetParentId]);

  const handleConfirmMove = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidReason(reason)) {
      setError(t("settings.reasonRequired"));
      return;
    }
    const parsedTarget = targetParentId === "" ? null : Number(targetParentId);
    try {
      await move.mutateAsync({ id: department.id, parent_id: parsedTarget, reason: reason.trim() });
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  return (
    <div className={modalBackdropClass}>
      <div className={modalPanelClass}>
        <h3 className="text-base font-semibold text-gray-800 dark:text-white">
          {t("settings.departments.moveTitle")}: {localizedDeptName(department, locale)}
        </h3>
        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
          >
            {error}
          </div>
        )}
        <form onSubmit={handleConfirmMove} className="mt-3 space-y-3">
          <label className="block">
            <span className={formLabelClass}>{t("settings.departments.moveDestination")}</span>
            <select
              className={`${formInputClass} pe-8`}
              value={targetParentId}
              onChange={(e) => setTargetParentId(e.target.value)}
            >
              {department.parent_id !== null && (
                <option value="">{t("settings.departments.rootOption")}</option>
              )}
              {validTargets.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {"— ".repeat(d.depth)}
                  {d.displayName}
                </option>
              ))}
            </select>
          </label>

          {loadingPreview && (
            <p className="text-xs text-gray-500">{t("settings.departments.movePreviewLoading")}</p>
          )}

          {preview && (
            <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/80 p-3 text-xs dark:border-gray-700 dark:bg-white/[0.03]">
              {preview.losing_access_users.length === 0 && preview.gaining_access_users.length === 0 ? (
                <p className="text-gray-600 dark:text-gray-300">
                  {t("settings.departments.moveNoScopeChange")}
                </p>
              ) : (
                <>
                  {preview.losing_access_users.length > 0 && (
                    <div>
                      <p className="font-semibold text-warning-700 dark:text-warning-300">
                        {t("settings.departments.moveLosingScope", { count: preview.losing_access_users.length })}
                      </p>
                      <ul className="mt-1 list-disc ps-4 text-gray-700 dark:text-gray-300">
                        {preview.losing_access_users.map((u) => (
                          <li key={u.id}>
                            {u.full_name} ({u.username}) — {u.department_name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {preview.gaining_access_users.length > 0 && (
                    <div>
                      <p className="font-semibold text-success-700 dark:text-success-300">
                        {t("settings.departments.moveGainingScope", { count: preview.gaining_access_users.length })}
                      </p>
                      <ul className="mt-1 list-disc ps-4 text-gray-700 dark:text-gray-300">
                        {preview.gaining_access_users.map((u) => (
                          <li key={u.id}>
                            {u.full_name} ({u.username}) — {u.department_name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <ReasonField value={reason} onChange={setReason} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryBtnClass} onClick={onClose}>
              {t("settings.departments.cancel")}
            </button>
            <button
              type="submit"
              className={primaryBtnClass}
              disabled={move.isPending || loadingPreview || preview === null}
            >
              {t("settings.departments.moveConfirm")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ArchiveDepartmentModal({
  department,
  locale,
  onClose,
}: {
  department: DepartmentNode;
  locale: string;
  onClose: () => void;
}) {
  const t = useTranslations("platform");
  const blockersQuery = useDepartmentArchiveBlockers(department.id);
  const resolveBlockers = useResolveDepartmentBlockers();
  const archive = useArchiveDepartment();

  const [reason, setReason] = useState("");
  const [targetDeptId, setTargetDeptId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const blockers = blockersQuery.data;

  useEffect(() => {
    if (blockers?.candidate_destinations.length && targetDeptId === "") {
      setTargetDeptId(String(blockers.candidate_destinations[0].id));
    }
  }, [blockers, targetDeptId]);

  const requireReasonOrError = (): string | null => {
    if (!isValidReason(reason)) {
      setError(t("settings.reasonRequired"));
      return null;
    }
    return reason.trim();
  };

  const handleResolveAction = async (
    action: "reassign_users" | "move_projects" | "archive_projects" | "return_documents_to_draft",
  ) => {
    setError(null);
    const r = requireReasonOrError();
    if (!r) return;
    try {
      await resolveBlockers.mutateAsync({
        id: department.id,
        action,
        target_department_id: targetDeptId === "" ? null : Number(targetDeptId),
        reason: r,
      });
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  const handleArchiveChild = async (childId: number) => {
    setError(null);
    const r = requireReasonOrError();
    if (!r) return;
    try {
      await archive.mutateAsync({ id: childId, reason: r });
      await blockersQuery.refetch();
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  const handleConfirmArchive = async () => {
    setError(null);
    const r = requireReasonOrError();
    if (!r) return;
    try {
      await archive.mutateAsync({ id: department.id, reason: r });
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  return (
    <div className={modalBackdropClass}>
      <div className={`${modalPanelClass} max-w-xl`}>
        <h3 className="text-base font-semibold text-gray-800 dark:text-white">
          {t("settings.departments.archiveTitle")}: {localizedDeptName(department, locale)}
        </h3>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-error-200 bg-error-50 px-3 py-2 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300"
          >
            {error}
          </div>
        )}

        <div className="mt-3">
          <ReasonField value={reason} onChange={setReason} />
        </div>

        {blockersQuery.isLoading && (
          <p className="mt-3 text-xs text-gray-500">{t("settings.departments.archiveChecking")}</p>
        )}

        {blockers && blockers.can_archive && (
          <div className="mt-4 rounded-xl border border-success-200 bg-success-50 p-3 text-sm text-success-800 dark:border-success-500/30 dark:bg-success-500/10 dark:text-success-300">
            {t("settings.departments.archiveReady")}
          </div>
        )}

        {blockers && !blockers.can_archive && (
          <div
            role="region"
            aria-label={t("settings.departments.blockersTitle")}
            className="mt-4 space-y-3 rounded-xl border border-error-200 bg-error-50/70 p-4 dark:border-error-500/30 dark:bg-error-500/10"
          >
            <div>
              <h4 className="text-sm font-semibold text-error-800 dark:text-error-200">
                {t("settings.departments.blockersTitle")}
              </h4>
              <p className="mt-0.5 text-xs text-error-700 dark:text-error-300">
                {t("settings.departments.blockersHint")}
              </p>
            </div>

            {blockers.candidate_destinations.length > 0 ? (
              <label className="block">
                <span className={formLabelClass}>{t("settings.departments.destinationDept")}</span>
                <select
                  className={`${formInputClass} pe-8`}
                  value={targetDeptId}
                  onChange={(e) => setTargetDeptId(e.target.value)}
                >
                  {blockers.candidate_destinations.map((dest) => (
                    <option key={dest.id} value={String(dest.id)}>
                      {localizedDeptName(dest, locale)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-xs font-medium text-error-700 dark:text-error-300">
                {t("settings.departments.noOtherActiveDept")}
              </p>
            )}

            {blockers.active_children.length > 0 && (
              <div className="rounded-lg border border-error-200 bg-white/80 p-3 dark:border-error-500/20 dark:bg-gray-900/50">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {t("settings.departments.blockerChildren", { count: blockers.active_children.length })}
                </p>
                <div className="mt-2 space-y-1.5">
                  {blockers.active_children.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-gray-700 dark:text-gray-300">{localizedDeptName(c, locale)}</span>
                      <button
                        type="button"
                        className={secondaryBtnClass}
                        disabled={archive.isPending}
                        onClick={() => void handleArchiveChild(c.id)}
                      >
                        {t("settings.departments.archiveChildBtn")}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {blockers.users.length > 0 && (
              <div className="rounded-lg border border-error-200 bg-white/80 p-3 dark:border-error-500/20 dark:bg-gray-900/50">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {t("settings.departments.blockerUsers", { count: blockers.users.length })}
                </p>
                <ul className="mt-1 list-disc ps-4 text-xs text-gray-600 dark:text-gray-300">
                  {blockers.users.map((u) => (
                    <li key={u.id}>
                      {u.full_name} ({u.username})
                    </li>
                  ))}
                </ul>
                {blockers.candidate_destinations.length > 0 && (
                  <button
                    type="button"
                    className={`${primaryBtnClass} mt-2`}
                    disabled={resolveBlockers.isPending}
                    onClick={() => void handleResolveAction("reassign_users")}
                  >
                    {t("settings.departments.reassignUsersBtn")}
                  </button>
                )}
              </div>
            )}

            {blockers.active_projects.length > 0 && (
              <div className="rounded-lg border border-error-200 bg-white/80 p-3 dark:border-error-500/20 dark:bg-gray-900/50">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {t("settings.departments.blockerProjects", { count: blockers.active_projects.length })}
                </p>
                <ul className="mt-1 list-disc ps-4 text-xs text-gray-600 dark:text-gray-300">
                  {blockers.active_projects.map((p) => (
                    <li key={p.id}>{p.name}</li>
                  ))}
                </ul>
                <div className="mt-2 flex flex-wrap gap-2">
                  {blockers.candidate_destinations.length > 0 && (
                    <button
                      type="button"
                      className={primaryBtnClass}
                      disabled={resolveBlockers.isPending}
                      onClick={() => void handleResolveAction("move_projects")}
                    >
                      {t("settings.departments.moveProjectsBtn")}
                    </button>
                  )}
                  <button
                    type="button"
                    className={dangerOutlineBtnClass}
                    disabled={resolveBlockers.isPending}
                    onClick={() => void handleResolveAction("archive_projects")}
                  >
                    {t("settings.departments.archiveProjectsBtn")}
                  </button>
                </div>
              </div>
            )}

            {blockers.in_review_documents.length > 0 && (
              <div className="rounded-lg border border-error-200 bg-white/80 p-3 dark:border-error-500/20 dark:bg-gray-900/50">
                <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {t("settings.departments.blockerDocs", { count: blockers.in_review_documents.length })}
                </p>
                <ul className="mt-1 list-disc ps-4 text-xs text-gray-600 dark:text-gray-300">
                  {blockers.in_review_documents.map((d) => (
                    <li key={d.id}>{d.title}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={`${primaryBtnClass} mt-2`}
                  disabled={resolveBlockers.isPending}
                  onClick={() => void handleResolveAction("return_documents_to_draft")}
                >
                  {t("settings.departments.returnDocsBtn")}
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={secondaryBtnClass} onClick={onClose}>
            {t("settings.departments.cancel")}
          </button>
          <button
            type="button"
            className={dangerBtnClass}
            disabled={archive.isPending || !blockers?.can_archive}
            onClick={() => void handleConfirmArchive()}
          >
            {t("settings.departments.archiveConfirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
