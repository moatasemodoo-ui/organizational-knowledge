import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useDepartments,
  useFiles,
  useProjects,
} from "@/hooks/use-content";
import { useTranslations } from "@/i18n";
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
  checking: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  available: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  archived: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  trashed: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  purged: "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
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

const inputCls =
  "rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white";
const btnCls =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800";

export default function FilesPage() {
  const t = useTranslations("content");
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [showTrash, setShowTrash] = useState(false);
  const [folder, setFolder] = useState<string | null>(null); // null = all folders
  const [search, setSearch] = useState("");

  const departments = useDepartments();
  const projects = useProjects();
  const filesQuery = useFiles(showTrash ? { state: "trashed" } : {});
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
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("files.title")}</h1>
        <button type="button" className={btnCls} onClick={() => setShowTrash((v) => !v)}>
          {showTrash ? t("files.backToFiles") : t("files.trashView")}
        </button>
      </div>

      {showTrash && (
        <p className="mb-4 rounded-lg bg-gray-100 p-3 text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          {t("files.trashHint")}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-900/30 dark:text-green-200">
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
          className={`mb-5 rounded-xl border-2 border-dashed p-4 ${
            dragOver ? "border-brand-500 bg-brand-50 dark:bg-gray-800" : "border-gray-300 dark:border-gray-700"
          }`}
        >
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{t("files.dropHint")}</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">{t("editor.department")}</span>
              <select value={effectiveDept} onChange={(e) => setUpDept(Number(e.target.value))} className={inputCls}>
                {flattenDepartments(departments.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">{t("editor.project")}</span>
              <select
                value={upProject ?? ""}
                onChange={(e) => setUpProject(e.target.value ? Number(e.target.value) : null)}
                className={inputCls}
              >
                <option value="">{t("editor.noProject")}</option>
                {(projects.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">{t("files.category")}</span>
              <select value={upCategory} onChange={(e) => setUpCategory(e.target.value as FileCategory)} className={inputCls}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{t(`files.categories.${c}`)}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">{t("editor.confidentiality")}</span>
              <select value={upLevel} onChange={(e) => setUpLevel(e.target.value as Confidentiality)} className={inputCls}>
                <option value="public">🟢 {t("editor.levels.public")}</option>
                <option value="internal">🟡 {t("editor.levels.internal")}</option>
                <option value="confidential">🔴 {t("editor.levels.confidential")}</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">{t("files.folder")}</span>
              <input value={upFolder} onChange={(e) => setUpFolder(e.target.value)} placeholder="projects/2026" className={inputCls} dir="ltr" />
            </label>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
            >
              {t("files.upload")}
            </button>
            <button type="button" onClick={() => folderInputRef.current?.click()} className={btnCls}>
              {t("files.uploadFolder")}
            </button>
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
                <li key={item.key} className="rounded-lg bg-white p-3 text-sm dark:bg-gray-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-800 dark:text-white">{item.file.name}</span>
                    <span className="text-xs text-gray-500">
                      {item.status === "done" && "✓"}
                      {item.status === "error" && item.message}
                      {item.status === "cancelled" && "—"}
                      {(item.status === "uploading" || item.status === "waiting") && `${item.progress}%`}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded bg-gray-200 dark:bg-gray-700">
                    <div className="h-full bg-brand-500 transition-all" style={{ width: `${item.progress}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">{t("files.foldersViewOnly")}</p>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <aside className="rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
          <button
            type="button"
            onClick={() => setFolder(null)}
            className={`block w-full rounded-lg px-2 py-1.5 text-start text-sm ${folder === null ? "bg-brand-50 font-medium text-brand-700 dark:bg-gray-800" : "text-gray-600 dark:text-gray-300"}`}
          >
            {t("files.allFolders")}
          </button>
          <button
            type="button"
            onClick={() => setFolder("")}
            className={`block w-full rounded-lg px-2 py-1.5 text-start text-sm ${folder === "" ? "bg-brand-50 font-medium text-brand-700 dark:bg-gray-800" : "text-gray-600 dark:text-gray-300"}`}
          >
            {t("files.rootFolder")}
          </button>
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFolder(f)}
              className={`block w-full rounded-lg px-2 py-1.5 text-start text-sm ${folder === f ? "bg-brand-50 font-medium text-brand-700 dark:bg-gray-800" : "text-gray-600 dark:text-gray-300"}`}
              dir="ltr"
            >
              📁 {f}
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
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("notes.searchPlaceholder")}
            className={`mb-3 w-full ${inputCls}`}
          />
          {visible.length === 0 && (
            <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-500 dark:border-gray-700">
              {t("files.empty")}
            </p>
          )}
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
            {visible.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-gray-800 dark:text-white">{file.original_name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                    <span>{t(`files.categories.${file.category}`)}</span>
                    <span>· {formatSize(file.size)}</span>
                    <span>· {file.owner_name}</span>
                    {file.folder_path && <span dir="ltr">· 📁 {file.folder_path}</span>}
                    <span>· {t(`files.previewClasses.${file.preview_class}`)}</span>
                  </div>
                  {file.state === "checking" && (
                    <p className="mt-1 text-xs text-yellow-700 dark:text-yellow-300">{t("files.checkingNote")}</p>
                  )}
                </div>
                <LevelBadge level={file.confidentiality_level} />
                <span className={`rounded-full px-2 py-0.5 text-xs ${STATE_STYLES[file.state]}`}>
                  {t(`files.states.${file.state}`)}
                </span>
                {showTrash ? (
                  <>
                    <button type="button" className={btnCls} onClick={() => restoreFile(file.id).then(invalidate)}>
                      {t("files.restore")}
                    </button>
                    <button
                      type="button"
                      className={`${btnCls} text-red-600`}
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
                        className={`${btnCls} text-red-600`}
                        onClick={() => trashFile(file.id).then(invalidate)}
                      >
                        {t("files.trashAction")}
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {conflictItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl dark:bg-gray-900">
            <h3 className="mb-1 font-medium text-gray-800 dark:text-white">{t("files.conflictTitle")}</h3>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setPreview(null)}>
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl bg-white p-4 dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-medium text-gray-800 dark:text-white">{preview.name}</p>
              <button type="button" className={btnCls} onClick={() => setPreview(null)}>
                {t("files.close")}
              </button>
            </div>
            {preview.kind === "image" && <img src={preview.url} alt={preview.name} className="max-w-full" />}
            {preview.kind === "pdf" && <iframe src={preview.url} title={preview.name} className="h-[70vh] w-full" />}
            {preview.kind === "text" && <iframe src={preview.url} title={preview.name} className="h-[50vh] w-full" />}
          </div>
        </div>
      )}
    </div>
  );
}
