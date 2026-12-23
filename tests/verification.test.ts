import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { compile } from "../src/engine/compile";
import { dec, enc, msPath, type Files } from "../src/engine/schema";
import {
  archive,
  budget,
  checksums,
  graph,
  json,
  man,
  read,
  report,
  status,
  sums,
  verify,
} from "../src/engine/verify";
import templates from "../src/templates.json";

const frozen = unzipSync(readFileSync("contracts/PAKET_PENGARAHAN.zip"));
const prompt = "EXECUTION_PROMPT.txt";

// Rebuild all sizes and checksums, so these tests exercise consistency checks
// beyond matching the archive to the byte buffers and recomputing its hashes.
async function repack(files: Files, duplicate = false) {
  const manifest = read(files, man);
  for (let i = 0; i < 5; i++) {
    files[sums] = await checksums(files);
    manifest.files = Object.keys(files)
      .sort()
      .map((path) => ({ path, size: files[path].length }));
    if (duplicate) manifest.files[1] = manifest.files[0];
    const previous = files[man].length;
    files[man] = json(manifest);
    if (previous === files[man].length) break;
  }
  files[sums] = await checksums(files);
  return archive(files);
}

test("Both the external prompt bytes and its internal package reference are checked", async () => {
  const files = { ...frozen };
  const zip = await repack(files);
  await expect(verify(zip, files, dec(files[prompt]))).resolves.toMatch(
    /^[a-f0-9]{64}$/,
  );
  await expect(
    verify(zip, files, dec(files[prompt]) + "\n"),
  ).rejects.toBeTruthy();
  files[prompt] = enc(
    dec(files[prompt]).replace(read(files, man).sourceSha256, "0".repeat(64)),
  );
  await expect(
    verify(await repack(files), files, dec(files[prompt])),
  ).rejects.toBeTruthy();
});

test("Required documents, unique manifest entries, generated links and report", async () => {
  const files = { ...frozen };
  await expect(verify(await repack(files, true), files)).rejects.toBeTruthy();
  const missing = { ...frozen };
  delete missing["PROJECT_MEMORY/DECISION_LOG.md"];
  const broken = (name: string, from: string, to: string) => ({
    ...frozen,
    [name]: enc(dec(frozen[name]).replace(from, to)),
  });
  for (const data of [
    missing,
    { ...frozen, "SPARE.md": enc("unexpected") },
    { ...frozen, [report + "EDIT_LOG.json"]: json({ confirmed: true }) },
    broken("START_HERE.md", "(AGENTS.md)", "(ABSENT.md)"),
    broken(msPath("M01"), "../AGENTS.md", "../MISSING.m"),
    broken(report + "VALIDATION_REPORT.md", "WARNING 1", "WARNING 0"),
  ]) {
    await expect(verify(await repack(data), data)).rejects.toBeTruthy();
  }
});

test("Order, prerequisites, context arithmetic and warnings agree across artifacts", async () => {
  const graphData = read(frozen, graph);
  const tokens = read(frozen, budget);
  const memory = read(frozen, status);
  for (const data of [
    {
      ...frozen,
      [graph]: json({ ...graphData, nodes: [...graphData.nodes, "M02"] }),
    },
    { ...frozen, [graph]: json({ ...graphData, edges: [] }) },
    {
      ...frozen,
      [status]: json({
        ...memory,
        milestones: [...memory.milestones].reverse(),
      }),
    },
    { ...frozen, [budget]: json({ ...tokens, global: tokens.global + 1 }) },
    {
      ...frozen,
      [budget]: json({
        ...tokens,
        effective: { ...tokens.effective, M01: tokens.global },
      }),
    },
    { ...frozen, [budget]: json({ ...tokens, warnings: ["M00"] }) },
    { ...frozen, [budget]: json({ ...tokens, target: 1 }) },
  ]) {
    await expect(verify(await repack(data), data)).rejects.toBeTruthy();
  }
  // Even mutually consistent metadata must never allow a cycle.
  graphData.edges[0].from = "M01";
  memory.milestones[1].dependencies = ["M01"];
  tokens.effective.M01 = tokens.global + 2 * tokens.files[msPath("M01")];
  const cyclic = {
    ...frozen,
    [graph]: json(graphData),
    [status]: json(memory),
    [budget]: json(tokens),
    [msPath("M01")]: enc(
      dec(frozen[msPath("M01")]).replaceAll("M00.md", "M01.md"),
    ),
  };
  await expect(verify(await repack(cyclic), cyclic)).rejects.toBeTruthy();
});

test("Edited input requires a confirmed edit log bound to both snapshots", async () => {
  const original = templates.GOLDEN_INPUT_DPIS;
  const result = await compile({
    original,
    active: original.replace("asli.", "asli ✅."),
    kind: "txt",
    lang: "EN",
    confirmed: true,
    target: 1,
  });
  expect(result.product).toBeDefined();
  const files = result.product!.files;
  const key = report + "EDIT_LOG.json";
  const edits = read(files, key);
  for (const patch of [
    { confirmed: false },
    { originalSha256: edits.sourceSha256 },
    { diff: [] },
  ]) {
    const modified = { ...files, [key]: json({ ...edits, ...patch }) };
    await expect(verify(await repack(modified), modified)).rejects.toBeTruthy();
  }
});
