import { describe, expect, it } from "vitest";
import { docToStructure, structureToDoc } from "./template-structure";

describe("template structure conversion", () => {
  it("turns lines into paragraphs and '# ' lines into headings", () => {
    const doc = structureToDoc("# العنوان\nسطر أول\nسطر ثانٍ");
    expect(doc.content).toHaveLength(3);
    expect(doc.content[0].type).toBe("heading");
    expect(doc.content[1].type).toBe("paragraph");
  });

  it("round-trips text -> doc -> text", () => {
    const text = "# محضر اجتماع\nالتاريخ: {date}\nالحضور: {field:attendees}";
    expect(docToStructure(structureToDoc(text))).toBe(text);
  });

  it("an empty structure still yields one empty paragraph", () => {
    const doc = structureToDoc("");
    expect(doc.content).toHaveLength(1);
    expect(doc.content[0].type).toBe("paragraph");
  });
});
