import { flattenDepartments, useDepartments, useProjects } from "@/hooks/use-content";
import { useSearch } from "@/hooks/use-discovery";
import { useFormat } from "@/lib/format";
import { useTranslations } from "@/i18n";
import { itemPath, type SearchItemType } from "@/services/discovery";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  ComponentCard,
  emptyStateClass,
  filterInputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { SearchIcon } from "@/icons";
import { LevelBadge } from "./notes";

const TYPE_CHIP_STYLES: Record<SearchItemType, string> = {
  note: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
  file: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
  document: "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-500",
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
          <mark key={i} className="rounded bg-warning-100 px-0.5 text-warning-800 dark:bg-warning-500/30 dark:text-warning-100">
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
  const urlKey = searchParams.toString();

  // Keyed by URL search params: arriving with a new ?q=, ?tag=, ?department_id=,
  // or ?project_id= (e.g. from Overview drill-down) remounts with those filters.
  return <SearchWorkspace key={urlKey} urlQuery={urlQuery} initialParams={searchParams} />;
}

function SearchWorkspace({
  urlQuery,
  initialParams,
}: {
  urlQuery: string;
  initialParams: URLSearchParams;
}) {
  const t = useTranslations("search");
  const { formatDate } = useFormat();
  const tg = useTranslations("graph");
  const [, setSearchParams] = useSearchParams();

  const [input, setInput] = useState(urlQuery);
  const [type, setType] = useState<SearchItemType | undefined>(() => {
    const v = initialParams.get("type");
    return v === "note" || v === "file" || v === "document" ? v : undefined;
  });
  const [departmentId, setDepartmentId] = useState<number | undefined>(() => {
    const v = initialParams.get("department_id");
    return v ? Number(v) : undefined;
  });
  const [projectId, setProjectId] = useState<number | undefined>(() => {
    const v = initialParams.get("project_id");
    return v ? Number(v) : undefined;
  });
  const [tag, setTag] = useState(() => initialParams.get("tag") ?? "");
  const [from, setFrom] = useState(() => initialParams.get("from") ?? "");
  const [to, setTo] = useState(() => initialParams.get("to") ?? "");
  const [page, setPage] = useState(1);
  const hasActiveSearch =
    !!urlQuery.trim() ||
    !!departmentId ||
    !!projectId ||
    !!tag.trim() ||
    !!type ||
    !!from ||
    !!to;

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

  const inputClass = filterInputClass;

  return (
    <div>
      <PageBreadcrumb pageTitle={t("title")} />

      <form onSubmit={submit} className="mb-5 flex items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-gray-400">
            <SearchIcon className="size-5" />
          </span>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("placeholder")}
            className="h-11 w-full rounded-xl border border-gray-200 bg-white ps-11 pe-4 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 transition focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
            autoFocus
          />
        </div>
        <button type="submit" className={`${primaryBtnClass} h-11 rounded-xl px-5 text-sm font-semibold`}>
          {t("button")}
        </button>
      </form>

      {/* Type tabs (prototype pill group) */}
      <div className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
        {([undefined, "note", "file", "document"] as (SearchItemType | undefined)[]).map((value) => (
          <button
            key={value ?? "all"}
            type="button"
            onClick={() => {
              setType(value);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              type === value
                ? "bg-white text-gray-800 shadow-xs dark:bg-gray-900 dark:text-white"
                : "text-gray-500 hover:text-gray-700 dark:text-gray-400"
            }`}
          >
            {value === undefined ? t("types.all") : t(`types.${value}`)}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-6">
        <ComponentCard>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("filters.department")}</span>
              <select
                value={departmentId ?? ""}
                onChange={(e) => {
                  setDepartmentId(e.target.value ? Number(e.target.value) : undefined);
                  setPage(1);
                }}
                className={`${inputClass} w-full`}
                aria-label={t("filters.department")}
              >
                <option value="">{t("filters.allDepartments")}</option>
                {departmentOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("filters.project")}</span>
              <select
                value={projectId ?? ""}
                onChange={(e) => {
                  setProjectId(e.target.value ? Number(e.target.value) : undefined);
                  setPage(1);
                }}
                className={`${inputClass} w-full`}
                aria-label={t("filters.project")}
              >
                <option value="">{t("filters.allProjects")}</option>
                {(projects.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("filters.tag")}</span>
              <input
                value={tag}
                onChange={(e) => {
                  setTag(e.target.value);
                  setPage(1);
                }}
                placeholder={t("filters.tagPlaceholder")}
                className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
                aria-label={t("filters.tag")}
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("filters.from")}</span>
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className="h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
                aria-label={t("filters.from")}
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">{t("filters.to")}</span>
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
                aria-label={t("filters.to")}
              />
            </label>
          </div>
        </ComponentCard>
      </div>

      {/* States */}
      {!hasActiveSearch && <div className={emptyStateClass}>{t("guidance")}</div>}

      {hasActiveSearch && results.isPending && <p className="text-center text-xs text-gray-400">…</p>}

      {results.data?.degraded && (
        <div className="mb-4 rounded-xl border border-warning-200 bg-warning-50/60 p-4 text-sm font-medium text-warning-700 dark:border-warning-900/40 dark:bg-warning-950/20 dark:text-warning-500">
          {t("degraded")}
        </div>
      )}

      {results.data && hasActiveSearch && results.data.total === 0 && (
        <div className={emptyStateClass}>{t("noResults")}</div>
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
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs transition hover:border-brand-400 hover:shadow-theme-md dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-theme-xs font-medium ${TYPE_CHIP_STYLES[item.type]}`}
                  >
                    {t(`types.${item.type}`)}
                  </span>
                  <Link
                    to={itemPath(item.type, item.id)}
                    className="text-sm font-semibold text-gray-800 hover:text-brand-500 dark:text-white"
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
                    className="ms-auto text-xs font-semibold text-brand-500 hover:text-brand-600"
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
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className={secondaryBtnClass}
              >
                {t("previous")}
              </button>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                {t("page")} {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className={secondaryBtnClass}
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
