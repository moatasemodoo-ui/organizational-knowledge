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
import { useTranslations } from "@/i18n";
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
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
 */

type SaveStatus = "local" | "syncing" | "synced";

export default function NoteEditorPage() {
  const { id } = useParams();
  const noteId = Number(id);
  const note = useNote(Number.isNaN(noteId) ? null : noteId);

  if (note.isLoading) return <p className="p-6 text-gray-500">…</p>;
  if (note.isError || !note.data) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <p className="rounded-lg bg-gray-100 p-4 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          هذه الملاحظة غير متاحة.
        </p>
        <Link to="/notes" className="mt-3 inline-block text-brand-600 hover:underline">
          ← عودة إلى الملاحظات
        </Link>
      </div>
    );
  }
  return <Editor key={note.data.id} note={note.data} />;
}

function Editor({ note }: { note: NoteDetail }) {
  const t = useTranslations("content");
  const tGraph = useTranslations("graph");
  const { user } = useAuth();
  const canEdit = user !== null && user.role !== "viewer";

  const updateNote = useUpdateNote(note.id);
  const saveVersionMutation = useSaveVersion(note.id);
  const restoreVersionMutation = useRestoreVersion(note.id);
  const compareMutation = useCompareVersions(note.id);
  const exportMutation = useExportNote();
  const versionsQuery = useNoteVersions(note.id, false);

  const [title, setTitle] = useState(note.title);
  const [docJson, setDocJson] = useState<TipTapDoc>(note.draft?.content ?? note.content);
  const [status, setStatus] = useState<SaveStatus>("synced");
  const [changeNote, setChangeNote] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [comparePair, setComparePair] = useState<ComparePair | null>(null);
  const [dialog, setDialog] = useState<EditorDialogKind | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);

  const dirtyRef = useRef(false);
  const lastSyncRef = useRef(0);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<ReturnType<typeof useEditor>>(null);

  const localKey = `okp_draft_${note.id}`;

  const syncNow = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || !dirtyRef.current || !canEdit) return;
    setStatus("syncing");
    try {
      await saveDraft(note.id, editor.getJSON() as TipTapDoc);
      dirtyRef.current = false;
      lastSyncRef.current = Date.now();
      localStorage.removeItem(localKey);
      setStatus("synced");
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
          "prose prose-sm sm:prose dark:prose-invert max-w-none min-h-[320px] rounded-b-xl border border-gray-200 bg-white p-4 focus:outline-none dark:border-gray-800 dark:bg-gray-900",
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
      setDocJson(json);
      dirtyRef.current = true;
      setStatus("local");
      // Instant save on this device — no server call per keystroke.
      try {
        localStorage.setItem(localKey, JSON.stringify(json));
      } catch {
        /* storage full — server sync still protects the work */
      }
      // Sync after a 10-second pause…
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = setTimeout(() => void syncNow(), 10_000);
    },
    onBlur: () => {
      // …and immediately when the editor loses focus.
      void syncNow();
    },
  });
  useEffect(() => {
    editorRef.current = editor;
    lastSyncRef.current = Date.now();
  }, [editor]);

  // While typing continuously, still sync at least every 30 seconds.
  useEffect(() => {
    const interval = setInterval(() => {
      if (dirtyRef.current && Date.now() - lastSyncRef.current >= 30_000) {
        void syncNow();
      }
    }, 5_000);
    return () => {
      clearInterval(interval);
      // Leaving the note: one last immediate sync attempt.
      void syncNow();
    };
  }, [syncNow]);

  const suggestions: Suggestion[] = useMemo(
    () => analyzeDocument(docJson),
    [docJson],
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

  const doExport = (format: "md" | "pdf") => {
    exportMutation.mutate(
      { id: note.id, format },
      {
        onSuccess: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${note.title}.${format === "md" ? "md" : "pdf"}`;
          a.click();
          URL.revokeObjectURL(url);
        },
      },
    );
  };

  const statusText =
    status === "local" ? t("editor.savedLocally") : status === "syncing" ? t("editor.syncing") : t("editor.synced");

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/notes" className="text-sm text-brand-600 hover:underline">
          ← {t("notes.backToNotes")}
        </Link>
        <Link
          to={`/graph?type=note&id=${note.id}`}
          className="text-sm text-brand-600 hover:underline"
        >
          {tGraph("title")}
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-start gap-3">
        <input
          value={title}
          disabled={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title !== note.title && applyMeta({ title })}
          placeholder={t("editor.titlePlaceholder")}
          className="min-w-64 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-lg font-semibold dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        />
        <LevelBadge level={note.confidentiality_level} />
        <span className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-500 dark:bg-gray-800 dark:text-gray-400">
          {statusText}
        </span>
      </div>

      {note.draft && (
        <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-900/30 dark:text-blue-200">
          {t("editor.draftRestored")}
        </p>
      )}
      {metaError && (
        <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          <p>{metaError}</p>
          {suggested && (
            <button
              type="button"
              className="mt-1 font-medium underline"
              onClick={() => {
                setTitle(suggested);
                applyMeta({ title: suggested });
              }}
            >
              {t("notes.useSuggested")}: {suggested}
            </button>
          )}
        </div>
      )}
      {note.aliases.length > 0 && (
        <p className="mt-2 text-xs text-gray-500">
          {t("editor.aliases")}: {note.aliases.join("، ")}
        </p>
      )}

      <MetaBar note={note} canEdit={canEdit} onApply={applyMeta} />

      {canEdit && <EditorToolbar editor={editor} onDialog={setDialog} />}
      <EditorContent editor={editor} />

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-wrap items-start gap-2">
          {canEdit && (
            <>
              <input
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder={t("editor.changeNote")}
                className="w-64 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
              <button
                type="button"
                disabled={saveVersionMutation.isPending}
                onClick={async () => {
                  await syncNow();
                  saveVersionMutation.mutate(changeNote || undefined, {
                    onSuccess: () => setChangeNote(""),
                  });
                }}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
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
          <button type="button" className={btnCls} onClick={() => doExport("md")}>
            {t("editor.export")}: {t("editor.exportText")}
          </button>
        </div>

        {canEdit && (
          <FormatAssistantPanel
            suggestions={suggestions}
            onApply={(suggestion) => {
              const next = applySuggestion(docJson, suggestion, { title });
              editor.commands.setContent(next);
            }}
          />
        )}
      </div>

      {showHistory && (
        <VersionHistoryPanel
          versions={versionsQuery.data ?? []}
          canEdit={canEdit}
          onRestore={(versionId) => restoreVersionMutation.mutate(versionId)}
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
          onClose={() => setDialog(null)}
          onInsert={(url) => {
            editor.chain().focus().setImage({ src: url }).run();
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
