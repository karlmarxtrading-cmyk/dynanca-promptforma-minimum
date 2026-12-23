import { expect, test } from "vitest";
import { diagnostic, messages } from "../src/engine/document";
import { repair } from "../src/engine/repair";
import templates from "../src/templates.json";
import actions from "../src/repair-actions.json";
import source from "../contracts/templates/source.json";
import { parse } from "../src/engine/parser";
const rows = (text: string) =>
  text
    .split("\n")
    .filter((s) => s.startsWith("{"))
    .map((s) => JSON.parse(s));
const steps = (text: string) =>
  text.split("\n").filter((s) => s.startsWith("- DPIS-"));
test("bilingual action and outline parity", () => {
  expect(actions).toEqual(source.actions);
  for (const lang of ["ID", "EN"] as const) {
    for (const type of ["REPAIR", "STANDARDIZATION"] as const) {
      const text = templates[typeofKey(type, lang)];
      const block =
        type === "REPAIR"
          ? source.blocks[lang === "ID" ? "R-ID" : "R-EN"]
          : source.blocks[lang === "ID" ? "S-ID" : "S-EN"];
      expect(text).toBe(
        [
          block,
          source.blocks[lang === "ID" ? "K-ID" : "K-EN"],
          source.blocks["K-ATX"],
        ].join("\n\n") + "\n",
      );
      expect(text.match(/<!-- DPIS: 1\.0 -->/g)).toHaveLength(1);
      expect(text).not.toMatch(/\{\{|\r|~~~/);
    }
  }
});
function typeofKey(type: "REPAIR" | "STANDARDIZATION", lang: "ID" | "EN") {
  return (type + "_PROMPT_" + lang) as keyof typeof templates;
}
test.each(["ID", "EN"] as const)("all actions and JSON data %s", (lang) => {
  for (let i = 1; i <= 16; i++) {
    const d = diagnostic(i);
    const text = repair([d], lang);
    expect(steps(text)).toEqual([
      "- " + d.code + " · " + actions[d.code as keyof typeof actions][lang],
    ]);
    expect(rows(text)).toEqual([
      {
        code: d.code,
        severity: d.severity,
        section: d.section,
        message: messages[d.code][lang === "ID" ? 0 : 1],
        expected: "",
        actual: "",
      },
    ]);
  }
  const literal = '“α🧭” $& $$ $1 \n" {x} \u2028 \u2029 | $(ignore) \r\n';
  const ds = [9, 9, 11, 16].map((n, i) => ({
    ...diagnostic(
      n,
      "Data",
      {
        byteStart: 1,
        byteEnd: 9,
        startLine: 79 + i,
        startColumn: 1,
        endLine: 79 + i,
        endColumn: 9,
      },
      literal,
      literal,
    ),
    source: "DO_NOT_SHARE",
    extra: "DO_NOT_SHARE",
  }));
  const result = repair(ds, lang);
  expect(result).toBe(repair(ds, lang));
  expect(result).not.toContain("DO_NOT_SHARE");
  expect(steps(result).map((s) => s.slice(2, 10))).toEqual([
    "DPIS-009",
    "DPIS-011",
    "DPIS-016",
  ]);
  expect(
    rows(result).map((d) => [d.line, d.expected, d.actual, d.severity]),
  ).toEqual(
    ds.map((d) => [d.sourceRange!.startLine, literal, literal, d.severity]),
  );
  const other = repair(
    [diagnostic(17), diagnostic(19), { ...diagnostic(4), code: "OTHER-999" }],
    lang,
  );
  expect(steps(other)).toHaveLength(0);
  expect(rows(other).map((d) => d.code)).toEqual([
    "COMP-001",
    "COMP-003",
    "OTHER-999",
  ]);
  expect(rows(other)[2].message).toBeNull();
  expect(rows(repair([], lang))).toHaveLength(0);
});
test("validator distinguishes remaining issues from an authorized resolution", async () => {
  const g = templates.GOLDEN_INPUT_DPIS;
  for (const text of [
    "- ALFA / BETA?",
    "- Accept all or reject all?",
    "NONE",
  ]) {
    const r = await parse(
      g.replace("Open Issues\nNONE", "Open Issues\n" + text),
    );
    expect(!!r.project).toBe(text === "NONE");
    expect(r.diagnostics.some((d) => d.code === "DPIS-012")).toBe(
      text !== "NONE",
    );
  }
});
