import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { basename, parse } from "node:path";
const file = (f) => new URL(f, import.meta.url),
  read = (f) => readFileSync(file(f), "utf8");
const src = JSON.parse(read("source.json"));
const sha = (text) => createHash("sha256").update(text).digest("hex");
const runtime = {},
  files = [];
const save = (path, body) => {
  if (process.argv.includes("--check")) assert.equal(read(path), body, path);
  else writeFileSync(file(path), body);
};
const json = (data) => JSON.stringify(data, null, 2) + "\n";
for (const old of src.baseline.files) {
  const name = basename(old.file),
    key = parse(name).name;
  const parts =
    /^(STANDARDIZATION|REPAIR|GENERATED_EXECUTION)_PROMPT_(ID|EN)$/.exec(key);
  if (!parts) {
    const text = read(name);
    assert.equal(sha(text), old.sha256);
    runtime[key] = text;
    files.push({
      ...old,
      source_file: src.baseline.source_file,
      source_sha256: src.baseline.source_sha256,
    });
    continue;
  }
  const [, kind, lang] = parts;
  const execution = kind === "GENERATED_EXECUTION";
  const blocks = execution
    ? ["E-" + lang]
    : [(kind === "REPAIR" ? "R-" : "S-") + lang, "K-" + lang, "K-ATX"];
  const text =
    blocks
      .map((b) => {
        const s = src.blocks[b];
        assert(s && !s.includes("\r") && s.trim() === s);
        return s;
      })
      .join("\n\n") + "\n";
  if (execution) {
    for (const key of ["{sourceSha256}", "{packageId}"])
      assert.equal(text.split(key).length, 2);
  } else assert.equal(text.split("<!-- DPIS: 1.0 -->").length, 2);
  assert(!text.includes("{{"));
  runtime[key] = text;
  save(name, text);
  files.push({
    file: name,
    source_file: "source.json",
    contract: src.file,
    source_sha256: sha(read("source.json")),
    contract_sha256: src.sha256,
    revision: src.revision,
    blocks,
    previous_sha256: old.sha256,
    previous_size_bytes: old.size_bytes,
    sha256: sha(text),
    size_bytes: Buffer.byteLength(text),
  });
}
assert.equal(Object.keys(src.actions).length, 16);
const table = json(src.actions);
save("../../src/repair-actions.json", table);
save("../../src/templates.json", json(runtime));
save(
  "PROVENANCE.json",
  json({
    revision: src.revision,
    encoding: "UTF-8 LF, one terminal LF for generated prompts",
    actions: { source: "M04 DPIS-001..016", sha256: sha(table) },
    files,
  }),
);
console.log(
  "7 assets, 6 generated prompts, 16 bilingual diagnostic actions",
  src.revision,
);
