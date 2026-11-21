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
