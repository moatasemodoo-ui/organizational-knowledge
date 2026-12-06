/**
 * Format assistant — a RULE ENGINE over the TipTap JSON document.
 *
 * It is NOT AI: every rule is a small, testable, deterministic check
 * (see RULES below). Suggestions never block saving and are never shown
 * as errors — each one simply offers a single "تطبيق" (Apply) button
 * that rewrites the document with the fix.
 *
 * The functions are pure: analyzeDocument() only reads, and
 * applySuggestion() returns a new document.
 */

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  text?: string;
  marks?: TipTapMark[];
}

export interface TipTapDoc {
  type: "doc";
  content: TipTapNode[];
}

export interface Suggestion {
  /** Rule key, e.g. "empty-heading". */
  rule: string;
  /** Plain-language explanation shown to the user (Arabic). */
  message: string;
  /** Path of the block the fix applies to: [blockIndex] or [blockIndex, itemIndex]. */
  path: number[];
}

export interface AssistantContext {
  /** The note's title, used by the missing-main-heading fix. */
  title: string;
}

/** The 15 rules, in the order suggestions are presented. */
export const RULES = [
  "missing-main-heading",
  "empty-heading",
  "heading-level-skip",
  "multiple-main-headings",
  "heading-too-long",
  "long-paragraph",
  "consecutive-empty-paragraphs",
  "trailing-empty-paragraph",
  "multiple-spaces",
  "space-before-punctuation",
  "missing-space-after-punctuation",
  "empty-list-item",
  "table-without-header-row",
  "bare-url-not-linked",
  "empty-code-block",
] as const;

export type RuleKey = (typeof RULES)[number];

export type AssistantLocale = "ar" | "en";

const RULE_MESSAGES: Record<RuleKey, Record<AssistantLocale, string>> = {
  "missing-main-heading": {
    ar: "ابدأ الملاحظة بعنوان رئيسي حتى تظهر مرتبة من أول نظرة.",
    en: "Start the note with a main heading so it looks organized at a glance.",
  },
  "empty-heading": {
    ar: "يوجد عنوان فارغ لا يحتوي على نص.",
    en: "There is an empty heading with no text.",
  },
  "heading-level-skip": {
    ar: "ترتيب العناوين يقفز مستوى كاملًا؛ الأفضل أن تتدرج العناوين دون قفز.",
    en: "Heading levels skip a step; it is cleaner to step down in order.",
  },
  "multiple-main-headings": {
    ar: "يوجد أكثر من عنوان رئيسي؛ اجعل للملاحظة عنوانًا رئيسيًا واحدًا.",
    en: "There is more than one main heading; keep a single main heading for the note.",
  },
  "heading-too-long": {
    ar: "هذا العنوان طويل جدًا؛ الأفضل تحويله إلى فقرة عادية.",
    en: "This heading is very long; consider turning it into a normal paragraph.",
  },
  "long-paragraph": {
    ar: "هذه الفقرة طويلة جدًا؛ تقسيمها إلى فقرتين يجعلها أسهل في القراءة.",
    en: "This paragraph is very long; splitting it into two makes it easier to read.",
  },
  "consecutive-empty-paragraphs": {
    ar: "توجد فقرات فارغة متتالية تضيف فراغًا زائدًا.",
    en: "There are consecutive empty paragraphs adding extra blank space.",
  },
  "trailing-empty-paragraph": {
    ar: "تنتهي الملاحظة بفقرة فارغة لا حاجة لها.",
    en: "The note ends with an unnecessary empty paragraph.",
  },
  "multiple-spaces": {
    ar: "توجد مسافات مكررة داخل النص.",
    en: "There are repeated spaces inside the text.",
  },
  "space-before-punctuation": {
    ar: "توجد مسافة قبل علامة ترقيم؛ علامات الترقيم تلتصق بما قبلها.",
    en: "There is a space before a punctuation mark; punctuation attaches to the preceding word.",
  },
  "missing-space-after-punctuation": {
    ar: "تنقص مسافة بعد علامة ترقيم بين كلمتين.",
    en: "A space is missing after punctuation between two words.",
  },
  "empty-list-item": {
    ar: "توجد نقطة فارغة داخل القائمة.",
    en: "There is an empty item inside the list.",
  },
  "table-without-header-row": {
    ar: "الصف الأول في الجدول ليس صف عناوين؛ تمييزه يجعل الجدول أوضح.",
    en: "The first row of the table is not a header row; marking it clarifies the table.",
  },
  "bare-url-not-linked": {
    ar: "يوجد عنوان موقع مكتوب كنص عادي؛ تحويله إلى رابط يجعله قابلًا للضغط.",
    en: "A web address is written as plain text; converting it to a link makes it clickable.",
  },
  "empty-code-block": {
    ar: "يوجد مربع نص فارغ لا يحتوي على أي محتوى.",
    en: "There is an empty code block with no content.",
  },
};

const LONG_PARAGRAPH_CHARS = 600;
const LONG_HEADING_CHARS = 80;

/** Plain text of a node subtree. */
export function nodeText(node: TipTapNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "noteLink") return (node.attrs?.title as string) ?? "";
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(nodeText).join("");
}

function isEmptyBlock(node: TipTapNode): boolean {
  return nodeText(node).trim() === "";
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Walk every text node in a subtree. */
function eachTextNode(node: TipTapNode, visit: (textNode: TipTapNode) => void): void {
  if (node.type === "text") visit(node);
  (node.content ?? []).forEach((child) => eachTextNode(child, visit));
}

function blockHasPattern(block: TipTapNode, pattern: RegExp): boolean {
  let found = false;
  eachTextNode(block, (textNode) => {
    if (pattern.test(textNode.text ?? "")) found = true;
  });
  return found;
}

export function analyzeDocument(doc: TipTapDoc, locale: AssistantLocale = "ar"): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const blocks = doc.content ?? [];
  const msg = (rule: RuleKey) => RULE_MESSAGES[rule][locale];

  // 1. The document should start with a main heading (the title).
  if (blocks.length > 0) {
    const first = blocks[0];
    if (!(first.type === "heading" && first.attrs?.level === 1)) {
      suggestions.push({
        rule: "missing-main-heading",
        message: msg("missing-main-heading"),
        path: [],
      });
    }
  }

  let previousHeadingLevel = 0;
  let seenMainHeading = false;

  blocks.forEach((block, index) => {
    if (block.type === "heading") {
      const level = (block.attrs?.level as number) ?? 1;
      const text = nodeText(block).trim();

      // 2. Empty heading.
      if (text === "") {
        suggestions.push({
          rule: "empty-heading",
          message: msg("empty-heading"),
          path: [index],
        });
      }
      // 3. Heading level jumps (e.g. from level 1 straight to level 3).
      if (previousHeadingLevel > 0 && level > previousHeadingLevel + 1) {
        suggestions.push({
          rule: "heading-level-skip",
          message: msg("heading-level-skip"),
          path: [index],
        });
      }
      // 4. More than one main heading.
      if (level === 1) {
        if (seenMainHeading) {
          suggestions.push({
            rule: "multiple-main-headings",
            message: msg("multiple-main-headings"),
            path: [index],
          });
        }
        seenMainHeading = true;
      }
      // 5. Heading that reads like a paragraph.
      if (text.length > LONG_HEADING_CHARS) {
        suggestions.push({
          rule: "heading-too-long",
          message: msg("heading-too-long"),
          path: [index],
        });
      }
      previousHeadingLevel = level;
    }

    // 6. Very long paragraph — hard to read.
    if (block.type === "paragraph" && nodeText(block).trim().length > LONG_PARAGRAPH_CHARS) {
      suggestions.push({
        rule: "long-paragraph",
        message: msg("long-paragraph"),
        path: [index],
      });
    }

    // 7. Two or more empty paragraphs in a row.
    if (
      block.type === "paragraph" &&
      isEmptyBlock(block) &&
      index > 0 &&
      blocks[index - 1].type === "paragraph" &&
      isEmptyBlock(blocks[index - 1])
    ) {
      suggestions.push({
        rule: "consecutive-empty-paragraphs",
        message: msg("consecutive-empty-paragraphs"),
        path: [index],
      });
    }

    // 8. The document ends with an empty paragraph.
    if (index === blocks.length - 1 && block.type === "paragraph" && isEmptyBlock(block) && blocks.length > 1) {
      suggestions.push({
        rule: "trailing-empty-paragraph",
        message: msg("trailing-empty-paragraph"),
        path: [index],
      });
    }

    // 9. Repeated spaces inside the text.
    if (blockHasPattern(block, / {2,}/)) {
      suggestions.push({
        rule: "multiple-spaces",
        message: msg("multiple-spaces"),
        path: [index],
      });
    }

    // 10. A space before punctuation (، . ؟ !).
    if (blockHasPattern(block, /\s+[،؛؟!.,:;]/)) {
      suggestions.push({
        rule: "space-before-punctuation",
        message: msg("space-before-punctuation"),
        path: [index],
      });
    }

    // 11. No space after punctuation between two words.
    if (blockHasPattern(block, /[\p{L}][.؟!،](?=\p{L})/u)) {
      suggestions.push({
        rule: "missing-space-after-punctuation",
        message: msg("missing-space-after-punctuation"),
        path: [index],
      });
    }

    // 12. Empty items inside a list.
    if (block.type === "bulletList" || block.type === "orderedList") {
      (block.content ?? []).forEach((item, itemIndex) => {
        if (isEmptyBlock(item)) {
          suggestions.push({
            rule: "empty-list-item",
            message: msg("empty-list-item"),
            path: [index, itemIndex],
          });
        }
      });
    }

    // 13. A table whose first row is not a header row.
    if (block.type === "table") {
      const firstRow = (block.content ?? [])[0];
      const cells = firstRow?.content ?? [];
      if (cells.length > 0 && cells.every((cell) => cell.type === "tableCell")) {
        suggestions.push({
          rule: "table-without-header-row",
          message: msg("table-without-header-row"),
          path: [index],
        });
      }
    }

    // 14. A bare web address that is not a link.
    let bareUrl = false;
    eachTextNode(block, (textNode) => {
      const hasLink = (textNode.marks ?? []).some((mark) => mark.type === "link");
      if (!hasLink && /https?:\/\/\S+/.test(textNode.text ?? "")) bareUrl = true;
    });
    if (bareUrl) {
      suggestions.push({
        rule: "bare-url-not-linked",
        message: msg("bare-url-not-linked"),
        path: [index],
      });
    }

    // 15. An empty code block.
    if (block.type === "codeBlock" && isEmptyBlock(block)) {
      suggestions.push({
        rule: "empty-code-block",
        message: msg("empty-code-block"),
        path: [index],
      });
    }
  });

  return suggestions;
}

/** Apply one suggestion and return the new document (input untouched). */
export function applySuggestion(doc: TipTapDoc, suggestion: Suggestion, ctx: AssistantContext): TipTapDoc {
  const next = clone(doc);
  const blocks = next.content ?? [];
  const [index, itemIndex] = suggestion.path;
  const block = blocks[index];

  switch (suggestion.rule as RuleKey) {
    case "missing-main-heading": {
      blocks.unshift({
        type: "heading",
        attrs: { level: 1 },
        content: ctx.title ? [{ type: "text", text: ctx.title }] : [],
      });
      break;
    }
    case "empty-heading":
    case "trailing-empty-paragraph":
    case "empty-code-block": {
      if (block) blocks.splice(index, 1);
      break;
    }
    case "heading-level-skip": {
      // Recompute the previous heading level in the cloned document.
      let previous = 0;
      for (let i = 0; i < index; i++) {
        if (blocks[i].type === "heading") previous = (blocks[i].attrs?.level as number) ?? 1;
      }
      if (block) block.attrs = { ...(block.attrs ?? {}), level: previous + 1 };
      break;
    }
    case "multiple-main-headings": {
      if (block) block.attrs = { ...(block.attrs ?? {}), level: 2 };
      break;
    }
    case "heading-too-long": {
      if (block) {
        block.type = "paragraph";
        delete block.attrs;
      }
      break;
    }
    case "long-paragraph": {
      if (block) {
        const [first, second] = splitParagraph(block);
        blocks.splice(index, 1, first, second);
      }
      break;
    }
    case "consecutive-empty-paragraphs": {
      // Remove this empty paragraph and any empty ones right after it.
      let count = 0;
      while (blocks[index + count] && blocks[index + count].type === "paragraph" && isEmptyBlock(blocks[index + count])) {
        count++;
      }
      blocks.splice(index, count);
      break;
    }
    case "multiple-spaces": {
      if (block) eachTextNode(block, (t) => (t.text = (t.text ?? "").replace(/ {2,}/g, " ")));
      break;
    }
    case "space-before-punctuation": {
      if (block) eachTextNode(block, (t) => (t.text = (t.text ?? "").replace(/\s+([،؛؟!.,:;])/g, "$1")));
      break;
    }
    case "missing-space-after-punctuation": {
      if (block)
        eachTextNode(block, (t) => (t.text = (t.text ?? "").replace(/([\p{L}])([.؟!،])(?=\p{L})/gu, "$1$2 ")));
      break;
    }
    case "empty-list-item": {
      if (block && itemIndex !== undefined) {
        block.content?.splice(itemIndex, 1);
        if ((block.content ?? []).length === 0) blocks.splice(index, 1);
      }
      break;
    }
    case "table-without-header-row": {
      const firstRow = block?.content?.[0];
      (firstRow?.content ?? []).forEach((cell) => (cell.type = "tableHeader"));
      break;
    }
    case "bare-url-not-linked": {
      if (block) linkifyBlock(block);
      break;
    }
  }

  next.content = blocks;
  return next;
}

/** Split a long paragraph's inline content at the sentence end nearest the middle. */
function splitParagraph(block: TipTapNode): [TipTapNode, TipTapNode] {
  const text = nodeText(block);
  const middle = Math.floor(text.length / 2);
  const boundary = /[.!؟?]\s/g;
  let best = -1;
  let match: RegExpExecArray | null;
  while ((match = boundary.exec(text)) !== null) {
    if (best === -1 || Math.abs(match.index - middle) < Math.abs(best - middle)) best = match.index;
  }
  const cut = best === -1 ? text.lastIndexOf(" ", middle) : best + 1;
  if (cut <= 0) return [block, { type: "paragraph", content: [] }];

  // Rebuild two paragraphs by walking the inline nodes and cutting the
  // text node that straddles the cut point.
  const first: TipTapNode = { type: "paragraph", content: [] };
  const second: TipTapNode = { type: "paragraph", content: [] };
  let position = 0;
  for (const child of block.content ?? []) {
    const childText = nodeText(child);
    const start = position;
    const end = position + childText.length;
    position = end;
    if (child.type !== "text" || start >= cut) {
      (start >= cut ? second : first).content!.push(child);
      continue;
    }
    if (end <= cut) {
      first.content!.push(child);
      continue;
    }
    const offset = cut - start;
    const left = { ...child, text: (child.text ?? "").slice(0, offset).trimEnd() };
    const right = { ...child, text: (child.text ?? "").slice(offset).trimStart() };
    if (left.text) first.content!.push(left);
    if (right.text) second.content!.push(right);
  }

  return [first, second];
}

/** Turn bare URLs inside a block's text nodes into link marks. */
function linkifyBlock(block: TipTapNode): void {
  const transform = (node: TipTapNode): void => {
    if (!node.content) return;
    const rebuilt: TipTapNode[] = [];
    for (const child of node.content) {
      if (child.type === "text" && !(child.marks ?? []).some((m) => m.type === "link")) {
        const text = child.text ?? "";
        const urlMatch = text.match(/https?:\/\/\S+/);
        if (urlMatch && urlMatch.index !== undefined) {
          const url = urlMatch[0];
          const before = text.slice(0, urlMatch.index);
          const after = text.slice(urlMatch.index + url.length);
          if (before) rebuilt.push({ ...child, text: before });
          rebuilt.push({
            ...child,
            text: url,
            marks: [...(child.marks ?? []), { type: "link", attrs: { href: url } }],
          });
          if (after) rebuilt.push({ ...child, text: after });
          continue;
        }
      }
      transform(child);
      rebuilt.push(child);
    }
    node.content = rebuilt;
  };
  transform(block);
}
