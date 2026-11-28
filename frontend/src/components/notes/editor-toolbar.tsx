import { useTranslations } from "@/i18n";
import { useEditorState, type Editor } from "@tiptap/react";
import type { ReactNode } from "react";
import type { EditorDialogKind } from "./shared";

function AlignIcon({ kind }: { kind: "right" | "center" | "left" | "justify" }) {
  const lines: [number, number, number][] =
    kind === "right"
      ? [
          [2, 14, 3],
          [6, 14, 6.5],
          [2, 14, 10],
          [7, 14, 13.5],
        ]
      : kind === "center"
        ? [
            [2, 14, 3],
            [4, 12, 6.5],
            [2, 14, 10],
            [5, 11, 13.5],
          ]
        : kind === "left"
          ? [
              [2, 14, 3],
              [2, 10, 6.5],
              [2, 14, 10],
              [2, 9, 13.5],
            ]
          : [
              [2, 14, 3],
              [2, 14, 6.5],
              [2, 14, 10],
              [2, 14, 13.5],
            ];
  return (
    <svg viewBox="0 0 16 16" fill="none" className="size-4" aria-hidden="true">
      {lines.map(([x1, x2, y]) => (
        <line key={y} x1={x1} y1={y} x2={x2} y2={y} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/**
 * The editor's formatting toolbar (Module 2).
 * Word-like labelled buttons; insert actions open dialogs via onDialog.
 */
export function EditorToolbar({
  editor,
  onDialog,
}: {
  editor: Editor;
  onDialog: (dialog: EditorDialogKind) => void;
}) {
  const t = useTranslations("content");

  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => ({
      bold: ed?.isActive("bold") ?? false,
      italic: ed?.isActive("italic") ?? false,
      underline: ed?.isActive("underline") ?? false,
      strike: ed?.isActive("strike") ?? false,
      alignRight: ed?.isActive({ textAlign: "right" }) ?? false,
      alignCenter: ed?.isActive({ textAlign: "center" }) ?? false,
      alignLeft: ed?.isActive({ textAlign: "left" }) ?? false,
      alignJustify: ed?.isActive({ textAlign: "justify" }) ?? false,
      h1: ed?.isActive("heading", { level: 1 }) ?? false,
      h2: ed?.isActive("heading", { level: 2 }) ?? false,
      h3: ed?.isActive("heading", { level: 3 }) ?? false,
      bullet: ed?.isActive("bulletList") ?? false,
      ordered: ed?.isActive("orderedList") ?? false,
      quote: ed?.isActive("blockquote") ?? false,
      code: ed?.isActive("codeBlock") ?? false,
      canUndo: ed?.can().undo() ?? false,
      canRedo: ed?.can().redo() ?? false,
    }),
  });

  const toolBtn = (
    label: string,
    action: () => void,
    active = false,
    disabled = false,
    icon?: ReactNode,
  ) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={action}
      className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
        active
          ? "bg-brand-500 text-white shadow-xs"
          : "text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
      } disabled:opacity-40`}
    >
      {icon ?? label}
    </button>
  );

  const toggleAlign = (align: "right" | "center" | "left" | "justify", isCurrent?: boolean) => {
    if (isCurrent) {
      editor.chain().focus().unsetTextAlign().run();
    } else {
      editor.chain().focus().setTextAlign(align).run();
    }
  };

  const sep = <span className="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" />;

  return (
    <div className="flex flex-wrap items-center gap-1 border-t border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-gray-800 dark:bg-white/[0.02]">
      {toolBtn(t("editor.toolbar.undo"), () => editor.chain().focus().undo().run(), false, !state?.canUndo)}
      {toolBtn(t("editor.toolbar.redo"), () => editor.chain().focus().redo().run(), false, !state?.canRedo)}
      {sep}
      {toolBtn(t("editor.toolbar.bold"), () => editor.chain().focus().toggleBold().run(), state?.bold)}
      {toolBtn(t("editor.toolbar.italic"), () => editor.chain().focus().toggleItalic().run(), state?.italic)}
      {toolBtn(t("editor.toolbar.underline"), () => editor.chain().focus().toggleUnderline().run(), state?.underline)}
      {toolBtn(t("editor.toolbar.strike"), () => editor.chain().focus().toggleStrike().run(), state?.strike)}
      {sep}
      {toolBtn(t("editor.toolbar.alignRight"), () => toggleAlign("right", state?.alignRight), state?.alignRight, false, <AlignIcon kind="right" />)}
      {toolBtn(t("editor.toolbar.alignCenter"), () => toggleAlign("center", state?.alignCenter), state?.alignCenter, false, <AlignIcon kind="center" />)}
      {toolBtn(t("editor.toolbar.alignLeft"), () => toggleAlign("left", state?.alignLeft), state?.alignLeft, false, <AlignIcon kind="left" />)}
      {toolBtn(t("editor.toolbar.alignJustify"), () => toggleAlign("justify", state?.alignJustify), state?.alignJustify, false, <AlignIcon kind="justify" />)}
      {sep}
      {toolBtn(t("editor.toolbar.heading1"), () => editor.chain().focus().toggleHeading({ level: 1 }).run(), state?.h1)}
      {toolBtn(t("editor.toolbar.heading2"), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), state?.h2)}
      {toolBtn(t("editor.toolbar.heading3"), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), state?.h3)}
      {sep}
      {toolBtn(t("editor.toolbar.bulletList"), () => editor.chain().focus().toggleBulletList().run(), state?.bullet)}
      {toolBtn(t("editor.toolbar.orderedList"), () => editor.chain().focus().toggleOrderedList().run(), state?.ordered)}
      {toolBtn(t("editor.toolbar.quote"), () => editor.chain().focus().toggleBlockquote().run(), state?.quote)}
      {toolBtn(t("editor.toolbar.code"), () => editor.chain().focus().toggleCodeBlock().run(), state?.code)}
      {sep}
      {toolBtn(t("editor.toolbar.linkNote"), () => onDialog("noteLink"))}
      {toolBtn(t("editor.toolbar.linkWeb"), () => onDialog("webLink"))}
      {toolBtn(t("editor.toolbar.table"), () => onDialog("table"))}
      {toolBtn(t("editor.toolbar.image"), () => onDialog("image"))}
      {toolBtn(t("editor.toolbar.clear"), () => editor.chain().focus().unsetAllMarks().clearNodes().run())}
      {sep}
      {toolBtn(t("editor.toolbar.help"), () => onDialog("help"))}
    </div>
  );
}
