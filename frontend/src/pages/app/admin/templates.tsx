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
import {
  ComponentCard,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PlusIcon } from "@/icons";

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
  "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const labelCls = "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";
const btnCls = secondaryBtnClass;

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
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <PageBreadcrumb pageTitle={t("templates.title")} />
        </div>
        {canManage && (
          <button type="button" onClick={startCreate} className={primaryBtnClass}>
            <PlusIcon className="size-4" />
            {t("templates.new")}
          </button>
        )}
      </div>

      {showForm && (
        <div className="mb-6">
          <ComponentCard>
            <div className="grid gap-4">
              <label className="block">
                <span className={labelCls}>{t("templates.name")}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>{t("templates.description")}</span>
                <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
              </label>

              <fieldset>
                <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-400">{t("templates.fields")}</legend>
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
                    <label className="flex items-center gap-1.5 pb-2 text-sm text-gray-600 dark:text-gray-300">
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-500"
                        checked={field.required}
                        onChange={(e) =>
                          setFields(fields.map((f) => (f.key === field.key ? { ...f, required: e.target.checked } : f)))
                        }
                      />
                      {t("templates.required")}
                    </label>
                    <button
                      type="button"
                      className="pb-2 text-sm font-semibold text-error-600 hover:text-error-700"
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
                <span className={labelCls}>{t("templates.structure")}</span>
                <textarea value={structure} onChange={(e) => setStructure(e.target.value)} rows={8} className={`${inputCls} h-auto`} />
                <span className="mt-1 block text-xs text-gray-500">{t("templates.structureHint")}</span>
              </label>

              {formError && (
                <p className="rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
                  {formError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!name || createTemplate.isPending || updateTemplate.isPending}
                  onClick={save}
                  className={primaryBtnClass}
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
          </ComponentCard>
        </div>
      )}

      {/* Template cards (prototype AdminTemplates grid). */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(templates.data ?? []).map((template) => (
          <article
            key={template.id}
            className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-xs transition hover:border-brand-400 hover:shadow-theme-md dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-800 dark:text-white">{template.name}</h3>
              <span
                className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-theme-xs font-medium ${
                  template.status === "active"
                    ? "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500"
                    : "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-white/80"
                }`}
              >
                {template.status === "active" ? t("templates.active") : t("templates.retired")}
              </span>
            </div>
            {template.description && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-gray-500 dark:text-gray-400">{template.description}</p>
            )}
            <p className="mt-2 text-[11px] text-gray-400">
              {t("templates.version")} {template.version} · {template.fields.length} {t("templates.fields")}
            </p>
            {canManage && template.status === "active" && (
              <div className="mt-4 flex gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                <button type="button" className={btnCls} onClick={() => startEdit(template)}>
                  {t("templates.edit")}
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-error-300 bg-white px-3 py-2 text-xs font-semibold text-error-600 shadow-xs transition hover:bg-error-50 dark:border-error-800 dark:bg-gray-900 dark:text-error-500 dark:hover:bg-error-950/30"
                  onClick={() => retireTemplate.mutate(template.id)}
                >
                  {t("templates.retire")}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="mt-6">
        <ComponentCard title={t("templates.suggest")} desc={t("templates.suggestHint")}>
          {suggestSent ? (
            <p className="rounded-xl bg-success-50 p-4 text-sm font-medium text-success-700 dark:bg-success-950/30 dark:text-success-500">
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
                className={`${primaryBtnClass} sm:col-span-2`}
              >
                {t("templates.suggestSend")}
              </button>
            </div>
          )}
        </ComponentCard>
      </div>

      {canManage && (suggestions.data ?? []).length > 0 && (
        <div className="mt-6">
          <ComponentCard title={t("templates.suggest")}>
            <ul className="grid gap-2">
              {(suggestions.data ?? []).map((s) => (
                <li key={s.id} className="rounded-xl bg-gray-50 p-3.5 text-sm dark:bg-white/[0.03]">
                  <span className="font-semibold text-gray-800 dark:text-white">{s.name}</span>
                  <span className="text-gray-500"> · {s.user_name} · {new Date(s.created_at).toLocaleDateString()}</span>
                  {s.description && <p className="mt-1 text-gray-600 dark:text-gray-300">{s.description}</p>}
                </li>
              ))}
            </ul>
          </ComponentCard>
        </div>
      )}
    </div>
  );
}
