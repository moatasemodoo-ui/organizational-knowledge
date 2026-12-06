import { describe, expect, it } from "vitest";
import { analyzeDocument, applySuggestion, nodeText, type TipTapDoc } from "./format-assistant";

const ctx = { title: "عنوان الملاحظة" };

const doc = (content: TipTapDoc["content"]): TipTapDoc => ({ type: "doc", content });
const h = (level: number, text: string) => ({
  type: "heading",
  attrs: { level },
  content: text ? [{ type: "text", text }] : [],
});
const p = (text: string) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : [],
});

function rules(d: TipTapDoc): string[] {
  return analyzeDocument(d).map((s) => s.rule);
}

function apply(d: TipTapDoc, rule: string): TipTapDoc {
  const suggestion = analyzeDocument(d).find((s) => s.rule === rule);
  if (!suggestion) throw new Error(`rule ${rule} not suggested`);
  return applySuggestion(d, suggestion, ctx);
}

describe("format assistant rules", () => {
  it("suggests a main heading when the document starts with a paragraph", () => {
    const d = doc([p("نص")]);
    expect(rules(d)).toContain("missing-main-heading");
    const fixed = apply(d, "missing-main-heading");
    expect(fixed.content[0].type).toBe("heading");
    expect(nodeText(fixed.content[0])).toBe("عنوان الملاحظة");
  });

  it("does not suggest a main heading when one exists", () => {
    expect(rules(doc([h(1, "عنوان"), p("نص")]))).not.toContain("missing-main-heading");
  });

  it("removes an empty heading", () => {
    const d = doc([h(1, "عنوان"), h(2, ""), p("نص")]);
    expect(rules(d)).toContain("empty-heading");
    expect(apply(d, "empty-heading").content).toHaveLength(2);
  });

  it("fixes a skipped heading level", () => {
    const d = doc([h(1, "أ"), h(3, "ب")]);
    expect(rules(d)).toContain("heading-level-skip");
    expect(apply(d, "heading-level-skip").content[1].attrs?.level).toBe(2);
  });

  it("demotes extra main headings", () => {
    const d = doc([h(1, "أ"), h(1, "ب")]);
    expect(rules(d)).toContain("multiple-main-headings");
    expect(apply(d, "multiple-main-headings").content[1].attrs?.level).toBe(2);
  });

  it("converts a too-long heading into a paragraph", () => {
    const d = doc([h(1, "أ"), h(2, "ع".repeat(90))]);
    expect(rules(d)).toContain("heading-too-long");
    expect(apply(d, "heading-too-long").content[1].type).toBe("paragraph");
  });

  it("splits a very long paragraph into two", () => {
    const sentence = "هذه جملة تجريبية طويلة بما يكفي. ";
    const d = doc([h(1, "أ"), p(sentence.repeat(25))]);
    expect(rules(d)).toContain("long-paragraph");
    const fixed = apply(d, "long-paragraph");
    expect(fixed.content).toHaveLength(3);
    expect(fixed.content[1].type).toBe("paragraph");
    expect(fixed.content[2].type).toBe("paragraph");
  });

  it("collapses consecutive empty paragraphs", () => {
    const d = doc([h(1, "أ"), p("نص"), p(""), p(""), p("المزيد")]);
    expect(rules(d)).toContain("consecutive-empty-paragraphs");
    const fixed = apply(d, "consecutive-empty-paragraphs");
    // The run of empty paragraphs collapses to exactly one.
    expect(fixed.content).toHaveLength(4);
    expect(fixed.content.filter((b) => b.type === "paragraph" && !(b.content?.length ?? 0))).toHaveLength(1);
  });

  it("removes a trailing empty paragraph", () => {
    const d = doc([h(1, "أ"), p("نص"), p("")]);
    expect(rules(d)).toContain("trailing-empty-paragraph");
    expect(apply(d, "trailing-empty-paragraph").content).toHaveLength(2);
  });

  it("collapses repeated spaces", () => {
    const d = doc([h(1, "أ"), p("كلمة   أخرى")]);
    expect(rules(d)).toContain("multiple-spaces");
    expect(nodeText(apply(d, "multiple-spaces").content[1])).toBe("كلمة أخرى");
  });

  it("removes the space before punctuation", () => {
    const d = doc([h(1, "أ"), p("أهلا بكم ، كيف الحال ؟")]);
    expect(rules(d)).toContain("space-before-punctuation");
    expect(nodeText(apply(d, "space-before-punctuation").content[1])).toBe("أهلا بكم، كيف الحال؟");
  });

  it("adds the missing space after punctuation", () => {
    const d = doc([h(1, "أ"), p("الأول.الثاني")]);
    expect(rules(d)).toContain("missing-space-after-punctuation");
    expect(nodeText(apply(d, "missing-space-after-punctuation").content[1])).toBe("الأول. الثاني");
  });

  it("removes an empty list item", () => {
    const list = {
      type: "bulletList",
      content: [
        { type: "listItem", content: [p("واحد")] },
        { type: "listItem", content: [p("")] },
      ],
    };
    const d = doc([h(1, "أ"), list]);
    expect(rules(d)).toContain("empty-list-item");
    const fixed = apply(d, "empty-list-item");
    expect(fixed.content[1].content).toHaveLength(1);
  });

  it("promotes the first table row to a header row", () => {
    const table = {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [{ type: "tableCell", content: [p("الاسم")] }],
        },
      ],
    };
    const d = doc([h(1, "أ"), table]);
    expect(rules(d)).toContain("table-without-header-row");
    const fixed = apply(d, "table-without-header-row");
    expect(fixed.content[1].content?.[0].content?.[0].type).toBe("tableHeader");
  });

  it("turns a bare URL into a link", () => {
    const d = doc([h(1, "أ"), p("زر https://example.com الآن")]);
    expect(rules(d)).toContain("bare-url-not-linked");
    const fixed = apply(d, "bare-url-not-linked");
    const urlNode = fixed.content[1].content?.find((n) => n.text === "https://example.com");
    expect(urlNode?.marks?.[0].type).toBe("link");
  });

  it("removes an empty code block", () => {
    const d = doc([h(1, "أ"), { type: "codeBlock", content: [] }]);
    expect(rules(d)).toContain("empty-code-block");
    expect(apply(d, "empty-code-block").content).toHaveLength(1);
  });

  it("never mutates the original document", () => {
    const d = doc([p("نص")]);
    apply(d, "missing-main-heading");
    expect(d.content).toHaveLength(1);
  });

  it("localizes rule messages in English when locale is en", () => {
    const d = doc([p("Hello  world")]);
    const enSuggestions = analyzeDocument(d, "en");
    expect(enSuggestions[0].message).toMatch(/Start the note with a main heading/);
    expect(enSuggestions[1].message).toMatch(/repeated spaces/);
  });
});
