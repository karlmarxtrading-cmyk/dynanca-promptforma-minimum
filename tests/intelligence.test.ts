import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { compile, estimate } from "../src/engine/compile";
import {
  budgetSchema,
  dec,
  graphSchema,
  initialSchema,
  manifestSchema,
  mid,
  msPath,
  traceSchema,
  type Lang,
} from "../src/engine/schema";
import { budget, graph, man, read, status, trace } from "../src/engine/verify";
import templates from "../src/templates.json";

// M01 and M02 both depend on M00. M03 needs both branches, then a linear tail.
function projectFixture(count: number) {
  const milestones = Array.from({ length: count }, (_, i) => ({
    id: mid(i),
    dependencies: [[], ["M00"], ["M00"], ["M01", "M02"]][i] ?? [mid(i - 1)],
  }));
  const blocks = milestones.map(({ id, dependencies }, i) => {
    const first = "REQ-" + (10000 + i * 2);
    const second = "REQ-" + (10001 + i * 2);
    return [
      "# MILESTONE " + id,
      "## Objective",
      "Susun bagian " + id + " untuk pembaca.",
      "## Dependencies",
      dependencies.map((d) => "- " + d).join("\n") || "NONE",
      "## Execution Instructions",
      "- [" + first + "] Pertahankan contoh 😀 café dan cafe\u0301.",
      "## Constraints",
      "NONE",
      "## Deliverables",
      "- [" + second + "] Serahkan terjemahan 日本語.",
      "## Acceptance Criteria",
      "- [AC-" +
        (20000 + i) +
        "] [COVERS: " +
        first +
        ", " +
        second +
        "] Bandingkan kedua versi.",
    ].join("\n\n");
  });
  const source = templates.GOLDEN_INPUT_DPIS.replace(
    /# MILESTONE M00[\s\S]*?(?=# GLOBAL ACCEPTANCE CRITERIA)/,
    blocks.join("\n\n") + "\n\n",
  ).replaceAll("README_REVISED.md", "naskah");
  return { original: "\uFEFF" + source.replaceAll("\n", "\r\n"), milestones };
}

async function generate(count: number, lang: Lang, target?: number) {
  const { original, milestones } = projectFixture(count);
  const { product, diagnostics } = await compile({
    original,
    lang,
    kind: "md",
    target,
  });
  expect(diagnostics.filter((d) => d.severity !== "WARNING")).toEqual([]);
  expect(product).toBeDefined();
  return { original, milestones, diagnostics, files: unzipSync(product!.zip) };
}

test("115 milestones retain exact dependencies and Unicode REQ/AC links across M99 → M100", async () => {
  const { original, files, milestones } = await generate(115, "ID");
  const manifest = manifestSchema.parse(read(files, man));
  const order = milestones.map((m) => m.id);
  const edges = milestones.flatMap((m) =>
    m.dependencies.map((from) => ({ from, to: m.id })),
  );
  expect(manifest.order).toEqual(order);
  expect(graphSchema.parse(read(files, graph))).toEqual({
    nodes: order,
    order,
    edges,
  });
  const registry = traceSchema.parse(read(files, trace));
  expect(registry.requirements).toHaveLength(236);
  expect(registry.acceptanceCriteria).toHaveLength(117);
  const source = Buffer.from(original);
  for (const item of [
    ...registry.requirements,
    ...registry.acceptanceCriteria,
  ]) {
    const { source: s, output: o } = item;
    const bytes = source.subarray(s.byteStart, s.byteEnd);
    expect(bytes.toString().startsWith("- [" + item.id + "]")).toBe(true);
    expect(bytes.equals(files[o.path].subarray(o.byteStart, o.byteEnd))).toBe(
      true,
    );
    if (item.milestoneId) expect(o.path).toBe(msPath(item.milestoneId));
  }
  const byId = new Map(registry.requirements.map((req) => [req.id, req]));
  for (const ac of registry.acceptanceCriteria)
    for (const req of ac.covers)
      expect(byId.get(req)?.coveredBy).toEqual([ac.id]);
  expect(dec(files["VALIDATION/VALIDATION_REPORT.md"])).toContain(
    "REQ 236 · AC 117 · Milestones 115",
  );
}, 30000);

test.each(["ID", "EN"] as const)(
  "project memory starts pending, with empty %s logs",
  async (lang) => {
    const { files, milestones } = await generate(4, lang);
    expect(initialSchema.parse(read(files, status))).toEqual({
      schemaVersion: "1.0",
      currentMilestone: null,
      nextMilestone: "M00",
      milestones: milestones.map((m) => ({
        ...m,
        status: "PENDING",
        evidence: [],
      })),
    });
    const state = dec(files["PROJECT_MEMORY/CURRENT_STATE.md"]);
    expect(state).toContain(lang === "ID" ? "Berikutnya M00" : "Next M00");
    expect(state).toContain(
      lang === "ID" ? "PASS perlu bukti" : "PASS requires evidence",
    );
    for (const [file, label] of [
      ["DECISION_LOG.md", lang === "ID" ? "Keputusan" : "Decision"],
      ["EVIDENCE_INDEX.md", lang === "ID" ? "Hasil aktual" : "Actual result"],
    ]) {
      const lines = dec(files["PROJECT_MEMORY/" + file])
        .trim()
        .split("\n");
      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain(label);
      expect(lines[1]).toMatch(/^\|(?:---\|){5}$/);
    }
    expect(dec(files["START_HERE.md"])).toContain(".promptforma/<packageId>/");
    expect(read(files, status).immutableSeed).toBe("PROJECT_MEMORY/");
  },
);

test("context uses evidence instead of reloading prerequisite prompts and warns only above the configured limit", async () => {
  const { files, milestones, original } = await generate(4, "EN");
  const context = budgetSchema.parse(read(files, budget));
  expect(context.tokenizer).toContain("cl100k_base");
  expect(context.target).toBe(8192);
  expect(context.warnings).toEqual([]);
  expect(context.source).toBe(estimate(original));
  const cost = (path: string) => estimate(dec(files[path]));
  const fixed = [
    "AGENTS.md",
    "START_HERE.md",
    "EXECUTION_PROMPT.txt",
    "CONTEXT/CORE.md",
  ];
  const global = fixed.reduce((total, path) => total + cost(path), 0);
  expect(context.global).toBe(global);
  for (const { id, dependencies } of milestones) {
    expect(context.files[msPath(id)]).toBe(cost(msPath(id)));
    const route = read(files, "VALIDATION/READ_PLAN.json").steps.find(
      (s: { id: string }) => s.id === id,
    );
    expect(route.files).toEqual(expect.arrayContaining([...fixed, msPath(id)]));
    for (const dep of dependencies)
      expect(route.files).not.toContain(msPath(dep));
    expect(context.effective[id]).toBe(
      route.files.reduce((n: number, path: string) => n + cost(path), 0),
    );
  }
  const limit = context.effective.M03;
  for (const target of [limit, limit - 1]) {
    const run = await generate(4, "EN", target);
    const next = budgetSchema.parse(read(run.files, budget));
    expect(next.target).toBe(target);
    const expected = milestones
      .filter((m) => next.effective[m.id] > target)
      .map((m) => m.id);
    expect(next.warnings).toEqual(expected);
    expect(run.diagnostics.map((d) => d.code)).toEqual(
      expected.map(() => "DPIS-015"),
    );
    const report = dec(run.files["VALIDATION/VALIDATION_REPORT.md"]);
    expect(report.split("\n")[0]).toBe(
      expected.length === 0 ? "# VALID" : "# VALID_WITH_WARNINGS",
    );
  }
}, 30000);
