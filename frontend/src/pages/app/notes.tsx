import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useCreateNoteFromTemplate,
  useDepartments,
  useNotes,
  useProjects,
  useRestoreNote,
  useTemplates,
  useTrashNote,
} from "@/hooks/use-content";
import { usePromoteNote } from "@/hooks/use-workflow";
import { useFormat } from "@/lib/format";
import { useTranslations } from "@/i18n";
import {
  contentError,
  type Confidentiality,
  type NoteSummary,
  type NoteTemplate,
} from "@/services/content";
import { workflowError } from "@/services/workflow";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

const LEVEL_STYLES: Record<Confidentiality, string> = {
  public: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  internal: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  confidential: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};
const LEVEL_DOTS: Record<Confidentiality, string> = {
  public: "🟢",
  internal: "🟡",
  confidential: "🔴",
};

export function LevelBadge({ level }: { level: Confidentiality }) {
  const t = useTranslations("content");
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${LEVEL_STYLES[level]}`}>
      <span aria-hidden>{LEVEL_DOTS[level]}</span>
      {t(`editor.levels.${level}`)}
    </span>
  );
}

/**
 * Module 2 — Notes list: my notes + everything I may read, with simple
 * filters, a trash view, and the two ways to start a note (blank or
 * from a template).
 */
export default function NotesPage() {
  const t = useTranslations("content");
  const tw = useTranslations("workflow");
  const { user } = useAuth();
  const { formatDate } = useFormat();
  const navigate = useNavigate();

  const promoteNote = usePromoteNote();
  const [promoteTarget, setPromoteTarget] = useState<NoteSummary | null>(null);
  const [promoteError, setPromoteError] = useState<{ message: string; solutions?: string[] } | null>(null);

  const doPromote = () => {
    if (!promoteTarget) return;
    setPromoteError(null);
    promoteNote.mutate(promoteTarget.id, {
      onSuccess: (doc) => {
        setPromoteTarget(null);
        void navigate(`/documents/${doc.id}`);
      },
      onError: (e) => {
        const err = workflowError(e);
        setPromoteError({ message: err.message, solutions: err.solutions });
      },
    });
  };

  const [search, setSearch] = useState("");
  const [mine, setMine] = useState(false);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [projectId, setProjectId] = useState<number | undefined>(undefined);
  const [showTrash, setShowTrash] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<NoteTemplate | null>(null);

  const departments = useDepartments();
  const projects = useProjects();
  const templates = useTemplates();
  const notes = useNotes({
    search: search || undefined,
    mine: mine || undefined,
    department_id: departmentId,
    project_id: projectId,
    trashed: showTrash || undefined,
  });
  const trashNote = useTrashNote();
  const restoreNote = useRestoreNote();
  const fromTemplate = useCreateNoteFromTemplate();

  const [templateTitle, setTemplateTitle] = useState("");
  const [templateDept, setTemplateDept] = useState<number>(0);
  const [templateFields, setTemplateFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [suggestedTitle, setSuggestedTitle] = useState<string | null>(null);

  const canWrite = user && user.role !== "viewer";

  const openTemplate = (template: NoteTemplate) => {
    setActiveTemplate(template);
    setTemplateTitle("");
    setTemplateFields({});
    setFormError(null);
    setSuggestedTitle(null);
    setTemplateDept(user?.department_id ?? 0);
  };

  const submitTemplate = () => {
    if (!activeTemplate) return;
    setFormError(null);
    fromTemplate.mutate(
      {
        template_id: activeTemplate.id,
        title: templateTitle,
        department_id: templateDept,
        fields: templateFields,
      },
      {
        onSuccess: (note) => navigate(`/notes/${note.id}`),
        onError: (error) => {
          const err = contentError(error);
          setFormError(err.message);
          setSuggestedTitle(err.suggested_title ?? null);
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("notes.title")}</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowTrash((v) => !v)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            {showTrash ? t("notes.backToNotes") : t("notes.trash")}
          </button>
          {canWrite && !showTrash && (
            <>
              <button
                type="button"
                onClick={() => setShowTemplates((v) => !v)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                {t("notes.fromTemplate")}
              </button>
              <Link
                to="/notes/new"
                className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-600"
              >
                {t("notes.newNote")}
              </Link>
            </>
          )}
        </div>
      </div>

      {showTemplates && !activeTemplate && (
        <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-3 font-medium text-gray-800 dark:text-white">{t("notes.chooseTemplate")}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {(templates.data ?? []).map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => openTemplate(template)}
                className="rounded-lg border border-gray-200 p-3 text-start hover:border-brand-400 hover:bg-brand-50 dark:border-gray-700 dark:hover:bg-gray-800"
              >
                <span className="block font-medium text-gray-800 dark:text-white">{template.name}</span>
                {template.description && (
                  <span className="mt-1 block text-sm text-gray-500 dark:text-gray-400">{template.description}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTemplate && (
        <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-1 font-medium text-gray-800 dark:text-white">{activeTemplate.name}</h2>
          <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t("notes.fillTemplate")}</p>
          <div className="grid gap-3">
            <label className="block">
              <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("notes.noteTitle")}</span>
              <input
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("editor.department")}</span>
              <select
                value={templateDept}
                onChange={(e) => setTemplateDept(Number(e.target.value))}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                <option value={0}>—</option>
                {flattenDepartments(departments.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </label>
            {activeTemplate.fields.map((field) => (
              <label key={field.name} className="block">
                <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">
                  {field.label}
                  {field.required ? " *" : ""}
                </span>
                {field.type === "textarea" ? (
                  <textarea
                    value={templateFields[field.name] ?? ""}
                    onChange={(e) => setTemplateFields({ ...templateFields, [field.name]: e.target.value })}
                    rows={3}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                ) : (
                  <input
                    type={field.type === "date" ? "date" : "text"}
                    value={templateFields[field.name] ?? ""}
                    onChange={(e) => setTemplateFields({ ...templateFields, [field.name]: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                )}
              </label>
            ))}
            {formError && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
                <p>{formError}</p>
                {suggestedTitle && (
                  <button
                    type="button"
                    className="mt-2 font-medium underline"
                    onClick={() => setTemplateTitle(suggestedTitle)}
                  >
                    {t("notes.useSuggested")}: {suggestedTitle}
                  </button>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={fromTemplate.isPending || !templateTitle || !templateDept}
                onClick={submitTemplate}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {t("notes.create")}
              </button>
              <button
                type="button"
                onClick={() => setActiveTemplate(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-700 dark:text-gray-200"
              >
                {t("notes.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("notes.searchPlaceholder")}
          className="min-w-52 flex-1 rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        />
        <select
          value={departmentId ?? ""}
          onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        >
          <option value="">{t("notes.allDepartments")}</option>
          {flattenDepartments(departments.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
        <select
          value={projectId ?? ""}
          onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        >
          <option value="">{t("notes.allProjects")}</option>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:text-gray-200">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          {t("notes.mineOnly")}
        </label>
      </div>

      {notes.isLoading && <p className="text-gray-500">…</p>}
      {notes.data && notes.data.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-500 dark:border-gray-700">
          {t("notes.empty")}
        </p>
      )}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
        {(notes.data ?? []).map((note) => (
          <li key={note.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <Link to={`/notes/${note.id}`} className="font-medium text-gray-800 hover:text-brand-600 dark:text-white">
                {note.title}
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <span>{note.department_name}</span>
                <span>· {note.owner_name}</span>
                <span>· {formatDate(note.updated_at)}</span>
                {note.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-gray-100 px-2 py-0.5 dark:bg-gray-800">{tag}</span>
                ))}
              </div>
            </div>
            <LevelBadge level={note.confidentiality_level} />
            {showTrash ? (
              <button
                type="button"
                onClick={() => restoreNote.mutate(note.id)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-700 dark:text-gray-200"
              >
                {t("notes.restore")}
              </button>
            ) : (
              canWrite &&
              note.owner_id === user?.id && (
                <>
                  {(note.versions_count ?? 0) >= 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoteError(null);
                        setPromoteTarget(note);
                      }}
                      className="rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600"
                    >
                      {tw("promote.button")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => trashNote.mutate(note.id)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-red-600 dark:border-gray-700"
                  >
                    {t("editor.delete")}
                  </button>
                </>
              )
            )}
          </li>
        ))}
      </ul>

      {promoteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-gray-900">
            <h2 className="font-semibold text-gray-800 dark:text-white">{tw("promote.confirmTitle")}</h2>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{tw("promote.confirmBody")}</p>
            <p className="mt-2 text-sm font-medium text-gray-800 dark:text-gray-100">«{promoteTarget.title}»</p>
            {promoteError && (
              <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
                <p>{promoteError.message}</p>
                {promoteError.solutions && (
                  <ul className="mt-1 list-inside list-disc">
                    {promoteError.solutions.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={promoteNote.isPending}
                onClick={doPromote}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {tw("promote.confirm")}
              </button>
              <button
                type="button"
                onClick={() => setPromoteTarget(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-700 dark:text-gray-200"
              >
                {tw("promote.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
