import { expect, test } from "vitest";
import { parse, coordinates } from "../src/engine/parser";
import { enc } from "../src/engine/schema";
import fs from "node:fs";
const golden = fs.readFileSync(
  "contracts/templates/GOLDEN_INPUT_DPIS.md",
  "utf8",
);
test("T001-004, golden Unicode, BOM, MD/TXT/paste and literal examples", async () => {
  for (const k of ["MD", "TXT", "paste"]) {
    const s =
      "\ufeff" +
      golden
        .replace(
          "Project:",
          "~~~\n# MILESTONE M03\n~~~\n\n> ## Heading\n\n    # code\n\n😀e\u0301   \n\nProject:",
        )
        .trimEnd()
        .replaceAll("\n", "\r\n");
    const result = await parse(k === "paste" ? s : enc(s), k),
      p = result.project;
    expect(result.diagnostics.filter((d) => d.severity !== "WARNING")).toEqual(
      [],
    );
    expect(p?.milestones.map((m) => m.dependencies)).toEqual([[], ["M00"]]);
    expect(p?.requirements).toHaveLength(10);
    expect(p?.acceptanceCriteria).toHaveLength(4);
    expect(p?.milestones[0].source.byteStart).toBe(
      enc(s.slice(0, s.indexOf("# MILESTONE M00"))).length,
    );
  }
  expect(() => coordinates("😀")(1)).toThrow();
});
test("T005-009 invalid corpus", async () => {
  for (const [a, b, n] of [
    ["DPIS: 1.0", "DPIS: 2.0", 2],
    ["# MASTER", "x\n# MASTER", 3],
    ["# PROJECT OBJECTIVES", "# PROJECT", 4],
    ["## Objective", "## Objectives", 5],
    ["## Constraints\nNONE", "## Constraints", 6],
    ["M01", "M02", 7],
    ["- M00", "- M09", 8],
    ["- M00", "- M01", 8],
    ["- M00", "- M00\n- M00", 8],
    ["## Dependencies\nNONE", "## Dependencies\n- M01", 8],
    ["REQ-0001", "REQ-0002", 9],
    ["REQ-0002", "REQ-0000", 9],
    ["AC-0001", "AC-01", 10],
    ["COVERS: REQ-0004", "COVERS: REQ-2000", 10],
    ["REF: REQ-0003", "REF: REQ-9999", 11],
    ["REQ-0008, REQ-0009", "REQ-0008", 11],
    ["Open Issues\nNONE", "Open Issues\n- Missing", 12],
  ] as const) {
    const result = await parse(golden.replace(a, b));
    expect(result.project, a).toBeUndefined();
    expect(
      result.diagnostics.map((d) => d.code),
      a,
    ).toContain("DPIS-" + String(n).padStart(3, "0"));
  }
  for (const s of [
    "",
    "plain",
    "~~~\n" + golden + "\n~~~",
    new Uint8Array([0xff]),
    new Uint8Array(10485761),
  ])
    expect((await parse(s)).project).toBeUndefined();
});
test("M99 → M100, non-contiguous REQ, valid GFM table", async () => {
  const more = Array.from({ length: 99 }, (_, i) =>
    golden
      .slice(
        golden.indexOf("# MILESTONE M01"),
        golden.indexOf("# GLOBAL ACCEPTANCE"),
      )
      .replaceAll("M01", "M" + String(i + 2).padStart(2, "0"))
      .replaceAll("REQ-0006", "REQ-" + (10000 + i))
      .replaceAll("REQ-0007", "REQ-" + (20000 + i))
      .replace("AC-0002", "AC-" + (30000 + i)),
  ).join("");
  const result = await parse(
    golden
      .replace("# GLOBAL ACCEPTANCE", more + "# GLOBAL ACCEPTANCE")
      .replace("Scope:", "## Detail\n\n|a|b|\n|---|---|\n|1|2|\n\nScope:"),
  );
  expect(result.project?.milestones.at(-1)?.id).toBe("M100");
});
