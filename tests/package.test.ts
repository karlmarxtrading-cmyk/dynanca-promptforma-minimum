import { test, expect } from "vitest";
import { unzipSync } from "fflate";
import * as fc from "fast-check";
import fs from "node:fs";
import { compile, repair, estimate } from "../src/engine/compile";
import { parse, coordinates } from "../src/engine/parser";
import {
  archive,
  extract,
  verify,
  verifySlices,
  safe,
  read,
  mapping,
  json,
} from "../src/engine/verify";
import { dec, enc, hash, mid, msPath, same } from "../src/engine/schema";
import t from "../src/templates.json";
const golden = t.GOLDEN_INPUT_DPIS,
  base = { original: golden, lang: "ID", kind: "md" } as const;
test("T001-004 T011 T013-016 golden ZIP", async () => {
  const r = await compile(base);
  expect(r.diagnostics.filter((d) => d.severity !== "WARNING")).toEqual([]);
  const p = r.product!;
  expect(p.registry.requirements).toHaveLength(10);
  expect(p.registry.acceptanceCriteria).toHaveLength(4);
  expect(Object.keys(p.files)).toHaveLength(28);
  expect(dec(p.files["EXECUTION_PROMPT.txt"])).toBe(p.execution);
  const render = (template: string, files: Record<string, Uint8Array>) => {
    const m = read(files, "MANIFEST.json");
    return template
      .replace("{sourceSha256}", m.sourceSha256)
      .replace("{packageId}", m.packageId);
  };
  expect(p.execution).toBe(render(t.GENERATED_EXECUTION_PROMPT_ID, p.files));
  expect(p.execution).toContain("PAKET_PENGARAHAN.zip");
  expect(p.execution).toContain(
    "sourceSha256 = " + JSON.parse(dec(p.files["MANIFEST.json"])).sourceSha256,
  );
  expect(same(p.zip, (await compile(base)).product!.zip)).toBe(true);
  const v2 = fs.readFileSync("contracts/MINIMUM-2.zip");
  expect(await verify(v2, unzipSync(v2))).toBe(await hash(v2));
  expect(await hash(v2)).toMatchInlineSnapshot(
    `"2b6161eb98dce07a1cfef125dd19326e073e3a77a7e8304c7acdafa6de2aacbe"`,
  );
  // Keep the 1.0.1 baseline frozen. 1.1.0 adds bilingual recovery and
  // integrity guidance, so the manifest, token counts and checksums change.
  const originalZip = fs.readFileSync("contracts/PAKET_PENGARAHAN.zip");
  const historical = unzipSync(originalZip);
  expect(await verify(originalZip, historical)).toBe(await hash(originalZip));
  expect(read(historical, "MANIFEST.json").compilerVersion).toBe("1.0.1");
  expect(read(p.files, "MANIFEST.json").compilerVersion).toBe("3.0.0");
  expect(Object.keys(p.files).sort()).toEqual(
    [
      ...Object.keys(historical),
      "CONTEXT/CORE.md",
      "VALIDATION/READ_PLAN.json",
    ].sort(),
  );
  for (const [path, bytes] of Object.entries(historical)) {
    if (
      [
        "AGENTS.md",
        "EXECUTION_PROMPT.txt",
        "VALIDATION/SOURCE_MAP.json",
        "PROJECT_MEMORY/MILESTONE_STATUS.json",
        "PROJECT_MEMORY/CURRENT_STATE.md",
        "MILESTONE_PROMPTS/M00.md",
        "MILESTONE_PROMPTS/M01.md",
        "START_HERE.md",
        "MANIFEST.json",
        "SOURCE/SHA256SUMS",
        "VALIDATION/VALIDATION_REPORT.md",
        "VALIDATION/CONTEXT_BUDGET.json",
      ].includes(path)
    )
      continue;
    expect(same(p.files[path], bytes), path).toBe(true);
  }
  expect(
    same(
      historical["EXECUTION_PROMPT.txt"],
      fs.readFileSync("contracts/PROMPT_EKSEKUSI.txt"),
    ),
  ).toBe(true);
  for (const id of ["M00", "M01"]) {
    const path = msPath(id);
    expect(dec(p.files[path]).split("\n\n---\n\n")[0]).toBe(
      dec(historical[path]).split("\n\n---\n\n")[0],
    );
  }
  for (const kind of ["txt", "paste"] as const) {
    const s =
      "\ufeff" +
      golden
        .trimEnd()
        .replace("Scope:", "😃 e\u0301  \n\nScope:")
        .replaceAll("\n", "\r\n");
    const rr = await compile({
      ...base,
      kind,
      original: s,
      target: 1,
      lang: "EN",
    });
    expect(rr.diagnostics.map((d) => d.code)).toContain("DPIS-015");
    expect(
      rr.product!.execution ===
        render(t.GENERATED_EXECUTION_PROMPT_EN, rr.product!.files),
    ).toBe(true);
    expect(dec(rr.product!.files["EXECUTION_PROMPT.txt"])).toBe(
      rr.product!.execution,
    );
    expect(
      dec(
        rr.product!.files[
          "SOURCE/ORIGINAL_PROMPT." + (kind === "txt" ? "txt" : "md")
        ],
      ),
    ).toBe(s);
  }
  expect(estimate("hello world")).toBe(2);
  const bad = p.zip.slice();
  bad[54] ^= 1;
  await expect(verify(bad, p.files)).rejects.toBeTruthy();
  for (const [name, paths] of Object.entries({
    traversal: ["../a"],
    duplicate: ["a.md", "A.md"],
    absolute: ["C:\\a"],
    reserved: ["NUL.md"],
    count: Array(10001).fill("a"),
  }))
    expect(() => safe(paths, 2), name).toThrow();
  expect(() => safe(["x.md"], 104857601)).toThrow();
  const map = read(p.files, mapping);
  map.partitions[1].source.byteStart++;
  expect(() => verifySlices({ ...p.files, [mapping]: json(map) })).toThrow();
  const files = { ...p.files, [msPath("M00")]: enc("corrupt") };
  expect(() => verifySlices(files)).toThrow();
  const tamper = { ...p.files, "AGENTS.md": enc("altered") };
  await expect(verify(archive(tamper), tamper)).rejects.toBeTruthy();
});
test("T010 T012 repair, edit and revalidate", async () => {
  const active = golden.replace("asli.", "awal.");
  expect((await compile({ ...base, active })).product).toBeUndefined();
  const p = (await compile({ ...base, active, confirmed: true })).product!;
  expect(dec(p.files["SOURCE/COMPILED_INPUT.md"])).toBe(active);
  expect(dec(p.files["SOURCE/ORIGINAL_PROMPT.md"])).toBe(golden);
  expect(read(p.files, "VALIDATION/EDIT_LOG.json").changed).toContain(
    "REQ-0001",
  );
  for (const l of ["ID", "EN"] as const) {
    const s = repair((await parse("hello")).diagnostics, l);
    expect(s).toContain("DPIS-001");
    expect(s).not.toContain("{{");
  }
});
const config = { numRuns: 1000, seed: 20261220 };
test("mapping / format × 1000", () =>
  fc.assert(
    fc.property(
      fc.string({ unit: "grapheme", maxLength: 80 }),
      fc.boolean(),
      (s, cr) => {
        const a = (cr ? "\ufeff\r\n" : "\n") + s + "😀e\u0301",
          b = enc(a),
          range = coordinates(a);
        const i = a.length - 4;
        const p = range(0, i),
          q = range(i, a.length);
        return (
          p.byteEnd === q.byteStart &&
          q.byteEnd === b.length &&
          dec(b.slice(0, p.byteEnd)) === a.slice(0, i) &&
          dec(b.slice(q.byteStart)) === a.slice(i)
        );
      },
    ),
    config,
  ));
test(
  "graph / IDs × 1000",
  async () =>
    fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 0, max: 15 }),
        async (n, k) => {
          const dep = k === 0 ? "M00" : mid(n);
          const id = (n + 10000).toString();
          const result = await parse(
            golden
              .replace("- M00", "- " + dep)
              .replaceAll("REQ-0003", "REQ-" + id),
          );
          return !!result.project === (dep === "M00");
        },
      ),
      config,
    ),
  180000,
);
test(
  "ZIP / paths / determinism × 1000",
  async () =>
    fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 9970 }),
        fc.uint8Array({ maxLength: 200 }),
        async (n, bytes) => {
          const path = msPath(mid(n)),
            files = {
              [path]: bytes,
              "SOURCE/SHA256SUMS": enc(await hash(bytes)),
            };
          const x = archive(files);
          return (
            same(x, archive(files)) && same(bytes, extract(x, files)[path])
          );
        },
      ),
      config,
    ),
  120000,
);
