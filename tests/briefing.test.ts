import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { expect, test } from "vitest";
import { compileBriefing, checkPlan } from "../src/engine/briefing";
import { plan } from "../src/engine/plan";
import { dec, enc, hash, limit, msPath } from "../src/engine/schema";

const base = { lang: "ID", kind: "paste" } as const;
test("Unheaded tasks after rules, action headings and conditional prohibitions", async () => {
  const condition = "Jika izin belum ada, jangan deploy dan buat rilis.";
  const { prompts, global } = await open(
    "Aturan:\nJangan hapus data.\nBuat tabel buku.\n## Buat API buku\n## Kemudian bangun dashboard\n" +
      condition,
  );
  expect(prompts).toHaveLength(3);
  expect(prompts[0]).toContain("Buat tabel buku.");
  expect(prompts[1]).toContain("## Buat API buku");
  expect(prompts[2]).toContain(condition);
  expect(global).toContain("Jangan hapus data.");
});

test("Incompatible choices and numeric settings point to the actual source lines", async () => {
  const { global, prompts } = await open(
    "Buat aplikasi.\nWarna: biru\nWarna: merah\nPort=8181\nPort=9000",
  );
  expect([global, ...prompts].join("")).toContain(
    "pertentangan di baris 2 / 3",
  );
  expect([global, ...prompts].join("")).toContain(
    "pertentangan di baris 4 / 5",
  );
});
async function open(
  original: string,
  kind: "txt" | "md" | "paste" = "paste",
  lang: "ID" | "EN" = "ID",
) {
  const stages: string[] = [];
  const result = await compileBriefing(
    { original: enc(original), lang, kind },
    (s) => stages.push(s),
  );
  expect(stages).toEqual(["parse", "map", "zip", "verify"]);
  const files = unzipSync(result.zip);
  const manifest = JSON.parse(dec(files["MANIFEST.json"]));
  const order = result.milestones.map((m) => m.id);
  expect(manifest.order).toEqual(order);
  expect(manifest.milestones).toEqual(result.milestones);
  expect(manifest.sourcePath).toBe(
    "SOURCE/ORIGINAL_PROMPT." + (kind === "txt" ? "txt" : "md"),
  );
  expect(dec(files[manifest.sourcePath])).toBe(original);
  expect(manifest.sourceSha256).toBe(await hash(enc(original)));
  const txt = dec(result.txt);
  expect(files["EXECUTION_PROMPT.txt"]).toEqual(result.txt);
  expect(txt).toContain(manifest.sourceSha256);
  expect(txt).toContain("PAKET_PENGARAHAN.zip");
  expect(txt).toContain("START_HERE.md");
  expect(txt).toContain(manifest.packageId);
  expect(dec(files["START_HERE.md"])).toContain(
    order.map((id) => id + ".md").join(" → "),
  );
  expect(txt).not.toMatch(/MASTER\.md|DPIS|PROJECT_MEMORY|deploy|PRD/);
  expect(Object.keys(files)).toHaveLength(9 + order.length);
  expect(manifest.files).toEqual(
    Object.keys(files)
      .sort()
      .map((path) => ({ path, size: files[path].length })),
  );
  const prompts = order.map((id) => dec(files[msPath(id)]));
  expect(prompts.every((s) => s.includes("../GLOBAL_INSTRUCTIONS.md"))).toBe(
    true,
  );
  const global = dec(files["GLOBAL_INSTRUCTIONS.md"]);
  return { prompts, global, txt, result };
}

test("No title, metadata or PRD and no invented deliverables", async () => {
  const source = "Ubah label tombol menjadi “Bayar”";
  const { global, prompts, txt } = await open(source);
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain(source);
  expect([global, ...prompts, txt].join("\n")).not.toMatch(
    /pengujian|audit|dokumentasi|deployment|repository|lokasi proyek|evidence|checkpoint/i,
  );
});

test("Long mixed prose retains the requested tasks, constraints and literals in actual guidance", async () => {
  const constraint =
    "Jangan hapus C:\\Data\\lama.csv atau ubah \x60MAX=42\x60.";
  const detail = "Nilai 1.25 dan 💡 merujuk https://example.org/x?v=2. ";
  const source =
    constraint +
    " Buat tabel produk. " +
    detail.repeat(2500) +
    "Kemudian buat API /produk. Finally build a dashboard using the API.";
  const { prompts, result, global } = await open(source);
  expect(result.milestones.map((m) => m.dependencies)).toEqual([
    [],
    ["M00"],
    ["M01"],
  ]);
  expect(global).toContain(constraint);
  expect(prompts.join("")).not.toContain("MAX=42");
  expect(prompts[0]).toContain(detail.repeat(2500));
  expect(prompts[1]).toContain("Kemudian buat API /produk.");
  expect(prompts[2]).toContain("Finally build a dashboard using the API.");
});

test("UTF-8 BOM and CRLF, Markdown, tables, code and repeated text survive both source and prompts", async () => {
  const source =
    "\ufeffBuat laporan.\r\n| A | B |\r\n|---|---|\r\n| 9 | 🪷 |\r\n~~~txt\r\n# MILESTONE M25\r\nDo not deploy\r\n~~~\r\nCatatan.\r\nCatatan.";
  const { prompts, txt } = await open(source, "txt", "EN");
  expect(prompts).toHaveLength(1);
  expect(prompts[0]).toContain("| 9 | 🪷 |\r\n~~~txt\r\n# MILESTONE M25");
  expect(prompts[0]).toContain("Catatan.\r\nCatatan.");
  expect(txt).toContain("no additional scope or permissions");
});

test("Unknown and conflicting facts get non-blocking source references", async () => {
  const source =
    "Buat laporan.\nNama penerima belum ditentukan.\nGunakan Redis.\nJangan gunakan Redis.\nBatas 20 MB.\nBatas 10 MB.";
  const { prompts, global, result } = await open(source);
  const written = [global, ...prompts].join("\n");
  expect(written).toContain("Belum jelas di baris 2");
  expect(written).toContain("pertentangan di baris 3 / 4");
  expect(written).toContain("pertentangan di baris 5 / 6");
  for (const line of source.split("\n")) expect(written).toContain(line);
  expect(result.noteCount).toBeGreaterThanOrEqual(3);
});

test.each([
  "templates/GOLDEN_INPUT_DPIS",
  "INVALID_DUPLICATE",
  "INVALID_SECTION",
])("Structured input %s remains usable without repair", async (name) => {
  const source = readFileSync("contracts/" + name + ".md", "utf8");
  const { prompts, global, result } = await open(source, "md");
  const written = [global, ...prompts].join("\n");
  for (const line of source.split(/\r?\n/).filter((s) => s.trim()))
    expect(written).toContain(line);
  if (name.startsWith("templates")) {
    expect(result.milestones.map((m) => m.id)).toEqual(["M00", "M01"]);
    expect(prompts[1]).toContain("[M00](M00.md)");
    expect(prompts[1]).toContain("[AC-0002]");
    expect(global).toContain("Jangan melakukan deployment publik.");
  }
});

test("The edited text is authoritative and the previously deleted text stays private", async () => {
  const { zip } = await compileBriefing({
    ...base,
    original: "Discard this!",
    active: "Tulis ringkasan.",
  });
  const files = unzipSync(zip);
  expect(dec(files["SOURCE/ORIGINAL_PROMPT.md"])).toBe("Tulis ringkasan.");
  for (const file of Object.values(files))
    expect(dec(file)).not.toContain("Discard this!");
});

test("Reject empty input, invalid encoding or over-limit bytes and never report a partial plan", async () => {
  for (const [original, error] of [
    ["\ufeff \t \n", "EMPTY"],
    [new Uint8Array([0xff]), "ENCODING"],
    ["é".repeat(limit / 2 + 1), "LIMIT"],
  ] as const)
    await expect(compileBriefing({ ...base, original })).rejects.toThrow(error);
  const source = "Buat API. Kemudian buat dashboard.";
  const p = plan(source);
  p.milestones[0].parts[0] = "Substituted text.";
  expect(() => checkPlan(source, p)).toThrow("COMP-001");
});
