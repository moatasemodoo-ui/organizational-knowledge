/** Shared bits for the note editor components (Module 2). */

/**
 * Tailwind classes for the editor's form inputs — the TailAdmin field
 * language (h-11, shadow-theme-xs, brand focus ring).
 */
export const inputCls =
  "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

/** Tailwind classes for the editor's secondary buttons (prototype small button). */
export const btnCls =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";

/** Which insert dialog is open in the editor, if any. */
export type EditorDialogKind = "noteLink" | "webLink" | "table" | "image" | "help";
