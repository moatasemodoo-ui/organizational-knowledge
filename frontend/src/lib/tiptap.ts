import { FileImageNodeView } from "@/components/notes/file-image-node";
import { Extension, Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table } from "@tiptap/extension-table/table";
import { TableRow } from "@tiptap/extension-table/row";
import { TableCell } from "@tiptap/extension-table/cell";
import { TableHeader } from "@tiptap/extension-table/header";
import { Image } from "@tiptap/extension-image";
import { Link } from "@tiptap/extension-link";

export type TextAlignment = "left" | "center" | "right" | "justify";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    textAlign: {
      setTextAlign: (alignment: TextAlignment) => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
  }
}

/**
 * Paragraph & heading text alignment (left | center | right | justify)
 * stored on `attrs.textAlign` inside the TipTap JSON document so it
 * persists with drafts, versions, and both RTL/LTR reading modes.
 */
export const TextAlignExtension = Extension.create({
  name: "textAlign",

  addGlobalAttributes() {
    return [
      {
        types: ["heading", "paragraph"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || null,
            renderHTML: (attributes) => {
              if (!attributes.textAlign) return {};
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    const types = ["heading", "paragraph"];
    return {
      setTextAlign:
        (alignment: TextAlignment) =>
        ({ commands }) =>
          types.every((type) => commands.updateAttributes(type, { textAlign: alignment }) || true) &&
          types.some((type) => commands.updateAttributes(type, { textAlign: alignment })),
      unsetTextAlign:
        () =>
        ({ commands }) =>
          types.some((type) => commands.resetAttributes(type, "textAlign")),
    };
  },
});

/**
 * A link to another note. The link binds to the note's permanent id —
 * never to its title — so renaming the target note can never break it.
 * In the editor it renders as a small chip showing the current title.
 */
export const NoteLink = Node.create({
  name: "noteLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      noteId: { default: null },
      title: { default: "" },
      label: { default: "" },
      accessible: { default: true },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-note-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const accessible = node.attrs.accessible !== false;
    const displayTitle = ((node.attrs.title as string) || (node.attrs.label as string) || "").trim();
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-note-link": "",
        "data-note-id": node.attrs.noteId != null ? String(node.attrs.noteId) : undefined,
        "data-accessible": accessible ? "true" : "false",
        class: accessible
          ? "note-link-chip cursor-pointer text-brand-600 underline decoration-brand-300 underline-offset-2 hover:text-brand-700"
          : "note-link-chip text-gray-500",
        title: displayTitle,
      }),
      displayTitle ? `🔗 ${displayTitle}` : "🔗",
    ];
  },
});

/**
 * An embedded image bound to a stored File ID rather than copied bytes
 * or raw web addresses, so authorization and security state are enforced
 * on every read (KV-10).
 */
export const FileImage = Node.create({
  name: "fileImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      fileId: { default: null },
      alt: { default: "" },
      accessible: { default: true },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-file-image]" }, { tag: "span[data-file-image]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const accessible = node.attrs.accessible !== false;
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-file-image": "",
        "data-file-id": node.attrs.fileId != null ? String(node.attrs.fileId) : undefined,
        "data-accessible": accessible ? "true" : "false",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileImageNodeView);
  },
});

/** The editor extension set. Undo history keeps the last 100 steps. */
export function editorExtensions() {
  return [
    StarterKit.configure({
      // 100 undo steps, grouped by words — autosave never clears this.
      undoRedo: { depth: 100 },
    }),
    Link.configure({ openOnClick: false }),
    Image.configure({ inline: false }),
    FileImage,
    Table.configure({ resizable: false }),
    TableRow,
    TableCell,
    TableHeader,
    NoteLink,
    TextAlignExtension,
  ];
}

/** An empty document: one empty paragraph. */
export const EMPTY_DOC = {
  type: "doc",
  content: [{ type: "paragraph", content: [] }],
};
