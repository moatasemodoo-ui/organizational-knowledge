import type { TipTapDoc } from "./format-assistant";

/**
 * The template admin form edits a template's structure as plain text:
 * one block per line, "# " starts a heading, {field:key} inserts a
 * filled field, {date} {user} {department} {title} are automatic.
 * These two functions convert between that text and the document the
 * backend stores.
 */
/** Structure text -> document (one block per line). */
export function structureToDoc(text: string): TipTapDoc {
  const blocks = text
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line, i, arr) => line !== "" || (i > 0 && arr[i - 1] !== ""))
    .map((line) => {
      if (line.startsWith("# ")) {
        return {
          type: "heading",
          attrs: { level: 1 },
          content: line.slice(2) ? [{ type: "text", text: line.slice(2) }] : [],
        };
      }
      return {
        type: "paragraph",
        content: line ? [{ type: "text", text: line }] : [],
      };
    });
  return { type: "doc", content: blocks.length ? blocks : [{ type: "paragraph", content: [] }] };
}

/** Document -> structure text for the edit form. */
export function docToStructure(doc: TipTapDoc): string {
  const textOf = (node: { content?: { text?: string; content?: unknown[] }[] }): string =>
    (node.content ?? [])
      .map((child) => (child.text !== undefined ? child.text : textOf(child as never)))
      .join("");
  return (doc.content ?? [])
    .map((block) => (block.type === "heading" ? `# ${textOf(block)}` : textOf(block)))
    .join("\n");
}

