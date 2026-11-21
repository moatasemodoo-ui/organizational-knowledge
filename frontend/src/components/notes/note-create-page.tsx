import { useAuth } from "@/contexts/auth-context";
import {
  flattenDepartments,
  useCreateNote,
  useDepartments,
  useProjects,
} from "@/hooks/use-content";
import { useTranslations } from "@/i18n";
import { EMPTY_DOC } from "@/lib/tiptap";
import type { TipTapDoc } from "@/lib/format-assistant";
import { contentError, type Confidentiality } from "@/services/content";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { inputCls } from "./shared";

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
