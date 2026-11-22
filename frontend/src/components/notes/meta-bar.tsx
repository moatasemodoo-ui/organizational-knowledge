import {
  flattenDepartments,
  useDepartments,
  useProjects,
} from "@/hooks/use-content";
import { useTranslations } from "@/i18n";
import type { Confidentiality, NoteDetail } from "@/services/content";
import { useState } from "react";
import { inputCls } from "./shared";

export type MetaPayload = {
  title?: string;
  department_id?: number;
  project_id?: number | null;
  confidentiality_level?: Confidentiality;
  tags?: string[];
};

/**
 * The note's metadata row (Module 2): department, project,
 * confidentiality level and tags. Changes apply on change/blur through
 * onApply; the parent owns the mutation and its error handling.
 */
export function MetaBar({
  note,
  canEdit,
  onApply,
}: {
  note: NoteDetail;
  canEdit: boolean;
  onApply: (payload: MetaPayload) => void;
}) {
  const t = useTranslations("content");
  const departments = useDepartments();
  const projects = useProjects();
  const [tags, setTags] = useState(note.tags.join(", "));

  return (
    <div className="grid gap-4 border-t border-gray-100 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 dark:border-gray-800">
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.department")}</span>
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
        <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.project")}</span>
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
        <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.confidentiality")}</span>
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
        <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("editor.tags")}</span>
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
