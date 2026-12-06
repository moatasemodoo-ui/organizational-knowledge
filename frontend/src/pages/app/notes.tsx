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
import { useLocale, useTranslations } from "@/i18n";
import { localizeSystemName } from "@/lib/localize-system-text";
import {
  contentError,
  type Confidentiality,
  type NoteSummary,
  type NoteTemplate,
} from "@/services/content";
import { workflowError } from "@/services/workflow";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  checkboxClass,
  ComponentCard,
  emptyStateClass,
  filterInputClass,
  formInputClass,
  formLabelClass,
  modalBackdropClass,
  modalPanelClass,
  pillClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PlusIcon, TrashBinIcon } from "@/icons";

const LEVEL_STYLES: Record<Confidentiality, string> = {
  public: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
  internal: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400",
  confidential: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500",
};
const LEVEL_DOTS: Record<Confidentiality, string> = {
  public: "bg-success-500",
  internal: "bg-warning-500",
  confidential: "bg-error-500",
};

export function LevelBadge({ level }: { level: Confidentiality }) {
  const t = useTranslations("content");
  return (
    <span
      className={`${pillClass} ${LEVEL_STYLES[level]}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${LEVEL_DOTS[level]}`} />
      {t(`editor.levels.${level}`)}
    </span>
  );
}

/** TailAdmin form-field language, shared by the template form below. */
const fieldClass = formInputClass;
const labelClass = formLabelClass;
const smallBtnClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";

/**
 * Module 2 — Notes list: my notes + everything I may read, with simple
 * filters, a trash view, and the two ways to start a note (blank or
 * from a template).
 *
 * Stage-2 re-skin: composition mirrors the prototype KnowledgeVault —
 * breadcrumb header, filter bar, note-card grid, prototype modal.
 * Presentation only; queries and actions are unchanged.
 */
export default function NotesPage() {
  const t = useTranslations("content");
  const tw = useTranslations("workflow");
  const locale = useLocale();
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

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [mine, setMine] = useState(() => searchParams.get("mine") === "1");
  const [departmentId, setDepartmentId] = useState<number | undefined>(() => {
    const v = searchParams.get("department_id");
    return v ? Number(v) : undefined;
  });
  const [projectId, setProjectId] = useState<number | undefined>(() => {
    const v = searchParams.get("project_id");
    return v ? Number(v) : undefined;
  });
  const tagParam = searchParams.get("tag") ?? undefined;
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
    tag: tagParam,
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
    <div>
      <PageBreadcrumb pageTitle={t("notes.title")} />

      {/* Combined filter + action row */}
      <div className="-mt-2 mb-5 flex flex-wrap items-center gap-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("notes.searchPlaceholder")}
          className={`${filterInputClass} min-w-40 flex-1`}
        />
        <select
          value={departmentId ?? ""}
          onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : undefined)}
          className={filterInputClass}
        >
          <option value="">{t("notes.allDepartments")}</option>
          {flattenDepartments(departments.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.label}</option>
          ))}
        </select>
        <select
          value={projectId ?? ""}
          onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : undefined)}
          className={filterInputClass}
        >
          <option value="">{t("notes.allProjects")}</option>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <label
          className={`flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium shadow-theme-xs transition ${
            mine
              ? "border-brand-300 bg-brand-50 text-brand-600 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-300"
              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300"
          }`}
        >
          <input
            type="checkbox"
            checked={mine}
            onChange={(e) => setMine(e.target.checked)}
            className={checkboxClass}
          />
          {t("notes.mineOnly")}
        </label>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTrash((v) => !v)}
            className={`${secondaryBtnClass} h-11 rounded-xl px-3.5 text-sm`}
          >
            <TrashBinIcon className="size-4" />
            {showTrash ? t("notes.backToNotes") : t("notes.trash")}
          </button>
          {canWrite && !showTrash && (
            <>
              <button
                type="button"
                onClick={() => setShowTemplates((v) => !v)}
                className={`${secondaryBtnClass} h-11 rounded-xl px-3.5 text-sm`}
              >
                {t("notes.fromTemplate")}
              </button>
              <Link to="/notes/new" className={`${primaryBtnClass} h-11 rounded-xl px-4 text-sm font-semibold`}>
                <PlusIcon className="size-4" />
                {t("notes.newNote")}
              </Link>
            </>
          )}
        </div>
      </div>

      {showTemplates && !activeTemplate && (
        <div className="mb-6">
          <ComponentCard title={t("notes.chooseTemplate")}>
            <div className="grid gap-3 sm:grid-cols-2">
              {(templates.data ?? []).map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => openTemplate(template)}
                  className="rounded-2xl border border-gray-200 bg-white p-5 text-start shadow-xs transition hover:border-brand-400 hover:shadow-theme-md dark:border-gray-800 dark:bg-gray-900"
                >
                  <span className="block text-sm font-bold text-gray-800 dark:text-white">
                    {template.name}
                  </span>
                  {template.description && (
                    <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                      {template.description}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </ComponentCard>
        </div>
      )}

      {activeTemplate && (
        <div className="mb-6">
          <ComponentCard title={activeTemplate.name} desc={t("notes.fillTemplate")}>
            <div className="grid gap-4">
              <label className="block">
                <span className={labelClass}>{t("notes.noteTitle")}</span>
                <input
                  value={templateTitle}
                  onChange={(e) => setTemplateTitle(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>{t("editor.department")}</span>
                <select
                  value={templateDept}
                  onChange={(e) => setTemplateDept(Number(e.target.value))}
                  className={fieldClass}
                >
                  <option value={0}>—</option>
                  {flattenDepartments(departments.data ?? []).map((d) => (
                    <option key={d.id} value={d.id}>{d.label}</option>
                  ))}
                </select>
              </label>
              {activeTemplate.fields.map((field) => (
                <label key={field.name} className="block">
                  <span className={labelClass}>
                    {field.label}
                    {field.required ? " *" : ""}
                  </span>
                  {field.type === "textarea" ? (
                    <textarea
                      value={templateFields[field.name] ?? ""}
                      onChange={(e) => setTemplateFields({ ...templateFields, [field.name]: e.target.value })}
                      rows={3}
                      className={`${fieldClass} h-auto`}
                    />
                  ) : (
                    <input
                      type={field.type === "date" ? "date" : "text"}
                      value={templateFields[field.name] ?? ""}
                      onChange={(e) => setTemplateFields({ ...templateFields, [field.name]: e.target.value })}
                      className={fieldClass}
                    />
                  )}
                </label>
              ))}
              {formError && (
                <div className="rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
                  <p>{formError}</p>
                  {suggestedTitle && (
                    <button
                      type="button"
                      className="mt-2 font-semibold underline"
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
                  className={primaryBtnClass}
                >
                  {t("notes.create")}
                </button>
                <button type="button" onClick={() => setActiveTemplate(null)} className={secondaryBtnClass}>
                  {t("notes.cancel")}
                </button>
              </div>
            </div>
          </ComponentCard>
        </div>
      )}

      {notes.isLoading && <p className="py-12 text-center text-xs text-gray-400">…</p>}
      {notes.data && notes.data.length === 0 && <p className={emptyStateClass}>{t("notes.empty")}</p>}

      {/* Note cards (prototype KnowledgeVault card grid) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(notes.data ?? []).map((note) => (
          <div
            key={note.id}
            className="group flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-xs transition hover:border-brand-400 hover:shadow-theme-md dark:border-gray-800 dark:bg-gray-900"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <Link
                  to={`/notes/${note.id}`}
                  className="line-clamp-2 text-sm font-bold text-gray-800 transition group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400"
                >
                  {note.title}
                </Link>
                <LevelBadge level={note.confidentiality_level} />
              </div>
              <div className="mt-1.5 truncate text-xs text-gray-400" title={`${note.department_name} · ${localizeSystemName(note.owner_name, locale)} · ${formatDate(note.updated_at)}`}>
                {note.department_name} · {localizeSystemName(note.owner_name, locale)} · {formatDate(note.updated_at)}
              </div>
              {note.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {note.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-gray-100 px-2 py-0.5 text-[10px] text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {(showTrash || (canWrite && note.owner_id === user?.id)) && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
              <span className="flex-1" />
              {showTrash ? (
                <button type="button" onClick={() => restoreNote.mutate(note.id)} className={smallBtnClass}>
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-600"
                      >
                        {tw("promote.button")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => trashNote.mutate(note.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-error-600 shadow-xs transition hover:bg-error-50 dark:border-gray-800 dark:bg-gray-900 dark:hover:bg-error-950/30"
                    >
                      {t("editor.delete")}
                    </button>
                  </>
                )
              )}
            </div>
            )}
          </div>
        ))}
      </div>

      {promoteTarget && (
        <div className={modalBackdropClass}>
          <div className={modalPanelClass}>
            <h2 className="text-base font-semibold text-gray-800 dark:text-white">
              {tw("promote.confirmTitle")}
            </h2>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{tw("promote.confirmBody")}</p>
            <p className="mt-2 text-sm font-medium text-gray-800 dark:text-gray-100">
              «{promoteTarget.title}»
            </p>
            {promoteError && (
              <div className="mt-3 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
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
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={promoteNote.isPending}
                onClick={doPromote}
                className={primaryBtnClass}
              >
                {tw("promote.confirm")}
              </button>
              <button type="button" onClick={() => setPromoteTarget(null)} className={secondaryBtnClass}>
                {tw("promote.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
