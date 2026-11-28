import type { ReactNode } from "react";

/**
 * Stage-2 re-skin: the prototype's (TailAdmin v2.3.0) card language,
 * ported as shared composition pieces. Presentation only — these
 * components carry no data or behaviour of their own.
 *
 * ComponentCard mirrors the prototype's common/ComponentCard exactly:
 * rounded-2xl white card, a header block (title + optional desc) and a
 * body separated by a hairline border.
 */
export function ComponentCard({
  title,
  desc,
  children,
  className = "",
  action,
}: {
  title?: string;
  desc?: string;
  children: ReactNode;
  className?: string;
  /** Optional element rendered at the end of the header row (buttons, links). */
  action?: ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03] ${className}`}
    >
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-5">
          <div>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-white/95">{title}</h3>
            {desc && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      <div
        className={`p-4 sm:p-6 ${title ? "border-t border-gray-100 dark:border-gray-800" : ""}`}
      >
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  );
}

const STAT_TONES = {
  brand: "bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400",
  info: "bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-900/30 dark:text-blue-light-400",
  success: "bg-success-50 text-success-600 dark:bg-success-900/30 dark:text-success-400",
  warning: "bg-warning-50 text-warning-600 dark:bg-warning-900/30 dark:text-warning-400",
  error: "bg-error-50 text-error-600 dark:bg-error-900/30 dark:text-error-400",
} as const;

export type StatTone = keyof typeof STAT_TONES;

/**
 * The prototype dashboard's KPI card: tinted icon square, small label,
 * big bold value — optionally a badge in the top corner and a sub-line.
 */
export function StatCard({
  icon,
  label,
  value,
  badge,
  sub,
  tone = "brand",
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  badge?: ReactNode;
  sub?: ReactNode;
  tone?: StatTone;
}) {
  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between">
        <div
          className={`flex size-11 items-center justify-center rounded-xl ${STAT_TONES[tone]}`}
        >
          {icon}
        </div>
        {badge}
      </div>
      <div className="mt-4">
        <span className="block text-sm font-medium text-gray-600 dark:text-gray-300">{label}</span>
        <h3 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{value}</h3>
        {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
      </div>
    </div>
  );
}

/** Prototype table language (BasicTables): wrapper, header cell, body cell. */
export const tableWrapClass =
  "overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]";
export const tableScrollClass = "max-w-full overflow-x-auto";
export const thClass =
  "px-5 py-3 text-start text-theme-xs font-medium text-gray-500 dark:text-gray-400";
export const tdClass = "px-5 py-4 text-start text-sm text-gray-600 dark:text-gray-300";
export const theadClass = "border-b border-gray-100 dark:border-gray-800";
export const tbodyClass = "divide-y divide-gray-100 dark:divide-gray-800";

/** Prototype empty state: dashed rounded-2xl panel, centred quiet text. */
export const emptyStateClass =
  "rounded-2xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500";

/** Consistent pill badge across Status, Role, Clearance, and Confidentiality. */
export const pillClass =
  "inline-flex h-6 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium";

/** Prototype primary / secondary action buttons (page toolbars). */
export const primaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-50";
export const secondaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";
export const dangerBtnClass =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-error-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-error-700 disabled:opacity-50";
export const dangerOutlineBtnClass =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-error-300 bg-white px-3.5 py-2 text-sm font-semibold text-error-600 shadow-xs transition hover:bg-error-50 disabled:opacity-50 dark:border-error-800 dark:bg-gray-900 dark:text-error-500 dark:hover:bg-error-950/30";
export const filterInputClass =
  "h-11 rounded-xl border border-gray-200 bg-white ps-3.5 pe-8 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-800 dark:bg-gray-900 dark:text-white";
export const formInputClass =
  "h-11 w-full rounded-lg border border-gray-300 bg-transparent ps-4 pe-8 py-2.5 text-sm shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
export const formLabelClass =
  "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";
export const modalBackdropClass =
  "fixed inset-0 z-50 flex items-center justify-center bg-gray-400/50 p-4 backdrop-blur-[32px]";
export const modalPanelClass =
  "w-full max-w-md rounded-3xl border border-gray-200 bg-white p-6 shadow-theme-xl dark:border-gray-800 dark:bg-gray-900";
export const checkboxClass =
  "size-4.5 cursor-pointer rounded-md border border-gray-300 accent-brand-500 dark:border-gray-700";
