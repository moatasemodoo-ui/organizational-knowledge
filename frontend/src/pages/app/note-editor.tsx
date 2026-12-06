import { EditorHelpDialog } from "@/components/notes/editor-help-dialog";
import { AliasesPanel, BacklinksPanel, RenameNoteDialog } from "@/components/notes/note-panels";
import { ComponentCard, secondaryBtnClass } from "@/components/shared/component-card";
import { ArrowLeftIcon } from "@/icons";
import { EditorToolbar } from "@/components/notes/editor-toolbar";
import {
  ImageDialog,
  NoteLinkDialog,
  TableDialog,
  WebLinkDialog,
} from "@/components/notes/editor-dialogs";
import { FormatAssistantPanel } from "@/components/notes/format-assistant-panel";
import { MetaBar, type MetaPayload } from "@/components/notes/meta-bar";
import { btnCls, type EditorDialogKind } from "@/components/notes/shared";
import {
  VersionHistoryPanel,
  type ComparePair,
} from "@/components/notes/version-history";
import { useAuth } from "@/contexts/auth-context";
import {
  useCompareVersions,
  useExportNote,
  useNote,
  useNoteVersions,
  useRestoreVersion,
  useSaveVersion,
  useUpdateNote,
} from "@/hooks/use-content";
import { useLocale, useTranslations } from "@/i18n";
import {
  analyzeDocument,
  applySuggestion,
  type Suggestion,
  type TipTapDoc,
} from "@/lib/format-assistant";
import { editorExtensions } from "@/lib/tiptap";
import {
  contentError,
  saveDraft,
  type NoteDetail,
  type NoteSummary,
} from "@/services/content";
import { EditorContent, useEditor } from "@tiptap/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LevelBadge } from "./notes";

export { NoteCreatePage } from "@/components/notes/note-create-page";

/**
 * Module 2 — the note editor page.
 *
 * This file owns the page state and the smart-autosave engine; the
 * visible pieces live in src/components/notes/ (toolbar, meta bar,
 * format assistant, version history, dialogs, create page).
 *
 * Plain-language rules kept here:
 *  - The user only ever sees مسودة (draft) and إصدار محفوظ (saved
 *    version). The storage format is never named.
 *  - Typing saves instantly on this device, then quietly syncs the
 *    draft to the server (10 s pause / at most every 30 s / on blur).
 *    A draft NEVER becomes a version — only the explicit save button
 *    creates one.
 *  - The format assistant suggests; it never blocks and never scolds.
 *
 * Fixes applied in this revision:
 *  1. Restoring a version (or any server-side content change) now
 *     refreshes the editor, the title and the assistant mirror —
 *     unless the user has unsaved typing, which is never clobbered.
 *  2. Autosave race closed: a sync only clears the dirty flag and
 *     the on-device draft when no typing happened while its request
 *     was in flight; otherwise it stays dirty and re-syncs shortly.
 *  3. The assistant mirror (docJson) is debounced (600 ms) instead
 *     of a full re-render + full-document analysis per keystroke.
 *  4. The editor's editable flag follows the user's role live
 *     (setEditable effect) instead of freezing at creation time.
 *  5. The title re-syncs from the server when it is not being
 *     edited, and the "use suggested title" button no longer
 *     triggers a blur-save of the old title before its own click.
 *  6. Export filenames are sanitized; note.aliases is null-safe.
 */

type SaveStatus = "local" | "syncing" | "synced";

export default function NoteEditorPage() {
  const { id } = useParams();
  const noteId = Number(id);
  const note = useNote(Number.isNaN(noteId) ? null : noteId);
  const t = useTranslations("content");

  if (note.isLoading) return <p className="p-6 text-gray-500">…</p>;
  if (note.isError || !note.data) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <p className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {t("notes.notFound")}
        </p>
        <Link to="/notes" className={`${secondaryBtnClass} mt-4`}>
          <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" />
          <span>{t("notes.backToNotes")}</span>
        </Link>
      </div>
    );
  }
  return <Editor key={note.data.id} note={note.data} />;
}

function Editor({ note }: { note: NoteDetail }) {
  const t = useTranslations("content");
  const tGraph = useTranslations("graph");
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEdit = user !== null && user.role !== "viewer";
  const queryClient = useQueryClient();

  const updateNote = useUpdateNote(note.id);
  const saveVersionMutation = useSaveVersion(note.id);
  const restoreVersionMutation = useRestoreVersion(note.id);
  const compareMutation = useCompareVersions(note.id);
  const exportMutation = useExportNote();
  const versionsQuery = useNoteVersions(note.id, false);

  const [docJson, setDocJson] = useState<TipTapDoc>(note.draft?.content ?? note.content);
  const [status, setStatus] = useState<SaveStatus>("synced");
  const [changeNote, setChangeNote] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [comparePair, setComparePair] = useState<ComparePair | null>(null);
  const [dialog, setDialog] = useState<EditorDialogKind | null>(null);
  const [showRename, setShowRename] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);

  const dirtyRef = useRef(false);
  const editSeqRef = useRef(0);
  const lastSyncRef = useRef(0);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const docTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);
  const lastServerJsonRef = useRef(
    JSON.stringify(note.draft?.content ?? note.content),
  );

  const localKey = `okp_draft_${note.id}`;

  const syncNow = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed || !dirtyRef.current || !canEdit) return;
    // Remember how far the user had typed when this sync started, so
    // we can tell whether newer edits arrived while it was in flight.
    const seqAtStart = editSeqRef.current;
    const snapshot = editor.getJSON() as TipTapDoc;
    setStatus("syncing");
    try {
      await saveDraft(note.id, snapshot);
      lastSyncRef.current = Date.now();
      if (editSeqRef.current === seqAtStart) {
        dirtyRef.current = false;
        // Remove the on-device draft only if it is still exactly the
        // snapshot we just sent — never a newer one typed meanwhile.
        try {
          if (localStorage.getItem(localKey) === JSON.stringify(snapshot)) {
            localStorage.removeItem(localKey);
          }
        } catch {
          /* storage unavailable — server copy already protects the work */
        }
        setStatus("synced");
      } else {
        // The user kept typing during the request: those edits are
        // NOT on the server yet, so stay dirty and sync again soon.
        setStatus("local");
        if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = setTimeout(() => void syncNow(), 2_000);
      }
    } catch {
      setStatus("local");
    }
  }, [note.id, canEdit, localKey]);

  const editor = useEditor({
    extensions: editorExtensions(),
    content: note.draft?.content ?? note.content,
    editable: canEdit,
    editorProps: {
      attributes: {
        class:
          "prose prose-sm sm:prose dark:prose-invert max-w-none min-h-[320px] px-4 py-4 focus:outline-none sm:px-6",
      },
      // Paste from Word: strip Word's private styles/classes so the
      // note keeps the system's own clean formatting.
      transformPastedHTML: (html) =>
        html
          .replace(/ class="[^"]*"/gi, "")
          .replace(/ style="[^"]*mso-[^"]*"/gi, "")
          .replace(/<o:p>[\s\S]*?<\/o:p>/gi, "")
          .replace(/<\/?span[^>]*>/gi, ""),
    },
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as TipTapDoc;
      editSeqRef.current += 1;
      dirtyRef.current = true;
      setStatus("local");
      // Instant save on this device — no server call per keystroke.
      try {
        localStorage.setItem(localKey, JSON.stringify(json));
      } catch {
        /* storage full — server sync still protects the work */
      }
      // Mirror for the format assistant, debounced: re-rendering the
      // page and re-analyzing the whole document per keystroke made
      // the editor (and its toolbar) sluggish on long notes.
      if (docTimerRef.current) clearTimeout(docTimerRef.current);
      docTimerRef.current = setTimeout(() => setDocJson(json), 600);
      // Sync after a 10-second pause…
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = setTimeout(() => void syncNow(), 10_000);
    },
    onBlur: ({ editor: ed }) => {
      // Flush the assistant mirror immediately on blur…
      setDocJson(ed.getJSON() as TipTapDoc);
      // …and sync right away when the editor loses focus.
      void syncNow();
    },
  });
  useEffect(() => {
    editorRef.current = editor;
    lastSyncRef.current = Date.now();
  }, [editor]);

  // The editable flag is an initial option in TipTap; keep it in
  // step with the signed-in user's role as it resolves or changes.
  useEffect(() => {
    editor?.setEditable(canEdit);
  }, [editor, canEdit]);

  // Server-side content changes (version restore, another device):
  // load them into the editor — unless the user has unsaved typing,
  // which is never overwritten.
  const serverContent = note.draft?.content ?? note.content;
  const serverJsonString = JSON.stringify(serverContent);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (serverJsonString === lastServerJsonRef.current) return;
    lastServerJsonRef.current = serverJsonString;
    if (dirtyRef.current) return;
    if (JSON.stringify(editor.getJSON()) === serverJsonString) return;
    editor.commands.setContent(serverContent);
    setDocJson(serverContent);
    setStatus("synced");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, serverJsonString]);

  // While typing continuously, still sync at least every 30 seconds.
  useEffect(() => {
    const interval = setInterval(() => {
      if (dirtyRef.current && Date.now() - lastSyncRef.current >= 30_000) {
        void syncNow();
      }
    }, 5_000);
    return () => {
      clearInterval(interval);
      if (docTimerRef.current) clearTimeout(docTimerRef.current);
      // Leaving the note: one last immediate sync attempt.
      void syncNow();
    };
  }, [syncNow]);

  const locale = useLocale();
  const suggestions: Suggestion[] = useMemo(
    () => analyzeDocument(docJson, locale === "en" ? "en" : "ar"),
    [docJson, locale],
  );

  if (!editor) return null;

  const applyMeta = (payload: MetaPayload) => {
    setMetaError(null);
    setSuggested(null);
    updateNote.mutate(payload, {
      onError: (err) => {
        const e = contentError(err);
        setMetaError(e.message);
        setSuggested(e.suggested_title ?? null);
      },
    });
  };

  const doExport = (format: "html" | "md" | "pdf") => {
    exportMutation.mutate(
      { id: note.id, format },
      {
        onSuccess: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          // Titles may contain characters that are illegal in file
          // names (/, :, *, …) — strip them before downloading.
          const safeTitle =
            note.title.replace(/[\\/:*?"<>|]/g, "").trim() || "note";
          a.download = `${safeTitle}.${format}`;
          a.click();
          URL.revokeObjectURL(url);
        },
      },
    );
  };

  const statusText =
    status === "local" ? t("editor.savedLocally") : status === "syncing" ? t("editor.syncing") : t("editor.synced");

  const statusPill =
    status === "local"
      ? "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400"
      : status === "syncing"
        ? "bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-500"
        : "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500";

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/notes" className={`${secondaryBtnClass} h-10 rounded-xl px-3.5 text-sm`}>
          <ArrowLeftIcon className="size-4 rtl:rotate-180" />
          <span>{t("notes.backToNotes")}</span>
        </Link>
        <div className="flex items-center gap-2">
          {!canEdit && (
            <button
              type="button"
              onClick={() => setDialog("help")}
              className={`${secondaryBtnClass} h-10 rounded-xl px-3.5 text-sm`}
            >
              {t("editor.toolbar.help")}
            </button>
          )}
          <Link
            to={`/graph?type=note&id=${note.id}`}
            className={`${secondaryBtnClass} h-10 rounded-xl px-3.5 text-sm`}
          >
            {tGraph("title")}
          </Link>
        </div>
      </div>

      {/* Editor surface (prototype NoteDetail composition): one white
          card holding title, meta strip, toolbar and the page itself. */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-5 sm:px-6">
          <h1 className="min-w-64 flex-1 text-xl font-bold text-gray-800 dark:text-white">
            {note.title}
          </h1>
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowRename(true)}
              className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-xs font-semibold`}
            >
              {t("editor.rename.button")}
            </button>
          )}
          <LevelBadge level={note.confidentiality_level} />
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-theme-xs font-medium ${statusPill}`}
          >
            {statusText}
          </span>
        </div>

        {note.draft && (
          <p className="mx-4 mt-4 rounded-xl bg-blue-light-50 p-4 text-sm font-medium text-blue-light-700 sm:mx-6 dark:bg-blue-light-950/30 dark:text-blue-light-400">
            {t("editor.draftRestored")}
          </p>
        )}
        {metaError && (
          <div className="mx-4 mt-3 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 sm:mx-6 dark:bg-error-950/30 dark:text-error-400">
            <p>{metaError}</p>
            {suggested && (
              <button
                type="button"
                className="mt-1 font-medium underline"
                onClick={() => applyMeta({ title: suggested })}
              >
                {t("notes.useSuggested")}: {suggested}
              </button>
            )}
          </div>
        )}

        <div className="mt-4">
          <MetaBar note={note} canEdit={canEdit} onApply={applyMeta} />
        </div>

        {canEdit && <EditorToolbar editor={editor} onDialog={setDialog} />}
        <div
          onClick={(e) => {
            const chip = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-note-link]");
            if (!chip) return;
            const targetId = chip.getAttribute("data-note-id");
            const accessible = chip.getAttribute("data-accessible") !== "false";
            if (targetId && accessible) {
              navigate(`/notes/${targetId}`);
            }
          }}
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      <div className="mt-6 grid gap-4 md:gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ComponentCard>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <>
                  <div className="w-64 max-w-full">
                    <input
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder={t("editor.changeNote")}
                      className="h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={saveVersionMutation.isPending}
                    onClick={async () => {
                      await syncNow();
                      saveVersionMutation.mutate(changeNote || undefined, {
                        onSuccess: () => setChangeNote(""),
                      });
                    }}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-50"
                  >
                    {t("editor.saveVersion")}
                  </button>
                </>
              )}
              <button
                type="button"
                className={btnCls}
                onClick={() => {
                  setShowHistory((v) => !v);
                  if (!versionsQuery.data) void versionsQuery.refetch();
                }}
              >
                {t("editor.history.title")} ({note.versions_count})
              </button>
              <button type="button" className={btnCls} onClick={() => doExport("pdf")}>
                {t("editor.export")}: {t("editor.exportPdf")}
              </button>
              <button type="button" className={btnCls} onClick={() => doExport("html")}>
                {t("editor.export")}: {t("editor.exportText")}
              </button>
            </div>
          </ComponentCard>
        </div>

        {canEdit && (
          <div className="lg:col-span-5">
            <FormatAssistantPanel
              suggestions={suggestions}
              onApply={(suggestion) => {
                const next = applySuggestion(docJson, suggestion, { title: note.title });
                editor.commands.setContent(next);
              }}
            />
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-4 md:gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <BacklinksPanel note={note} />
        </div>
        <div className="lg:col-span-5">
          <AliasesPanel note={note} canEdit={canEdit} />
        </div>
      </div>

      {showHistory && (
        <VersionHistoryPanel
          versions={versionsQuery.data ?? []}
          canEdit={canEdit}
          onRestore={(versionId) =>
            restoreVersionMutation.mutate(versionId, {
              onSuccess: () => {
                // The restore replaces the working content on the
                // server. Drop the local dirty state and refetch the
                // note; the server-content effect above then loads
                // the restored version into the editor.
                dirtyRef.current = false;
                editSeqRef.current += 1;
                try {
                  localStorage.removeItem(localKey);
                } catch {
                  /* storage unavailable */
                }
                void queryClient.invalidateQueries();
              },
            })
          }
          comparePair={comparePair}
          onPickCompare={(versionId) =>
            setComparePair((prev) =>
              prev === null
                ? { a: versionId, b: versionId }
                : prev.a === versionId
                  ? prev
                  : { a: prev.a, b: versionId },
            )
          }
          onRunCompare={(pair) => compareMutation.mutate(pair)}
          compareData={compareMutation.data}
        />
      )}

      {dialog === "noteLink" && (
        <NoteLinkDialog
          onClose={() => setDialog(null)}
          onPick={(target: NoteSummary) => {
            editor
              .chain()
              .focus()
              .insertContent({ type: "noteLink", attrs: { noteId: target.id, title: target.title } })
              .run();
            setDialog(null);
          }}
        />
      )}
      {dialog === "webLink" && (
        <WebLinkDialog
          onClose={() => setDialog(null)}
          onApply={(url) => {
            if (url) editor.chain().focus().setLink({ href: url }).run();
            else editor.chain().focus().unsetLink().run();
            setDialog(null);
          }}
        />
      )}
      {dialog === "table" && (
        <TableDialog
          onClose={() => setDialog(null)}
          onInsert={(rows, cols) => {
            editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
            setDialog(null);
          }}
        />
      )}
      {dialog === "image" && (
        <ImageDialog
          departmentId={note.department_id}
          confidentialityLevel={note.confidentiality_level}
          onClose={() => setDialog(null)}
          onInsertUrl={(url) => {
            editor.chain().focus().setImage({ src: url }).run();
            setDialog(null);
          }}
          onInsertFile={(uploaded) => {
            editor
              .chain()
              .focus()
              .insertContent({
                type: "fileImage",
                attrs: { fileId: uploaded.id, alt: uploaded.original_name, accessible: true },
              })
              .run();
            setDialog(null);
            setTimeout(() => void syncNow(), 0);
          }}
        />
      )}
      {dialog === "help" && <EditorHelpDialog onClose={() => setDialog(null)} />}
      {showRename && <RenameNoteDialog note={note} onClose={() => setShowRename(false)} />}
    </div>
  );
}
