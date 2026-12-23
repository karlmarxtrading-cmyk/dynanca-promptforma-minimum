import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { compile } from "../src/engine/compile";
import { dec, enc, msPath, paths } from "../src/engine/schema";
import {
  json,
  man,
  mapping,
  read,
  trace,
  verifySlices,
} from "../src/engine/verify";
import templates from "../src/templates.json";

const historical = unzipSync(readFileSync("contracts/PAKET_PENGARAHAN.zip"));
test("Historical source map remains compatible", () => {
  expect(verifySlices(historical).order).toEqual(["M00", "M01"]);
});

test("Edited UTF-8, BOM, CRLF, mixed column widths, and literal Markdown", async () => {
  const active =
    "\ufeff" +
    templates.GOLDEN_INPUT_DPIS.replace(
      "# GLOBAL REQUIREMENTS",
      "# GLOBAL REQUIREMENTS ###",
    )
      .replace(
        "Project:",
        "😀🧭 é e\u0301\n\n~~~\n# MILESTONE M04\n~~~\n\n> # MASTER CONTRACT\n\n|A|B|\n|-|-|\n|Δ|𐐷|\n\nProject:",
      )
      .replace("- [REQ-0001]", "-  [REQ-0001]")
      .replace("asli.", "asli 🧭 e\u0301.")
      .replaceAll("\n", "\r\n");
  const { product } = await compile({
    kind: "txt",
    lang: "EN",
    original: templates.GOLDEN_INPUT_DPIS,
    active,
    confirmed: true,
  });
  expect(product).toBeDefined();
  const files = product!.files;
  const metadata = verifySlices(files);
  expect(dec(files[metadata.sourcePath])).toBe(active);
  expect(metadata.originalSha256).not.toBe(metadata.sourceSha256);
  for (const item of product!.registry.requirements) {
    const { source, output } = item;
    const raw = enc(active).subarray(source.byteStart, source.byteEnd);
    expect(
      files[output.path].subarray(output.byteStart, output.byteEnd),
    ).toEqual(raw);
  }
});

test("Mapped files must exactly partition source bytes plus milestone footers", () => {
  const reject = (edit: (map: ReturnType<typeof read>) => void) => {
    const map = read(historical, mapping);
    edit(map);
    expect(() =>
      verifySlices({ ...historical, [mapping]: json(map) }),
    ).toThrow();
  };
  reject((map) => {
    map.generated[0].byteStart++;
  });
  reject((map) => {
    map.generated[0].byteStart--;
  });
  reject((map) => {
    map.generated[0].byteEnd--;
  });
  reject((map) => {
    map.generated[1] = map.generated[0];
  });
  reject((map) => {
    map.generated.pop();
  });
  reject((map) => {
    map.partitions[2].source.startLine++;
  });
  reject((map) => {
    map.partitions[2].source.startColumn++;
  });
  for (const path of [paths[0], msPath("M00")]) {
    expect(() =>
      verifySlices({
        ...historical,
        [path]: enc(dec(historical[path]) + "extra"),
      }),
    ).toThrow();
  }
  const manifest = read(historical, man);
  manifest.order.reverse();
  expect(() =>
    verifySlices({ ...historical, [man]: json(manifest) }),
  ).toThrow();
  // Swapping both files and destinations would pass a byte-only check.
  const map = read(historical, mapping);
  map.partitions[1].outputs[0].path = paths[1];
  map.partitions[2].outputs[0].path = paths[0];
  expect(() =>
    verifySlices({
      ...historical,
      [mapping]: json(map),
      [paths[0]]: historical[paths[1]],
      [paths[1]]: historical[paths[0]],
    }),
  ).toThrow();
});

test("Traceability verifies both directions against the source declarations", () => {
  const reject = (edit: (data: ReturnType<typeof read>) => void) => {
    const data = read(historical, trace);
    edit(data);
    expect(() =>
      verifySlices({ ...historical, [trace]: json(data) }),
    ).toThrow();
  };
  reject((data) => {
    data.requirements[0].coveredBy = ["AC-9999"];
  });
  reject((data) => {
    data.requirements[0].sectionKey = "PRODUCT PRESERVATION";
  });
  reject((data) => {
    data.acceptanceCriteria[0].milestoneId = "M01";
  });
  reject((data) => {
    data.acceptanceCriteria[0].source.endColumn++;
  });
  reject((data) => {
    data.acceptanceCriteria.push(data.acceptanceCriteria[0]);
  });
  reject((data) => {
    // A forged extra relation with a matching inverse must also fail.
    const req = data.requirements[0],
      ac = data.acceptanceCriteria[0];
    ac.covers.push(req.id);
    req.coveredBy.unshift(ac.id);
  });
});
