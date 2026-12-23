import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse as splitPath } from "node:path";
import { expect, test } from "vitest";
import { parse } from "../src/engine/parser";
import { repair } from "../src/engine/repair";
import { messages } from "../src/engine/schema";
import templates from "../src/templates.json";
import provenance from "../contracts/templates/PROVENANCE.json";

const golden = templates.GOLDEN_INPUT_DPIS;
const contract = (file: string) => readFileSync("contracts/" + file, "utf8");

test("the DPIS example and all six bilingual prompts match the published bytes", () => {
  expect(provenance.files).toHaveLength(7);
  for (const { file, sha256, size_bytes } of provenance.files) {
    const { name, base } = splitPath(file);
    const text = contract("templates/" + base);
    expect(templates[name as keyof typeof templates]).toBe(text);
    expect(Buffer.byteLength(text)).toBe(size_bytes);
    expect(createHash("sha256").update(text).digest("hex")).toBe(sha256);
  }
});

test.each([
  ["INVALID_DUPLICATE.md", "DPIS-009"],
  ["INVALID_SECTION.md", "DPIS-005"],
])("rejects the historical %s fixture", async (file, code) => {
  const { project, diagnostics } = await parse(contract(file));
  expect(project).toBeUndefined();
  expect(diagnostics).toContainEqual(
    expect.objectContaining({ code, severity: "ERROR" }),
  );
});

test.each([
  [
    "# PROJECT OBJECTIVES",
    "PROJECT OBJECTIVES\n==================",
    "DPIS-004",
  ],
  [
    "## Open Issues\nNONE",
    "## Open Issues\nNONE\n## Open Issues\nNONE",
    "DPIS-004",
  ],
  ["## Open Issues\nNONE", "", "DPIS-004"],
  ["## Open Issues\nNONE", "## Open Issues", "DPIS-006"],
  ["## Objective", "Objective\n---------", "DPIS-005"],
  ["## Objective", "## Objective\nExtra\n## Detail", "DPIS-005"],
  ["## Constraints", "## constraints", "DPIS-005"],
  ["# MILESTONE M01", "# MILESTONE M00", "DPIS-007"],
  ["# MILESTONE M01", "# MILESTONE M001", "DPIS-007"],
  ["- M00", "1. M00", "DPIS-008"],
  ["- M00", "- M00 and M01", "DPIS-008"],
  ["- M00", "- M000", "DPIS-008"],
  ["- [REQ-0001]", "[REQ-0001]", "DPIS-009"],
  ["## Objective", "## Objective\n- [REQ-0100] Misplaced", "DPIS-009"],
  ["AC-0002", "AC-0001", "DPIS-010"],
  ["REQ-0004, REQ-0005", "REQ-0004, REQ-0004", "DPIS-010"],
])("blocks a malformed %s → %s", async (from, to, code) => {
  const { project, diagnostics } = await parse(golden.replace(from, to));
  expect(project).toBeUndefined();
  expect(diagnostics).toContainEqual(
    expect.objectContaining({
      code,
      severity: "ERROR",
      sourceRange: expect.objectContaining({ startLine: expect.any(Number) }),
    }),
  );
});

test("literal Markdown and quoted IDs do not add dependencies, REQs or ACs", async () => {
  const examples = [
    "### Example",
    "> ## Dependencies\n> - M99",
    "    # MILESTONE M99",
    "~~~md\n## Acceptance Criteria\n- [AC-0001] [COVERS: REQ-9999] Example\n~~~",
    "> - [REQ-0001] Quoted",
    "Inline `REF: REQ-9999`.",
  ];
  const source = golden.replace(
    "## Constraints",
    examples.join("\n\n") + "\n\n## Constraints",
  );
  const { project } = await parse(source.replace("- M00", "NONE"));
  expect(project?.milestones.map((m) => m.dependencies)).toEqual([[], []]);
  expect(project?.requirements).toHaveLength(10);
  expect(project?.acceptanceCriteria).toHaveLength(4);
});

test("distinguishes a forward reference from a dependency cycle", async () => {
  const cycle = golden.replace(
    "## Dependencies\nNONE",
    "## Dependencies\n- M01",
  );
  for (const [source, cyclic] of [
    [cycle, true],
    [cycle.replace("- M00", "NONE"), false],
  ] as const) {
    const { project, diagnostics } = await parse(source);
    expect(project).toBeUndefined();
    const errors = diagnostics.filter((d) => d.code === "DPIS-008");
    expect(errors).toContainEqual(
      expect.objectContaining({ section: "M00", actual: "M01" }),
    );
    expect(errors.some((d) => d.expected === "DAG")).toBe(cyclic);
  }
});

test("unverified external references warn without blocking structural validation", async () => {
  const { diagnostics, project } = await parse(
    golden.replace("Project:", "[Reference](./spec.md)\n\nProject:"),
  );
  expect(project).toBeDefined();
  expect(diagnostics).toContainEqual(
    expect.objectContaining({ code: "DPIS-016", severity: "WARNING" }),
  );
  expect(diagnostics.every((d) => d.severity === "WARNING")).toBe(true);
});

test.each(["ID", "EN"] as const)(
  "repair in %s preserves actual diagnostics and does not resolve open issues",
  async (lang) => {
    const issues =
      "- Pilihan pemilik belum tersedia.\n- Budget remains undecided.";
    const source = golden
      .replace("Open Issues\nNONE", "Open Issues\n" + issues)
      .replace("REF: REQ-0003", "REF: REQ-9876");
    const result = await parse(source);
    expect(result.project).toBeUndefined();
    expect(result.issues).toBe(issues);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "DPIS-012",
        severity: "BLOCKER",
        section: "Open Issues",
        sourceRange: expect.objectContaining({ startLine: 7, startColumn: 1 }),
      }),
    );
    const text = repair(result.diagnostics, lang);
    expect(
      text.startsWith(contract("templates/REPAIR_PROMPT_" + lang + ".txt")),
    ).toBe(true);
    const rows = text
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line));
    expect(rows).toEqual(
      result.diagnostics.map((d) => ({
        code: d.code,
        severity: d.severity,
        section: d.section,
        expected: d.expected,
        actual: d.actual,
        message: messages[d.code][lang === "ID" ? 0 : 1],
        line: d.sourceRange?.startLine,
        column: d.sourceRange?.startColumn,
        endLine: d.sourceRange?.endLine,
        endColumn: d.sourceRange?.endColumn,
      })),
    );
    expect(text).toContain("DPIS-012");
    expect(text).toContain("DPIS-011");
    expect(text).toContain("REQ-9876");
    expect(text).toContain(
      lang === "ID" ? "Selesaikan isu terbuka" : "Resolve open issues",
    );
    expect(text).not.toContain("{{DIAGNOSTICS}}");
    expect(text).not.toContain(issues);
  },
);
