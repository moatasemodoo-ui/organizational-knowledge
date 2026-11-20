import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useCompareVersions,
  useCreateNote,
  useDepartments,
  useExportNote,
  useNote,
  useNoteVersions,
  useProjects,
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
import { EMPTY_DOC, editorExtensions } from "@/lib/tiptap";
import {
  contentError,
  fetchNotes,
  saveDraft,
  type Confidentiality,
  type NoteDetail,
  type NoteSummary,
} from "@/services/content";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LevelBadge } from "./notes";

/**
 * Module 2 — the note editor.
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

const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white";
const btnCls =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800";

// ------------------------------------------------------------------ create

/** /notes/new — metadata first, then straight into the editor. */
export function NoteCreatePage() {
  const t = useTranslations("content");
  const { user } = useAuth();
  const navigate = useNavigate();
  const departments = useDepartments();
  const projects = useProjects();
  const createNote = useCreateNote();

  const [title, setTitle] = useState("");
  const [departmentId, setDepartmentId] = useState<number>(0);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [level, setLevel] = useState<Confidentiality>("internal");
  const [tags, setTags] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState<string | null>(null);

  // Default to the department the user last worked in.
  const effectiveDepartmentId =
    departmentId || user?.last_department_id || user?.department_id || 0;

  const submit = () => {
    setError(null);
    setSuggested(null);
    createNote.mutate(
      {
        title,
        department_id: effectiveDepartmentId,
        project_id: projectId,
        confidentiality_level: level,
        tags: tags.split(",").map((s) => s.trim()).filter(Boolean),
        content: EMPTY_DOC as TipTapDoc,
      },
      {
        onSuccess: (note) => navigate(`/notes/${note.id}`),
        onError: (err) => {
          const e = contentError(err);
          setError(e.message);
          setSuggested(e.suggested_title ?? null);
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <Link to="/notes" className="text-sm text-brand-600 hover:underline">
        ← {t("notes.backToNotes")}
      </Link>
      <h1 className="mb-5 mt-2 text-2xl font-semibold text-gray-800 dark:text-white">{t("notes.newNote")}</h1>
      <div className="grid gap-3">
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("notes.noteTitle")}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.department")}</span>
          <select value={effectiveDepartmentId} onChange={(e) => setDepartmentId(Number(e.target.value))} className={inputCls}>
            <option value={0}>—</option>
            {flattenDepartments(departments.data ?? []).map((d) => (
              <option key={d.id} value={d.id}>{d.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.project")}</span>
          <select
            value={projectId ?? ""}
            onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}
            className={inputCls}
          >
            <option value="">{t("editor.noProject")}</option>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.confidentiality")}</span>
          <select value={level} onChange={(e) => setLevel(e.target.value as Confidentiality)} className={inputCls}>
            <option value="public">🟢 {t("editor.levels.public")}</option>
            <option value="internal">🟡 {t("editor.levels.internal")}</option>
            <option value="confidential">🔴 {t("editor.levels.confidential")}</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.tags")}</span>
          <input value={tags} onChange={(e) => setTags(e.target.value)} className={inputCls} />
          <span className="mt-1 block text-xs text-gray-500">{t("editor.tagsHint")}</span>
        </label>
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
            <p>{error}</p>
            {suggested && (
              <button type="button" className="mt-2 font-medium underline" onClick={() => setTitle(suggested)}>
                {t("notes.useSuggested")}: {suggested}
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          disabled={!title || !effectiveDepartmentId || createNote.isPending}
          onClick={submit}
          className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
        >
          {t("notes.create")}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ editor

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
  const [comparePair, setComparePair] = useState<{ a: number; b: number } | null>(null);
  const [dialog, setDialog] = useState<"noteLink" | "webLink" | "table" | "image" | null>(null);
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

  const toolbar = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed?.isActive("bold") ?? false,
      italic: ed?.isActive("italic") ?? false,
      underline: ed?.isActive("underline") ?? false,
      strike: ed?.isActive("strike") ?? false,
      h1: ed?.isActive("heading", { level: 1 }) ?? false,
      h2: ed?.isActive("heading", { level: 2 }) ?? false,
      h3: ed?.isActive("heading", { level: 3 }) ?? false,
      bullet: ed?.isActive("bulletList") ?? false,
      ordered: ed?.isActive("orderedList") ?? false,
      quote: ed?.isActive("blockquote") ?? false,
      code: ed?.isActive("codeBlock") ?? false,
      canUndo: ed?.can().undo() ?? false,
      canRedo: ed?.can().redo() ?? false,
    }),
  });

  const suggestions: Suggestion[] = useMemo(
    () => analyzeDocument(docJson),
    [docJson],
  );

  if (!editor) return null;

  const toolBtn = (
    label: string,
    action: () => void,
    active = false,
    disabled = false,
  ) => (
    <button
      key={label}
      type="button"
      disabled={disabled}
      onClick={action}
      className={`rounded-md px-2 py-1 text-xs ${
        active
          ? "bg-brand-500 text-white"
          : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
      } disabled:opacity-40`}
    >
      {label}
    </button>
  );

  const applyMeta = (payload: Parameters<typeof updateNote.mutate>[0]) => {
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

      {canEdit && (
        <div className="mt-4 flex flex-wrap items-center gap-1 rounded-t-xl border border-b-0 border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-gray-800 dark:bg-gray-900">
          {toolBtn(t("editor.toolbar.undo"), () => editor.chain().focus().undo().run(), false, !toolbar?.canUndo)}
          {toolBtn(t("editor.toolbar.redo"), () => editor.chain().focus().redo().run(), false, !toolbar?.canRedo)}
          <span className="mx-1 h-5 w-px bg-gray-300 dark:bg-gray-700" />
          {toolBtn(t("editor.toolbar.bold"), () => editor.chain().focus().toggleBold().run(), toolbar?.bold)}
          {toolBtn(t("editor.toolbar.italic"), () => editor.chain().focus().toggleItalic().run(), toolbar?.italic)}
          {toolBtn(t("editor.toolbar.underline"), () => editor.chain().focus().toggleUnderline().run(), toolbar?.underline)}
          {toolBtn(t("editor.toolbar.strike"), () => editor.chain().focus().toggleStrike().run(), toolbar?.strike)}
          <span className="mx-1 h-5 w-px bg-gray-300 dark:bg-gray-700" />
          {toolBtn(t("editor.toolbar.heading1"), () => editor.chain().focus().toggleHeading({ level: 1 }).run(), toolbar?.h1)}
          {toolBtn(t("editor.toolbar.heading2"), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), toolbar?.h2)}
          {toolBtn(t("editor.toolbar.heading3"), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), toolbar?.h3)}
          <span className="mx-1 h-5 w-px bg-gray-300 dark:bg-gray-700" />
          {toolBtn(t("editor.toolbar.bulletList"), () => editor.chain().focus().toggleBulletList().run(), toolbar?.bullet)}
          {toolBtn(t("editor.toolbar.orderedList"), () => editor.chain().focus().toggleOrderedList().run(), toolbar?.ordered)}
          {toolBtn(t("editor.toolbar.quote"), () => editor.chain().focus().toggleBlockquote().run(), toolbar?.quote)}
          {toolBtn(t("editor.toolbar.code"), () => editor.chain().focus().toggleCodeBlock().run(), toolbar?.code)}
          <span className="mx-1 h-5 w-px bg-gray-300 dark:bg-gray-700" />
          {toolBtn(t("editor.toolbar.linkNote"), () => setDialog("noteLink"))}
          {toolBtn(t("editor.toolbar.linkWeb"), () => setDialog("webLink"))}
          {toolBtn(t("editor.toolbar.table"), () => setDialog("table"))}
          {toolBtn(t("editor.toolbar.image"), () => setDialog("image"))}
          {toolBtn(t("editor.toolbar.clear"), () => editor.chain().focus().unsetAllMarks().clearNodes().run())}
        </div>
      )}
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
          <aside className="rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
            <h3 className="mb-2 text-sm font-medium text-gray-800 dark:text-white">{t("editor.assistant.title")}</h3>
            {suggestions.length === 0 && (
              <p className="text-sm text-gray-500">{t("editor.assistant.empty")}</p>
            )}
            <ul className="grid gap-2">
              {suggestions.map((suggestion, i) => (
                <li
                  key={`${suggestion.rule}-${suggestion.path.join(".")}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-yellow-50 p-2 text-sm text-yellow-900 dark:bg-yellow-900/20 dark:text-yellow-100"
                >
                  <span>{suggestion.message}</span>
                  <button
                    type="button"
                    className="shrink-0 rounded-md bg-yellow-500/90 px-2 py-1 text-xs font-medium text-white hover:bg-yellow-600"
                    onClick={() => {
                      const next = applySuggestion(docJson, suggestion, { title });
                      editor.commands.setContent(next);
                    }}
                  >
                    {t("editor.assistant.apply")}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {showHistory && (
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h3 className="mb-3 font-medium text-gray-800 dark:text-white">{t("editor.history.title")}</h3>
          {(versionsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-gray-500">{t("editor.history.empty")}</p>
          )}
          <ul className="grid gap-2">
            {(versionsQuery.data ?? []).map((version) => (
              <li
                key={version.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 p-3 dark:border-gray-800"
              >
                <span className="font-medium text-gray-800 dark:text-white">
                  {t("editor.history.title")} {version.version_number}
                </span>
                <span className="text-xs text-gray-500">
                  {version.created_by_name} · {new Date(version.created_at).toLocaleString()}
                </span>
                {version.change_note && <span className="text-sm text-gray-600 dark:text-gray-300">{version.change_note}</span>}
                <span className="flex-1" />
                {canEdit && (
                  <button
                    type="button"
                    className={btnCls}
                    onClick={() => restoreVersionMutation.mutate(version.id)}
                  >
                    {t("editor.history.restore")}
                  </button>
                )}
                <button
                  type="button"
                  className={btnCls}
                  onClick={() =>
                    setComparePair((prev) =>
                      prev === null
                        ? { a: version.id, b: version.id }
                        : prev.a === version.id
                          ? prev
                          : { a: prev.a, b: version.id },
                    )
                  }
                >
                  {t("editor.history.compare")}
                </button>
              </li>
            ))}
          </ul>
          {comparePair && comparePair.a !== comparePair.b && (
            <button
              type="button"
              className="mt-3 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
              onClick={() => compareMutation.mutate(comparePair)}
            >
              {t("editor.history.compareWith")}: {comparePair.a} ← {comparePair.b}
            </button>
          )}
          {compareMutation.data && (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {[compareMutation.data.from, compareMutation.data.to].map((v) => (
                <div key={v.id} className="rounded-lg bg-gray-50 p-3 dark:bg-gray-800">
                  <p className="mb-2 text-xs font-medium text-gray-500">
                    {t("editor.history.title")} {v.version_number} · {new Date(v.created_at).toLocaleString()}
                  </p>
                  <pre className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-200">{v.plain_text}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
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

// ------------------------------------------------------------- meta fields

function MetaBar({
  note,
  canEdit,
  onApply,
}: {
  note: NoteDetail;
  canEdit: boolean;
  onApply: (payload: { department_id?: number; project_id?: number | null; confidentiality_level?: Confidentiality; tags?: string[] }) => void;
}) {
  const t = useTranslations("content");
  const departments = useDepartments();
  const projects = useProjects();
  const [tags, setTags] = useState(note.tags.join(", "));

  return (
    <div className="mt-3 grid gap-3 rounded-xl border border-gray-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-gray-800 dark:bg-gray-900">
      <label className="block">
        <span className="mb-1 block text-xs text-gray-500">{t("editor.department")}</span>
        <select
          value={note.department_id}
          disabled={!canEdit}
          onChange={(e) => onApply({ department_id: Number(e.target.value) })}
          className={inputCls}
        >
          {flattenDepartments(departments.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-gray-500">{t("editor.project")}</span>
        <select
          value={note.project_id ?? ""}
          disabled={!canEdit}
          onChange={(e) => onApply({ project_id: e.target.value ? Number(e.target.value) : null })}
          className={inputCls}
        >
          <option value="">{t("editor.noProject")}</option>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-gray-500">{t("editor.confidentiality")}</span>
        <select
          value={note.confidentiality_level}
          disabled={!canEdit}
          onChange={(e) => onApply({ confidentiality_level: e.target.value as Confidentiality })}
          className={inputCls}
        >
          <option value="public">🟢 {t("editor.levels.public")}</option>
          <option value="internal">🟡 {t("editor.levels.internal")}</option>
          <option value="confidential">🔴 {t("editor.levels.confidential")}</option>
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-gray-500">{t("editor.tags")}</span>
        <input
          value={tags}
          disabled={!canEdit}
          onChange={(e) => setTags(e.target.value)}
          onBlur={() => onApply({ tags: tags.split(",").map((s) => s.trim()).filter(Boolean) })}
          className={inputCls}
        />
      </label>
    </div>
  );
}

// ----------------------------------------------------------------- dialogs

function DialogShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-3 font-medium text-gray-800 dark:text-white">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function NoteLinkDialog({ onClose, onPick }: { onClose: () => void; onPick: (note: NoteSummary) => void }) {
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

function WebLinkDialog({ onClose, onApply }: { onClose: () => void; onApply: (url: string | null) => void }) {
  const t = useTranslations("content");
  const [url, setUrl] = useState("https://");
  return (
    <DialogShell title={t("editor.webLinkDialog.title")} onClose={onClose}>
      <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onApply(url)}
          className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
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

function TableDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (rows: number, cols: number) => void }) {
  const t = useTranslations("content");
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  return (
    <DialogShell title={t("editor.tableDialog.title")} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.tableDialog.rows")}</span>
          <input type="number" min={1} max={20} value={rows} onChange={(e) => setRows(Number(e.target.value))} className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.tableDialog.cols")}</span>
          <input type="number" min={1} max={10} value={cols} onChange={(e) => setCols(Number(e.target.value))} className={inputCls} />
        </label>
      </div>
      <button
        type="button"
        onClick={() => onInsert(rows, cols)}
        className="mt-3 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
      >
        {t("editor.tableDialog.insert")}
      </button>
    </DialogShell>
  );
}

function ImageDialog({ onClose, onInsert }: { onClose: () => void; onInsert: (url: string) => void }) {
  const t = useTranslations("content");
  const [url, setUrl] = useState("");
  return (
    <DialogShell title={t("editor.imageDialog.title")} onClose={onClose}>
      <label className="block">
        <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.imageDialog.url")}</span>
        <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} dir="ltr" />
      </label>
      <button
        type="button"
        disabled={!url}
        onClick={() => onInsert(url)}
        className="mt-3 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
      >
        {t("editor.imageDialog.insert")}
      </button>
    </DialogShell>
  );
}
