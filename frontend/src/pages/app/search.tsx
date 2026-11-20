import { flattenDepartments, useDepartments, useProjects } from "@/hooks/use-content";
import { useSearch } from "@/hooks/use-discovery";
import { useFormat } from "@/lib/format";
import { useTranslations } from "@/i18n";
import { itemPath, type SearchItemType } from "@/services/discovery";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { LevelBadge } from "./notes";

const TYPE_CHIP_STYLES: Record<SearchItemType, string> = {
  note: "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300",
  file: "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300",
  document: "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300",
};

/** Split a snippet into plain / highlighted segments (see Snippet). */
function snippetSegments(snippet: string): { text: string; highlighted: boolean }[] {
  const segments: { text: string; highlighted: boolean }[] = [];
  let highlighted = false;
  for (const part of snippet.split(/(<\/?em>)/g)) {
    if (part === "<em>") {
      highlighted = true;
    } else if (part === "</em>") {
      highlighted = false;
    } else if (part !== "") {
      segments.push({ text: part, highlighted });
    }
  }
  return segments;
}

/**
 * Render a Meilisearch snippet safely: the only markup the server ever
 * emits is <em>…</em> around matched words; everything else is shown
 * as plain text (never dangerouslySetInnerHTML).
 */
function Snippet({ snippet }: { snippet: string }) {
  return (
    <p className="mt-1 line-clamp-3 text-sm text-gray-600 dark:text-gray-300">
      {snippetSegments(snippet).map((segment, i) =>
        segment.highlighted ? (
          <mark key={i} className="rounded bg-yellow-200 px-0.5 dark:bg-yellow-500/40">
            {segment.text}
          </mark>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </p>
  );
}

/**
 * Module 4 — one search box for everything: notes, files and official
 * documents. The server authorizes every query (department + clearance),
 * so this page only ever renders what the user may open.
 */
export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";

  // Keyed by the URL query: arriving with a new ?q= (e.g. from the
  // header search box) remounts the workspace with fresh state.
  return <SearchWorkspace key={urlQuery} urlQuery={urlQuery} />;
}

function SearchWorkspace({ urlQuery }: { urlQuery: string }) {
  const t = useTranslations("search");
  const { formatDate } = useFormat();
  const tg = useTranslations("graph");
  const [, setSearchParams] = useSearchParams();

  const [input, setInput] = useState(urlQuery);
  const [type, setType] = useState<SearchItemType | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [projectId, setProjectId] = useState<number | undefined>(undefined);
  const [tag, setTag] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const departments = useDepartments();
  const projects = useProjects();
  const departmentOptions = useMemo(
    () => flattenDepartments(departments.data ?? []),
    [departments.data],
  );
  const departmentNames = useMemo(
    () => new Map(departmentOptions.map((d) => [d.id, d.label.trim()])),
    [departmentOptions],
  );

  const results = useSearch({
    q: urlQuery,
    type,
    department_id: departmentId,
    project_id: projectId,
    tag: tag.trim() || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
  });

  const totalPages = results.data
    ? Math.max(1, Math.ceil(results.data.total / results.data.per_page))
    : 1;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(input.trim() ? { q: input.trim() } : {});
  };

  const inputClass =
    "rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <h1 className="mb-5 text-2xl font-semibold text-gray-800 dark:text-white">{t("title")}</h1>

      <form onSubmit={submit} className="mb-4 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("placeholder")}
          className={`min-w-52 flex-1 ${inputClass}`}
          autoFocus
        />
        <button
          type="submit"
          className="rounded-lg bg-brand-500 px-4 py-2 font-medium text-white hover:bg-brand-600"
        >
          {t("button")}
        </button>
      </form>

      {/* Type chips */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {([undefined, "note", "file", "document"] as (SearchItemType | undefined)[]).map((value) => (
          <button
            key={value ?? "all"}
            type="button"
            onClick={() => {
              setType(value);
              setPage(1);
            }}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              type === value
                ? "bg-brand-500 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200"
            }`}
          >
            {value === undefined ? t("types.all") : t(`types.${value}`)}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-5 flex flex-wrap gap-2">
        <select
          value={departmentId ?? ""}
          onChange={(e) => {
            setDepartmentId(e.target.value ? Number(e.target.value) : undefined);
            setPage(1);
          }}
          className={inputClass}
          aria-label={t("filters.department")}
        >
          <option value="">{t("filters.allDepartments")}</option>
          {departmentOptions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <select
          value={projectId ?? ""}
          onChange={(e) => {
            setProjectId(e.target.value ? Number(e.target.value) : undefined);
            setPage(1);
          }}
          className={inputClass}
          aria-label={t("filters.project")}
        >
          <option value="">{t("filters.allProjects")}</option>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          value={tag}
          onChange={(e) => {
            setTag(e.target.value);
            setPage(1);
          }}
          placeholder={t("filters.tagPlaceholder")}
          className={inputClass}
          aria-label={t("filters.tag")}
        />
        <label className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300">
          {t("filters.from")}
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          />
        </label>
        <label className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300">
          {t("filters.to")}
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          />
        </label>
      </div>

      {/* States */}
      {!urlQuery && (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-gray-600 dark:border-gray-700 dark:text-gray-300">
          {t("guidance")}
        </div>
      )}

      {urlQuery && results.isPending && <p className="text-gray-500 dark:text-gray-400">…</p>}

      {results.data?.degraded && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {t("degraded")}
        </div>
      )}

      {results.data && urlQuery && results.data.total === 0 && (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-gray-600 dark:border-gray-700 dark:text-gray-300">
          {t("noResults")}
        </div>
      )}

      {results.data && results.data.total > 0 && (
        <>
          <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">
            {results.data.total} {t("resultsCount")}
          </p>
          <ul className="space-y-3">
            {results.data.data.map((item) => (
              <li
                key={`${item.type}:${item.id}`}
                className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_CHIP_STYLES[item.type]}`}
                  >
                    {t(`types.${item.type}`)}
                  </span>
                  <Link
                    to={itemPath(item.type, item.id)}
                    className="font-medium text-gray-800 hover:underline dark:text-white"
                  >
                    {item.title}
                  </Link>
                  <LevelBadge level={item.confidentiality_level} />
                  <span className="text-xs text-gray-400">
                    {departmentNames.get(item.department_id) ?? ""}
                    {item.updated_at ? ` · ${formatDate(item.updated_at)}` : ""}
                  </span>
                  <Link
                    to={`/graph?type=${item.type}&id=${item.id}`}
                    className="ms-auto text-xs font-medium text-brand-600 hover:underline dark:text-brand-300"
                  >
                    {tg("title")}
                  </Link>
                </div>
                {item.snippet && <Snippet snippet={item.snippet} />}
                {item.extraction_note === "file_scanned_no_text" && (
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t("fileScannedNoText")}
                  </p>
                )}
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40 dark:border-gray-700 dark:text-gray-200"
              >
                {t("previous")}
              </button>
              <span className="text-sm text-gray-600 dark:text-gray-300">
                {t("page")} {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40 dark:border-gray-700 dark:text-gray-200"
              >
                {t("next")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
