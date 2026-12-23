import { test, expect } from "vitest";
import { workingCopy } from "../src/workingCopy";
import { compile, diffSource } from "../src/engine/compile";
import { enc, hash, same } from "../src/engine/schema";
import { read, man, report } from "../src/engine/verify";
import templates from "../src/templates.json";

test("the editor preserves the unedited ends of mixed EOL input", () => {
  expect(workingCopy("一\r\nΔ\n😀\r", "一\nx\ny\n😀\n")).toBe(
    "一\r\nx\r\ny\n😀\r",
  );
  expect(workingCopy("a\rb\rc", "a\nc")).toBe("a\rc");
  expect(workingCopy("a\nb", "a\nb\n")).toBe("a\nb\n");
});

test("confirmed edit preserves original TXT, logs active bytes, and lists changed IDs", async () => {
  const original =
    "\uFEFF" + templates.GOLDEN_INPUT_DPIS.replaceAll("\n", "\r\n");
  const active = workingCopy(
    original,
    original.replaceAll("\r\n", "\n").replace("asli.", "asli. 🐚 e\u0301"),
  );
  expect(active).toBe(original.replace("asli.", "asli. 🐚 e\u0301"));
  const input = {
    original: enc(original),
    active,
    lang: "EN",
    kind: "txt",
  } as const;
  const diff = await diffSource(original, active);
  expect(diff.changed).toEqual(["REQ-0001"]);
  expect(diff.parts.map((p) => p.type)).toEqual(["-", "+"]);
  expect((await compile(input)).product).toBeUndefined();
  const { files } = (await compile({ ...input, confirmed: true })).product!;
  const manifest = read(files, man);
  expect(same(files["SOURCE/ORIGINAL_PROMPT.txt"], input.original)).toBe(true);
  expect(same(files["SOURCE/COMPILED_INPUT.md"], enc(active))).toBe(true);
  const log = read(files, report + "EDIT_LOG.json");
  expect(log).toMatchObject({
    originalSha256: await hash(input.original),
    sourceSha256: await hash(enc(active)),
    confirmed: true,
    changed: diff.changed,
  });
  expect(log.sourceSha256).toBe(manifest.sourceSha256);
  expect(log.originalSha256).toBe(manifest.originalSha256);
});
