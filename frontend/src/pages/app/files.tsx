import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useDepartments,
  useFiles,
  useProjects,
} from "@/hooks/use-content";
import { useLocale, useTranslations } from "@/i18n";
import { localizeSystemName } from "@/lib/localize-system-text";
import {
  contentError,
  downloadFile,
  previewFile,
  purgeFile,
  restoreFile,
  setFolderArchived,
  trashFile,
  uploadFile,
  type Confidentiality,
  type FileCategory,
  type FileState,
  type StoredFile,
} from "@/services/content";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  emptyStateClass,
  filterInputClass,
  modalBackdropClass,
  modalPanelClass,
  pillClass,
  secondaryBtnClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { FolderIcon, UploadIcon } from "@/icons";
import { LevelBadge } from "./notes";

/**
 * Module 3 — Files.
 *
 * Folders here are for organising and display only; the page says so
 * plainly, because access to every file comes from its department and
 * confidentiality level. Uploads show per-file progress, and a
 * same-name file always asks the user what to do — never overwrites
 * silently.
 */

const STATE_STYLES: Record<FileState, string> = {
  checking: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400",
  available: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
  archived: "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-white/80",
  trashed: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500",
  purged: "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400",
};

const CATEGORIES: FileCategory[] = ["report", "contract", "guide", "form", "image", "code", "other"];

interface QueueItem {
  key: string;
  file: File;
  folderPath: string;
  progress: number;
  status: "waiting" | "uploading" | "done" | "error" | "conflict" | "cancelled";
  message?: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const btnCls =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";
const uploadSecondaryBtnCls =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 shadow-theme-xs transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";

export default function FilesPage() {
  const t = useTranslations("content");
  const locale = useLocale();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [showTrash, setShowTrash] = useState(() => searchParams.get("state") === "trashed");
  const [folder, setFolder] = useState<string | null>(null); // null = all folders
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [filterDeptId, setFilterDeptId] = useState<number | undefined>(() => {
    const v = searchParams.get("department_id");
    return v ? Number(v) : undefined;
  });
  const [filterProjectId, setFilterProjectId] = useState<number | undefined>(() => {
    const v = searchParams.get("project_id");
    return v ? Number(v) : undefined;
  });
  const [filterState, setFilterState] = useState<string>(() => {
    const v = searchParams.get("state");
    return v && v !== "trashed" ? v : "";
  });

  const departments = useDepartments();
  const projects = useProjects();
  const filesQuery = useFiles(
    showTrash
      ? { state: "trashed", department_id: filterDeptId, project_id: filterProjectId }
      : {
          state: filterState || undefined,
          department_id: filterDeptId,
          project_id: filterProjectId,
        },
  );
  const allFiles = useMemo(() => filesQuery.data ?? [], [filesQuery.data]);

  // Folder tree derived from the files themselves (folders are paths).
  const folders = useMemo(() => {
    const set = new Set<string>();
    allFiles.forEach((f) => {
      if (f.folder_path) set.add(f.folder_path);
    });
    return [...set].sort();
  }, [allFiles]);

  const visible = useMemo(
    () =>
      allFiles.filter((f) => {
        if (folder !== null && f.folder_path !== folder) return false;
        if (search && !f.original_name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      }),
    [allFiles, folder, search],
  );

  // Upload form state.
  const [upDept, setUpDept] = useState<number>(0);
  const [upProject, setUpProject] = useState<number | null>(null);
  const [upCategory, setUpCategory] = useState<FileCategory>("other");
  const [upLevel, setUpLevel] = useState<Confidentiality>("internal");
  const [upFolder, setUpFolder] = useState("");
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const processingRef = useRef(false);

  const effectiveDept = upDept || user?.last_department_id || user?.department_id || 0;
  const canManageFolders =
    user?.role === "system_administrator" || user?.role === "knowledge_manager";

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["files"] });
  };

  const processQueue = async (items: QueueItem[]) => {
    if (processingRef.current) return;
    processingRef.current = true;
    for (const item of items) {
      if (item.status !== "waiting") continue;
      setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "uploading" } : x)));
      try {
        await uploadFile(
          item.file,
          {
            department_id: effectiveDept,
            folder_path: item.folderPath || undefined,
            project_id: upProject,
            confidentiality_level: upLevel,
            category: upCategory,
          },
          (percent) =>
            setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, progress: percent } : x))),
        );
        setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "done", progress: 100 } : x)));
        invalidate();
      } catch (error) {
        const err = contentError(error);
        if (err.code === "name_conflict") {
          setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "conflict" } : x)));
        } else {
          setQueue((q) =>
            q.map((x) => (x.key === item.key ? { ...x, status: "error", message: err.message } : x)),
          );
        }
      }
    }
    processingRef.current = false;
  };

  const enqueue = (files: FileList | File[], baseFolder: string, fromFolderUpload: boolean) => {
    const items: QueueItem[] = [...files].map((file, i) => {
      let folderPath = baseFolder;
      if (fromFolderUpload) {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
        const dir = rel.split("/").slice(0, -1).join("/");
        folderPath = [baseFolder, dir].filter(Boolean).join("/");
      }
      return {
        key: `${Date.now()}-${i}-${file.name}`,
        file,
        folderPath,
        progress: 0,
        status: "waiting" as const,
      };
    });
    setQueue((q) => [...q, ...items]);
    void processQueue(items);
  };

  const resolveConflict = async (item: QueueItem, choice: "replace" | "keep_both" | "cancel") => {
    if (choice === "cancel") {
      setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "cancelled" } : x)));
      return;
    }
    setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "uploading" } : x)));
    try {
      await uploadFile(item.file, {
        department_id: effectiveDept,
        folder_path: item.folderPath || undefined,
        project_id: upProject,
        confidentiality_level: upLevel,
        category: upCategory,
        conflict: choice,
      });
      setQueue((q) => q.map((x) => (x.key === item.key ? { ...x, status: "done", progress: 100 } : x)));
      invalidate();
    } catch (error) {
      const err = contentError(error);
      setQueue((q) =>
        q.map((x) => (x.key === item.key ? { ...x, status: "error", message: err.message } : x)),
      );
    }
  };

  const [preview, setPreview] = useState<{ url: string; kind: "image" | "pdf" | "text"; name: string } | null>(null);
  const openPreview = async (file: StoredFile) => {
    const blob = await previewFile(file.id);
    const url = URL.createObjectURL(blob);
    const kind = file.mime_type?.startsWith("image/")
      ? "image"
      : file.mime_type === "application/pdf"
        ? "pdf"
        : "text";
    setPreview({ url, kind, name: file.original_name });
  };

  const doDownload = async (file: StoredFile) => {
    const blob = await downloadFile(file.id);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.original_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const folderAction = async (archive: boolean) => {
    if (folder === null || !effectiveDept) return;
    const affected = await setFolderArchived(folder, effectiveDept, archive);
    setNotice(`${t("files.folderArchived")} (${affected})`);
    invalidate();
  };

  const conflictItem = queue.find((q) => q.status === "conflict");

  return (
    <div>
      <PageBreadcrumb pageTitle={t("files.title")} />

      <div className="-mt-3">
        {showTrash && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-100 p-3 text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
            <p>{t("files.trashHint")}</p>
            <button
              type="button"
              className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
              onClick={() => setShowTrash(false)}
            >
              {t("files.backToFiles")}
            </button>
          </div>
        )}
        {notice && (
          <p className="mb-4 rounded-xl bg-success-50 p-4 text-sm font-medium text-success-700 dark:bg-success-950/30 dark:text-success-400">
            {notice}
          </p>
        )}

        {!showTrash && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length) enqueue(e.dataTransfer.files, upFolder, false);
            }}
            className={`mb-4 rounded-2xl border-2 border-dashed bg-white px-4 py-3 transition dark:bg-white/[0.03] ${
              dragOver
                ? "border-brand-400 bg-brand-50/60 dark:border-brand-500 dark:bg-brand-950/20"
                : "border-gray-300 dark:border-gray-700"
            }`}
          >
            <p className="mb-2.5 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200"><UploadIcon className="size-5 text-brand-500" />{t("files.dropHint")}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.department")}</span>
                <select value={effectiveDept} onChange={(e) => setUpDept(Number(e.target.value))} className={`${filterInputClass} w-full`}>
                  {flattenDepartments(departments.data ?? []).map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.project")}</span>
                <select
                  value={upProject ?? ""}
                  onChange={(e) => setUpProject(e.target.value ? Number(e.target.value) : null)}
                  className={`${filterInputClass} w-full`}
                >
                  <option value="">{t("editor.noProject")}</option>
                  {(projects.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("files.category")}</span>
                <select value={upCategory} onChange={(e) => setUpCategory(e.target.value as FileCategory)} className={`${filterInputClass} w-full`}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{t(`files.categories.${c}`)}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.confidentiality")}</span>
                <select value={upLevel} onChange={(e) => setUpLevel(e.target.value as Confidentiality)} className={`${filterInputClass} w-full`}>
                  <option value="public">🟢 {t("editor.levels.public")}</option>
                  <option value="internal">🟡 {t("editor.levels.internal")}</option>
                  <option value="confidential">🔴 {t("editor.levels.confidential")}</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("files.folder")}</span>
                <input value={upFolder} onChange={(e) => setUpFolder(e.target.value)} placeholder="projects/2026" className={`${filterInputClass} w-full`} dir="ltr" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-600"
              >
                {t("files.upload")}
              </button>
              <button type="button" onClick={() => folderInputRef.current?.click()} className={uploadSecondaryBtnCls}>
                {t("files.uploadFolder")}
              </button>
              <div className="ms-auto flex items-center gap-4">
                <span className="h-7 w-px bg-gray-300 dark:bg-gray-700" aria-hidden="true" />
                <button
                  type="button"
                  className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm font-semibold`}
                  onClick={() => setShowTrash(true)}
                >
                  {t("files.trashView")}
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) enqueue(e.target.files, upFolder, false);
                  e.target.value = "";
                }}
              />
              <input
                ref={(el) => {
                  folderInputRef.current = el;
                  el?.setAttribute("webkitdirectory", "");
                }}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files) enqueue(e.target.files, upFolder, true);
                  e.target.value = "";
                }}
              />
            </div>

            {queue.length > 0 && (
              <ul className="mt-4 grid gap-2">
                {queue.map((item) => (
                  <li key={item.key} className="rounded-xl border border-gray-100 bg-gray-50 p-3.5 text-sm dark:border-gray-800 dark:bg-gray-800/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-800 dark:text-white">{item.file.name}</span>
                      <span className="text-xs text-gray-500">
                        {item.status === "done" && "✓"}
                        {item.status === "error" && item.message}
                        {item.status === "cancelled" && "—"}
                        {(item.status === "uploading" || item.status === "waiting") && `${item.progress}%`}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                      <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${item.progress}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">{t("files.foldersViewOnly")}</p>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <aside className="h-fit rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={() => setFolder(null)}
            className={`block w-full rounded-xl px-3 py-2 text-start text-sm transition ${folder === null ? "bg-brand-50 font-semibold text-brand-600 dark:bg-brand-950/40 dark:text-brand-300" : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"}`}
          >
            {t("files.allFolders")}
          </button>
          <button
            type="button"
            onClick={() => setFolder("")}
            className={`block w-full rounded-xl px-3 py-2 text-start text-sm transition ${folder === "" ? "bg-brand-50 font-semibold text-brand-600 dark:bg-brand-950/40 dark:text-brand-300" : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"}`}
          >
            {t("files.rootFolder")}
          </button>
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm transition ${folder === f ? "bg-brand-50 font-semibold text-brand-600 dark:bg-brand-950/40 dark:text-brand-300" : "text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"}`}
              dir="ltr"
            >
              <FolderIcon className="size-4 shrink-0" />
              <span className="truncate">{f}</span>
            </button>
          ))}
          {canManageFolders && folder !== null && folder !== "" && !showTrash && (
            <div className="mt-3 grid gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
              <button type="button" className={btnCls} onClick={() => void folderAction(true)}>
                {t("files.archiveFolder")}
              </button>
              <button type="button" className={btnCls} onClick={() => void folderAction(false)}>
                {t("files.unarchiveFolder")}
              </button>
            </div>
          )}
        </aside>

        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("notes.searchPlaceholder")}
              className={`${filterInputClass} min-w-40 flex-1`}
            />
            <select
              value={filterDeptId ?? ""}
              onChange={(e) => setFilterDeptId(e.target.value ? Number(e.target.value) : undefined)}
              className={filterInputClass}
            >
              <option value="">{t("notes.allDepartments")}</option>
              {flattenDepartments(departments.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>{d.label}</option>
              ))}
            </select>
            <select
              value={filterProjectId ?? ""}
              onChange={(e) => setFilterProjectId(e.target.value ? Number(e.target.value) : undefined)}
              className={filterInputClass}
            >
              <option value="">{t("notes.allProjects")}</option>
              {(projects.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            {!showTrash && (
              <select
                value={filterState}
                onChange={(e) => setFilterState(e.target.value)}
                className={filterInputClass}
              >
                <option value="">{t("files.allFolders")}</option>
                <option value="available">{t("files.states.available")}</option>
                <option value="archived">{t("files.states.archived")}</option>
                <option value="checking">{t("files.states.checking")}</option>
              </select>
            )}
          </div>
          {visible.length === 0 && (
            <p className={emptyStateClass}>{t("files.empty")}</p>
          )}
          <div className={tableWrapClass}>
            <div className={tableScrollClass}>
              <table className="w-full">
                <tbody className={tbodyClass}>
                  {visible.map((file) => (
                    <tr key={file.id} className="h-14 transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
                      <td className={`${tdClass} max-w-[300px]`}>
                        <p title={file.original_name} className="truncate text-sm font-semibold text-gray-800 dark:text-white">
                          {file.original_name}
                        </p>
                        <div className="mt-1 flex items-center gap-2 truncate text-xs text-gray-500 dark:text-gray-400">
                          <span>{t(`files.categories.${file.category}`)}</span>
                          <span>· {formatSize(file.size)}</span>
                          <span>· {localizeSystemName(file.owner_name, locale)}</span>
                          {file.folder_path && <span dir="ltr">· {file.folder_path}</span>}
                          <span>· {t(`files.previewClasses.${file.preview_class}`)}</span>
                        </div>
                        {file.state === "checking" && (
                          <p className="mt-1 text-xs font-medium text-warning-600 dark:text-orange-400">
                            {t("files.checkingNote")}
                          </p>
                        )}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        <LevelBadge level={file.confidentiality_level} />
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>
                        <span className={`${pillClass} ${STATE_STYLES[file.state]}`}>
                          {t(`files.states.${file.state}`)}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {showTrash ? (
                            <>
                              <button type="button" className={btnCls} onClick={() => restoreFile(file.id).then(invalidate)}>
                                {t("files.restore")}
                              </button>
                              <button
                                type="button"
                                className={`${btnCls} text-error-600 dark:text-error-500`}
                                onClick={() => purgeFile(file.id).then(invalidate)}
                              >
                                {t("files.purge")}
                              </button>
                            </>
                          ) : (
                            <>
                              {file.preview_class === "preview" && file.state !== "checking" && (
                                <button type="button" className={btnCls} onClick={() => void openPreview(file)}>
                                  {t("files.preview")}
                                </button>
                              )}
                              <button type="button" className={btnCls} onClick={() => void doDownload(file)}>
                                {t("files.download")}
                              </button>
                              {(file.owner_id === user?.id || canManageFolders) && (
                                <button
                                  type="button"
                                  className={`${btnCls} text-error-600 dark:text-error-500`}
                                  onClick={() => trashFile(file.id).then(invalidate)}
                                >
                                  {t("files.trashAction")}
                                </button>
                              )}
                            </>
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
      </div>

      {conflictItem && (
        <div className={modalBackdropClass}>
          <div className={modalPanelClass}>
            <h3 className="mb-1 text-base font-semibold text-gray-800 dark:text-white">{t("files.conflictTitle")}</h3>
            <p className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-200">{conflictItem.file.name}</p>
            <p className="mb-4 text-sm text-gray-500">{t("files.conflictBody")}</p>
            <div className="grid gap-2">
              <button type="button" className={btnCls} onClick={() => void resolveConflict(conflictItem, "replace")}>
                {t("files.conflictReplace")}
              </button>
              <button type="button" className={btnCls} onClick={() => void resolveConflict(conflictItem, "keep_both")}>
                {t("files.conflictKeepBoth")}
              </button>
              <button type="button" className={btnCls} onClick={() => void resolveConflict(conflictItem, "cancel")}>
                {t("files.conflictCancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-gray-400/50 backdrop-blur-[32px]" onClick={() => setPreview(null)} />
          <div className="absolute inset-y-0 end-0 flex w-full max-w-xl flex-col overflow-auto bg-white p-6 shadow-theme-xl dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-base font-semibold text-gray-800 dark:text-white">{preview.name}</p>
              <button type="button" className={btnCls} onClick={() => setPreview(null)}>
                {t("files.close")}
              </button>
            </div>
            {preview.kind === "image" && <img src={preview.url} alt={preview.name} className="max-w-full rounded-xl border border-gray-100 dark:border-gray-800" />}
            {preview.kind === "pdf" && <iframe src={preview.url} title={preview.name} className="h-[75vh] w-full rounded-xl border border-gray-100 dark:border-gray-800" />}
            {preview.kind === "text" && <iframe src={preview.url} title={preview.name} className="h-[60vh] w-full rounded-xl border border-gray-100 dark:border-gray-800" />}
          </div>
        </div>
      )}
    </div>
  );
}
