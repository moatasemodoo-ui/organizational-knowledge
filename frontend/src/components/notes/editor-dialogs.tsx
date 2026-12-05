import {
  modalBackdropClass,
  modalPanelClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { useTranslations } from "@/i18n";
import { UploadIcon } from "@/icons";
import {
  contentError,
  fetchFile,
  fetchNotes,
  uploadFile,
  type Confidentiality,
  type NoteSummary,
  type StoredFile,
} from "@/services/content";
import { useEffect, useRef, useState } from "react";
import { btnCls, inputCls } from "./shared";

/**
 * The editor's insert dialogs (Module 2): link to another note, web
 * link, table and image — everything is inserted through a dialog,
 * never through typed syntax.
 */

function DialogShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className={modalBackdropClass} onClick={onClose}>
      <div
        className={modalPanelClass}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-4 text-base font-semibold text-gray-800 dark:text-white">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function NoteLinkDialog({ onClose, onPick }: { onClose: () => void; onPick: (note: NoteSummary) => void }) {
  const t = useTranslations("content");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NoteSummary[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchNotes({ search: query || undefined }).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <DialogShell title={t("editor.linkDialog.title")} onClose={onClose}>
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("editor.linkDialog.search")}
        className={inputCls}
      />
      <ul className="mt-3 max-h-64 overflow-auto">
        {results.length === 0 && <li className="p-2 text-sm text-gray-500">{t("editor.linkDialog.empty")}</li>}
        {results.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => onPick(note)}
              className="w-full rounded-lg p-2 text-start hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <span className="block font-medium text-gray-800 dark:text-white">{note.title}</span>
              <span className="text-xs text-gray-500">{note.department_name}</span>
            </button>
          </li>
        ))}
      </ul>
    </DialogShell>
  );
}

export function WebLinkDialog({ onClose, onApply }: { onClose: () => void; onApply: (url: string | null) => void }) {
  const t = useTranslations("content");
  const [url, setUrl] = useState("https://");
  return (
    <DialogShell title={t("editor.webLinkDialog.title")} onClose={onClose}>
      <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onApply(url)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
        >
          {t("editor.webLinkDialog.apply")}
        </button>
        <button type="button" onClick={() => onApply(null)} className={btnCls}>
          {t("editor.webLinkDialog.remove")}
        </button>
      </div>
    </DialogShell>
  );
}

export function TableDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (rows: number, cols: number) => void }) {
  const t = useTranslations("content");
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  return (
    <DialogShell title={t("editor.tableDialog.title")} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("editor.tableDialog.rows")}</span>
          <input type="number" min={1} max={20} value={rows} onChange={(e) => setRows(Number(e.target.value))} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("editor.tableDialog.cols")}</span>
          <input type="number" min={1} max={10} value={cols} onChange={(e) => setCols(Number(e.target.value))} className={inputCls} />
        </label>
      </div>
      <button
        type="button"
        onClick={() => onInsert(rows, cols)}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
      >
        {t("editor.tableDialog.insert")}
      </button>
    </DialogShell>
  );
}

const ALLOWED_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 100 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isSupportedImageFile(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) return false;
  if (file.type && !ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) return false;
  return true;
}

export function ImageDialog({
  departmentId,
  confidentialityLevel,
  onClose,
  onInsertUrl,
  onInsertFile,
}: {
  departmentId: number;
  confidentialityLevel: Confidentiality;
  onClose: () => void;
  onInsertUrl: (url: string) => void;
  onInsertFile: (file: StoredFile) => void;
}) {
  const t = useTranslations("content");
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [url, setUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [phase, setPhase] = useState<"idle" | "selected" | "uploading" | "checking" | "ready" | "conflict">("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [selectedFile]);

  const handlePickedFile = (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (!isSupportedImageFile(file)) {
      setSelectedFile(null);
      setPhase("idle");
      setErrorMsg(t("editor.imageDialog.invalidType"));
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setPhase("idle");
      setErrorMsg(t("editor.imageDialog.emptyFile"));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setSelectedFile(null);
      setPhase("idle");
      setErrorMsg(t("editor.imageDialog.tooLarge"));
      return;
    }
    setSelectedFile(file);
    setPhase("selected");
  };

  const resetSelection = () => {
    setSelectedFile(null);
    setPhase("idle");
    setProgress(0);
    setErrorMsg(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const mapUploadError = (error: unknown): string => {
    const err = contentError(error);
    switch (err.code) {
      case "file_infected":
        return t("editor.imageDialog.rejectedUnsafe");
      case "blocked_extension":
        return t("editor.imageDialog.invalidType");
      case "invalid_file_name":
        return t("editor.imageDialog.invalidName");
      case "forbidden":
        return t("editor.imageDialog.notAllowed");
      default:
        return err.message || t("editor.imageDialog.uploadFailed");
    }
  };

  const settleAndInsert = async (uploaded: StoredFile) => {
    let current = uploaded;
    if (current.state === "checking") {
      setPhase("checking");
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        if (cancelledRef.current) return;
        try {
          current = await fetchFile(current.id);
          if (current.state === "available" || current.state === "archived") break;
        } catch {
          setPhase("selected");
          setErrorMsg(t("editor.imageDialog.rejectedUnsafe"));
          return;
        }
      }
    }
    if (cancelledRef.current) return;
    if (current.state !== "available" && current.state !== "archived") {
      setPhase("selected");
      setErrorMsg(t("editor.imageDialog.stillChecking"));
      return;
    }
    setPhase("ready");
    onInsertFile(current);
  };

  const startUpload = async (conflict?: "replace" | "keep_both") => {
    if (!selectedFile) return;
    setErrorMsg(null);
    setProgress(0);
    setPhase("uploading");
    try {
      const uploaded = await uploadFile(
        selectedFile,
        {
          department_id: departmentId,
          confidentiality_level: confidentialityLevel,
          category: "image",
          conflict,
        },
        (percent) => {
          if (cancelledRef.current) return;
          setProgress(percent);
          if (percent >= 100) {
            setPhase("checking");
          }
        },
      );
      if (cancelledRef.current) return;
      await settleAndInsert(uploaded);
    } catch (error) {
      if (cancelledRef.current) return;
      const err = contentError(error);
      if (err.code === "name_conflict") {
        setPhase("conflict");
        return;
      }
      setPhase("selected");
      setErrorMsg(mapUploadError(error));
    }
  };

  const busy = phase === "uploading" || phase === "checking" || phase === "ready";

  return (
    <DialogShell title={t("editor.imageDialog.title")} onClose={busy ? () => undefined : onClose}>
      <div role="tablist" className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "upload"}
          disabled={busy}
          onClick={() => {
            setErrorMsg(null);
            setMode("upload");
          }}
          className={`h-10 rounded-lg px-3 text-xs font-semibold transition ${
            mode === "upload"
              ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          }`}
        >
          {t("editor.imageDialog.uploadTab")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "url"}
          disabled={busy}
          onClick={() => {
            setErrorMsg(null);
            setMode("url");
          }}
          className={`h-10 rounded-lg px-3 text-xs font-semibold transition ${
            mode === "url"
              ? "bg-white text-gray-900 shadow-xs dark:bg-gray-900 dark:text-white"
              : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          }`}
        >
          {t("editor.imageDialog.urlTab")}
        </button>
      </div>

      {mode === "upload" ? (
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => handlePickedFile(e.target.files?.[0])}
          />

          {errorMsg && (
            <p
              role="alert"
              className="mb-3 rounded-xl bg-error-50 px-3.5 py-2.5 text-xs font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400"
            >
              {errorMsg}
            </p>
          )}

          {phase === "idle" && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handlePickedFile(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition ${
                dragOver
                  ? "border-brand-500 bg-brand-50/50 dark:bg-brand-500/10"
                  : "border-gray-300 bg-gray-50/60 dark:border-gray-700 dark:bg-white/[0.02]"
              }`}
            >
              <UploadIcon className="mx-auto mb-2 size-7 text-gray-400 dark:text-gray-500" />
              <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                {t("editor.imageDialog.dropHint")}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {t("editor.imageDialog.formatsHint")}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-xs`}
                >
                  {t("editor.imageDialog.chooseFile")}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-xs`}
                >
                  {t("editor.imageDialog.cancel")}
                </button>
              </div>
            </div>
          )}

          {phase !== "idle" && selectedFile && (
            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-800 dark:bg-white/[0.02]">
              <div className="flex items-center gap-3">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={selectedFile.name}
                    className="size-14 shrink-0 rounded-lg border border-gray-200 bg-white object-cover dark:border-gray-700"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-800 dark:text-white">
                    {selectedFile.name}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>

              {(phase === "uploading" || phase === "checking" || phase === "ready") && (
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-xs font-medium text-gray-600 dark:text-gray-300">
                    <span>
                      {phase === "uploading"
                        ? t("editor.imageDialog.statusUploading")
                        : phase === "checking"
                          ? t("editor.imageDialog.statusChecking")
                          : t("editor.imageDialog.statusReady")}
                    </span>
                    {phase === "uploading" && <span>{progress}%</span>}
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-all"
                      style={{ width: `${phase === "uploading" ? progress : 100}%` }}
                    />
                  </div>
                </div>
              )}

              {phase === "conflict" && (
                <div className="mt-3 rounded-lg border border-warning-200 bg-warning-50/70 p-3 dark:border-warning-900/40 dark:bg-warning-950/20">
                  <p className="text-xs font-semibold text-gray-800 dark:text-white">
                    {t("files.conflictTitle")}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-300">
                    {t("files.conflictBody")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void startUpload("replace")}
                      className={`${primaryBtnClass} h-10 rounded-xl px-3 text-xs`}
                    >
                      {t("files.conflictReplace")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void startUpload("keep_both")}
                      className={`${secondaryBtnClass} h-10 rounded-xl px-3 text-xs`}
                    >
                      {t("files.conflictKeepBoth")}
                    </button>
                    <button
                      type="button"
                      onClick={resetSelection}
                      className={`${secondaryBtnClass} h-10 rounded-xl px-3 text-xs`}
                    >
                      {t("editor.imageDialog.cancel")}
                    </button>
                  </div>
                </div>
              )}

              {phase === "selected" && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void startUpload()}
                    className={`${primaryBtnClass} h-11 rounded-xl px-4 text-xs`}
                  >
                    {t("editor.imageDialog.uploadAndInsert")}
                  </button>
                  <button
                    type="button"
                    onClick={resetSelection}
                    className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-xs`}
                  >
                    {t("editor.imageDialog.cancel")}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
              {t("editor.imageDialog.url")}
            </span>
            <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!url.trim()}
              onClick={() => onInsertUrl(url.trim())}
              className={`${primaryBtnClass} h-11 rounded-xl px-4 text-xs`}
            >
              {t("editor.imageDialog.insert")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-xs`}
            >
              {t("editor.imageDialog.cancel")}
            </button>
          </div>
        </div>
      )}
    </DialogShell>
  );
}
