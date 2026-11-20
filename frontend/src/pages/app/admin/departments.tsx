import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useArchiveDepartment, useCreateDepartment, useDepartmentsQuery } from "@/hooks/use-admin";
import { useTranslations } from "@/i18n";
import { apiErrorMessage } from "@/services/auth";
import type { DepartmentNode } from "@/services/auth";
import { useMemo, useState } from "react";
import type { FormEvent } from "react";

/** Departments: tree view, create, archive. An archive blocked by active sub-departments shows the blocker in-screen with the fix. */
export default function DepartmentsPage() {
  const t = useTranslations("admin");
  const departmentsQuery = useDepartmentsQuery();
  const createDepartment = useCreateDepartment();
  const archiveDepartment = useArchiveDepartment();

  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [confirmingArchive, setConfirmingArchive] = useState<number | null>(null);

  const flat = useMemo(() => {
    const list: { id: number; name: string; depth: number }[] = [];
    const walk = (nodes: DepartmentNode[], depth: number) => {
      for (const node of nodes) {
        list.push({ id: node.id, name: node.name, depth });
        walk(node.children, depth + 1);
      }
    };
    if (departmentsQuery.data) {
      walk(departmentsQuery.data, 0);
    }
    return list;
  }, [departmentsQuery.data]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBlockers([]);
    try {
      await createDepartment.mutateAsync({ name: name.trim(), parent_id: parentId === "" ? null : Number(parentId) });
      setName("");
      setParentId("");
    } catch (err) {
      setError(apiErrorMessage(err).message);
    }
  };

  const handleArchive = async (node: DepartmentNode) => {
    if (confirmingArchive !== node.id) {
      setConfirmingArchive(node.id);
      return;
    }
    setConfirmingArchive(null);
    setError(null);
    setBlockers([]);
    try {
      await archiveDepartment.mutateAsync(node.id);
    } catch (err) {
      const apiError = apiErrorMessage(err);
      setError(apiError.message);
      setBlockers(apiError.blockers ?? []);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-800 outline-none focus:border-brand-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  const renderNode = (node: DepartmentNode, depth: number) => (
    <div key={node.id}>
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 py-3 dark:border-gray-800"
        style={{ paddingInlineStart: `${depth * 1.5}rem` }}
      >
        <div className="flex items-center gap-2">
          <span className="text-gray-800 dark:text-white">{node.name}</span>
          {node.archived_at && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-white/10 dark:text-gray-300">
              {t("archived")}
            </span>
          )}
        </div>
        {!node.archived_at && (
          <button
            type="button"
            onClick={() => void handleArchive(node)}
            className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-white/5"
          >
            {confirmingArchive === node.id ? t("confirmArchive") : t("archive")}
          </button>
        )}
      </div>
      {node.children.map((child) => renderNode(child, depth + 1))}
    </div>
  );

  return (
    <div>
      <PageMeta title={`${t("departmentsTitle")} | منصة المعرفة التنظيمية`} description={t("departmentsHint")} />
      <PageBreadcrumb pageTitle={t("departmentsTitle")} />

      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t("departmentsHint")}</p>

        <form onSubmit={handleCreate} className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <div className="min-w-52 flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="dept-name">{t("departmentName")}</label>
            <input id="dept-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required />
          </div>
          <div className="min-w-52 flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="dept-parent">{t("parentDepartment")}</label>
            <select id="dept-parent" value={parentId} onChange={(e) => setParentId(e.target.value)} className={inputClass}>
              <option value="">{t("noParent")}</option>
              {flat.map((d) => (
                <option key={d.id} value={d.id}>
                  {"— ".repeat(d.depth)}
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={createDepartment.isPending}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {createDepartment.isPending ? t("creating") : t("create")}
          </button>
        </form>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-400">
            <p>{error}</p>
            {blockers.length > 0 && (
              <ul className="mt-2 list-disc ps-5">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {departmentsQuery.isLoading && <p className="text-sm text-gray-500">{t("loading")}</p>}
        {departmentsQuery.isError && <p className="text-sm text-red-600">{t("loadFailed")}</p>}
        {(departmentsQuery.data ?? []).map((node) => renderNode(node, 0))}
      </div>
    </div>
  );
}
