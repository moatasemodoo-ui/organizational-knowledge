import { useAuth } from "@/contexts/auth-context";
import {
  useCreateTemplate,
  useRetireTemplate,
  useSuggestTemplate,
  useTemplateSuggestions,
  useTemplates,
  useUpdateTemplate,
} from "@/hooks/use-content";
import { useTranslations } from "@/i18n";
import { docToStructure, structureToDoc } from "@/lib/template-structure";
import {
  contentError,
  type NoteTemplate,
  type TemplateField,
} from "@/services/content";
import { useState } from "react";

/**
 * Templates page.
 *
 * Everyone sees the working templates and can suggest a new one.
 * Knowledge Managers and System Administrators additionally create,
 * edit (each save becomes a new template version), and retire
 * templates, and read the suggestions list.
 *
 * A template definition is DATA: fields + a text structure. In the
 * structure, each line becomes a paragraph, "# " starts a heading,
 * {field:key} inserts a filled field, and {date} {user} {department}
 * {title} are filled automatically.
 */

const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white";
const btnCls =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800";

interface DraftField extends TemplateField {
  key: string;
}

export default function TemplatesPage() {
  const t = useTranslations("content");
  const { user } = useAuth();
  const canManage =
    user?.role === "system_administrator" || user?.role === "knowledge_manager";

  const templates = useTemplates(canManage);
  const suggestions = useTemplateSuggestions(canManage);
  const createTemplate = useCreateTemplate();
  const updateTemplate = useUpdateTemplate();
  const retireTemplate = useRetireTemplate();
  const suggestTemplate = useSuggestTemplate();

  const [editing, setEditing] = useState<NoteTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<DraftField[]>([]);
  const [structure, setStructure] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [suggestName, setSuggestName] = useState("");
  const [suggestDesc, setSuggestDesc] = useState("");
  const [suggestSent, setSuggestSent] = useState(false);

  const startCreate = () => {
    setEditing(null);
    setCreating(true);
    setName("");
    setDescription("");
    setFields([]);
    setStructure("");
    setFormError(null);
  };

  const startEdit = (template: NoteTemplate) => {
    setCreating(false);
    setEditing(template);
    setName(template.name);
    setDescription(template.description ?? "");
    setFields(template.fields.map((f, i) => ({ ...f, key: `f${i}` })));
    setStructure(docToStructure(template.structure));
    setFormError(null);
  };

  const save = () => {
    setFormError(null);
    const payload = {
      name,
      description,
      fields: fields.map(({ key: _key, ...f }) => f),
      structure: structureToDoc(structure),
    };
    const onError = (err: unknown) => setFormError(contentError(err).message);
    if (editing) {
      updateTemplate.mutate({ id: editing.id, payload }, { onSuccess: () => setEditing(null), onError });
    } else {
      createTemplate.mutate(payload, { onSuccess: () => setCreating(false), onError });
    }
  };

  const showForm = creating || editing !== null;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("templates.title")}</h1>
        {canManage && (
          <button
            type="button"
            onClick={startCreate}
            className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-600"
          >
            {t("templates.new")}
          </button>
        )}
      </div>

      {showForm && (
        <div className="mb-5 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <div className="grid gap-3">
            <label className="block">
              <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("templates.name")}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("templates.description")}</span>
              <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
            </label>

            <fieldset>
              <legend className="mb-2 text-sm text-gray-600 dark:text-gray-300">{t("templates.fields")}</legend>
              <div className="grid gap-2">
                {fields.map((field) => (
                  <div key={field.key} className="flex flex-wrap items-end gap-2">
                    <label className="block flex-1">
                      <span className="mb-1 block text-xs text-gray-500">{t("templates.fieldName")}</span>
                      <input
                        value={field.name}
                        onChange={(e) =>
                          setFields(fields.map((f) => (f.key === field.key ? { ...f, name: e.target.value } : f)))
                        }
                        className={inputCls}
                        dir="ltr"
                      />
                    </label>
                    <label className="block flex-1">
                      <span className="mb-1 block text-xs text-gray-500">{t("templates.fieldLabel")}</span>
                      <input
                        value={field.label}
                        onChange={(e) =>
                          setFields(fields.map((f) => (f.key === field.key ? { ...f, label: e.target.value } : f)))
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs text-gray-500">{t("templates.fieldType")}</span>
                      <select
                        value={field.type}
                        onChange={(e) =>
                          setFields(
                            fields.map((f) =>
                              f.key === field.key ? { ...f, type: e.target.value as TemplateField["type"] } : f,
                            ),
                          )
                        }
                        className={inputCls}
                      >
                        <option value="text">{t("templates.types.text")}</option>
                        <option value="textarea">{t("templates.types.textarea")}</option>
                        <option value="date">{t("templates.types.date")}</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1 pb-2 text-sm text-gray-600 dark:text-gray-300">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) =>
                          setFields(fields.map((f) => (f.key === field.key ? { ...f, required: e.target.checked } : f)))
                        }
                      />
                      {t("templates.required")}
                    </label>
                    <button
                      type="button"
                      className="pb-2 text-sm text-red-600"
                      onClick={() => setFields(fields.filter((f) => f.key !== field.key))}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className={`${btnCls} mt-2`}
                onClick={() =>
                  setFields([
                    ...fields,
                    { key: `f${Date.now()}`, name: "", label: "", type: "text", required: false },
                  ])
                }
              >
                {t("templates.addField")}
              </button>
            </fieldset>

            <label className="block">
              <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("templates.structure")}</span>
              <textarea value={structure} onChange={(e) => setStructure(e.target.value)} rows={8} className={inputCls} />
              <span className="mt-1 block text-xs text-gray-500">{t("templates.structureHint")}</span>
            </label>

            {formError && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
                {formError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!name || createTemplate.isPending || updateTemplate.isPending}
                onClick={save}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {t("templates.save")}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                {t("notes.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
        {(templates.data ?? []).map((template) => (
          <li key={template.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-800 dark:text-white">{template.name}</p>
              {template.description && (
                <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{template.description}</p>
              )}
              <p className="mt-0.5 text-xs text-gray-400">
                {t("templates.version")} {template.version} · {template.fields.length} {t("templates.fields")}
              </p>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                template.status === "active"
                  ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                  : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
              }`}
            >
              {template.status === "active" ? t("templates.active") : t("templates.retired")}
            </span>
            {canManage && template.status === "active" && (
              <>
                <button type="button" className={btnCls} onClick={() => startEdit(template)}>
                  {t("templates.edit")}
                </button>
                <button
                  type="button"
                  className={`${btnCls} text-red-600`}
                  onClick={() => retireTemplate.mutate(template.id)}
                >
                  {t("templates.retire")}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
        <h2 className="mb-1 font-medium text-gray-800 dark:text-white">{t("templates.suggest")}</h2>
        <p className="mb-3 text-sm text-gray-500">{t("templates.suggestHint")}</p>
        {suggestSent ? (
          <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-900/30 dark:text-green-200">
            {t("templates.suggestSent")}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={suggestName}
              onChange={(e) => setSuggestName(e.target.value)}
              placeholder={t("templates.suggestName")}
              className={inputCls}
            />
            <input
              value={suggestDesc}
              onChange={(e) => setSuggestDesc(e.target.value)}
              placeholder={t("templates.description")}
              className={inputCls}
            />
            <button
              type="button"
              disabled={!suggestName || suggestTemplate.isPending}
              onClick={() =>
                suggestTemplate.mutate(
                  { name: suggestName, description: suggestDesc, fields: [] },
                  { onSuccess: () => setSuggestSent(true) },
                )
              }
              className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50 sm:col-span-2"
            >
              {t("templates.suggestSend")}
            </button>
          </div>
        )}
      </div>

      {canManage && (suggestions.data ?? []).length > 0 && (
        <div className="mt-6 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-3 font-medium text-gray-800 dark:text-white">{t("templates.suggest")}</h2>
          <ul className="grid gap-2">
            {(suggestions.data ?? []).map((s) => (
              <li key={s.id} className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
                <span className="font-medium text-gray-800 dark:text-white">{s.name}</span>
                <span className="text-gray-500"> · {s.user_name} · {new Date(s.created_at).toLocaleDateString()}</span>
                {s.description && <p className="mt-1 text-gray-600 dark:text-gray-300">{s.description}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
