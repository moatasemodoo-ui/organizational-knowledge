/** Shared bits for the note editor components (Module 2). */

/** Tailwind classes for the editor's form inputs. */
export const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white";

/** Tailwind classes for the editor's secondary buttons. */
export const btnCls =
  "rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800";

/** Which insert dialog is open in the editor, if any. */
export type EditorDialogKind = "noteLink" | "webLink" | "table" | "image";
