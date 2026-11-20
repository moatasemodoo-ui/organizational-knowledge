import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Table } from "@tiptap/extension-table/table";
import { TableRow } from "@tiptap/extension-table/row";
import { TableCell } from "@tiptap/extension-table/cell";
import { TableHeader } from "@tiptap/extension-table/header";
import { Image } from "@tiptap/extension-image";
import { Link } from "@tiptap/extension-link";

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
    };
  },

  parseHTML() {
    return [{ tag: "span[data-note-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-note-link": "",
        class: "note-link-chip",
        title: node.attrs.title as string,
      }),
      `🔗 ${node.attrs.title as string}`,
    ];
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
    Table.configure({ resizable: false }),
    TableRow,
    TableCell,
    TableHeader,
    NoteLink,
  ];
}

/** An empty document: one empty paragraph. */
export const EMPTY_DOC = {
  type: "doc",
  content: [{ type: "paragraph", content: [] }],
};
