import { expect, test } from "vitest";
import { parse } from "../src/engine/parser";
import { compile, repair } from "../src/engine/compile";
import templates from "../src/templates.json";

const base = templates.GOLDEN_INPUT_DPIS.replaceAll(
  "README_REVISED.md",
  "report",
);
const input = (s: string) => base.replace("Project:", s + "\n\nProject:");
const hidden = (d: string) =>
  parse(d).then((r) => r.diagnostics.filter((x) => x.code === "DPIS-012"));

test.each([
  "Port harus 8080. Port harus 9090. Lihat `spec`.",
  "The sole vendor is Polaris. The sole vendor is Sirius.",
  "Wajib menggunakan hanya vendor Cakra. Wajib menggunakan hanya vendor Timur.",
  "Timeout must be 2.5 s. Timeout must be 2.6 s.",
  "Wajib hanya VENDOR-X. Wajib hanya VENDOR-Y.",
  "Only VENDOR-X is mandatory. Only VENDOR-Y is mandatory.",
  "Vendor wajib ALFA. Vendor harus BETA.",
  "Wajib menggunakan vendor Merah. Dilarang menggunakan vendor Merah.",
  "Only vendor X is mandatory. Must not use vendor X.",
  "Wajib hanya vendor X. Dilarang menggunakan vendor X.",
  "Must use vendor A exclusively. Must use vendor B only.",
  "Use only vendor ALPHA. Use only vendor BETA.",
  "Vendor Sunrise must be used exclusively. Only vendor Sunset is allowed.",
  "Login wajib. Login dilarang.",
  "Login is required. Login is forbidden.",
  "Harus aktifkan notifikasi. Jangan aktifkan notifikasi.",
  "The server must save receipts. The server must not save receipts.",
  "Must enable archive. Must disable archive.",
  "Seluruh pesanan wajib disetujui otomatis. Seluruh pesanan wajib ditolak otomatis.",
  "All orders must be automatically accepted. All orders must be automatically rejected.",
  "Port harus 8080. Port harus 9090.",
  "Batas unggahan wajib 8 MiB. Batas unggahan wajib 2 MiB.",
  "Database must be SQLite. Database must be MySQL.",
  "- [REQ-0190] Gunakan hanya vendor Mulia.\n- [REQ-0191] Gunakan hanya vendor Berkah.",
  "**Only vendor A is mandatory.**\n**Only vendor B is mandatory.**",
])("blocks undeclared conflict %s", async (text) => {
  const r = await compile({ original: input(text), kind: "md", lang: "ID" });
  expect(r.product).toBeUndefined();
  expect(
    r.diagnostics.some(
      (x) => x.code === "DPIS-012" && x.severity === "BLOCKER",
    ),
  ).toBe(true);
  expect(r.issues).toContain("↔");
});

test.each([
  "Only vendor ALFA is mandatory. Only vendor alfa is mandatory.",
  "Wajib hanya vendor X. Wajib hanya vendor X.",
  "Use only vendor A. Only color blue is mandatory.",
  "Keputusan lama mewajibkan login. Revisi pemilik menggantinya dengan akses publik tanpa login.",
  "If paid, use only vendor A. If free, use only vendor B.",
  "Login wajib untuk admin. Login dilarang untuk pelanggan.",
  "Wajib gunakan ALFA jika perlu. Dilarang gunakan ALFA jika tidak perlu.",
  "Port harus 0080. Port harus 80.",
  "Port harus 80. Timeout harus 25.",
  "Batas unggahan wajib 8 MiB. Khusus PDF batas unggahan wajib 2 MiB.",
  "Wajib gunakan A. Wajib gunakan B.",
  "Wajib menggunakan vendor Merah. Wajib menggunakan vendor Biru.",
  "Must use vendor Alpha. Must use vendor Beta.",
  "Dilarang menggunakan vendor X. Wajib hanya vendor Y.",
  "Vendor ALFA atau BETA wajib dipilih.",
  "“Only vendor A is allowed.” “Only vendor B is allowed.”",
  "Contoh: Wajib hanya vendor Merah. Wajib hanya vendor Biru.",
  "> Wajib hanya vendor Merah. Wajib hanya vendor Biru.",
  "~~~txt\nLogin wajib. Login dilarang.\n~~~",
  "`Login wajib. Login dilarang.`",
  "### Examples\nLogin wajib. Login dilarang.",
  "Harus aktifkan notifikasi? Jangan aktifkan notifikasi.",
  "The server must save receipts. The client must not save receipts.",
])("does not invent conflict %s", async (text) => {
  expect(await hidden(input(text))).toHaveLength(0);
});

test("UTF-8 offsets and source protection in a bilingual repair prompt", async () => {
  const doc = (
    "\ufeff" + input("🧩\nWajib hanya vendor PrivA.\nWajib hanya vendor PrivB.")
  ).replaceAll("\n", "\r\n");
  const r = await parse(doc);
  const d = r.diagnostics.find((x) => x.code === "DPIS-012")!;
  const loc = d.sourceRange!;
  expect(Buffer.from(doc).subarray(loc.byteStart, loc.byteEnd).toString()).toBe(
    "Wajib hanya vendor PrivB",
  );
  const sourceLines = doc.split("\n");
  const at = sourceLines.findIndex((s) => s.includes("PrivA")) + 1;
  expect(d.actual).toContain(at + ":1 ↔ " + (at + 1) + ":1");
  for (const lang of ["ID", "EN"] as const) {
    const t = repair([d], lang);
    expect(t).toContain("DPIS-012");
    expect(t).not.toContain("PrivA");
    expect(t).not.toContain("PrivB");
  }
});
test("global and local scope, explicit issue and clearing only the declaration", async () => {
  const first = base.replace(
    "## Execution Instructions",
    "## Execution Instructions\n\nPort harus 1000.\n",
  );
  const both = first.replace(
    "# MILESTONE M01",
    "# MILESTONE M01\n\nPort harus 2000.",
  );
  expect(await hidden(both)).toHaveLength(0);
  expect(
    await hidden(first.replace("Project:", "Port harus 2000.\nProject:")),
  ).toHaveLength(1);
  const g = input(
    "Only vendor Silver is mandatory. Only vendor Gold is mandatory.",
  );
  const declared = g.replace(
    "Open Issues\nNONE",
    "Open Issues\n- Silver / Gold?",
  );
  expect((await parse(declared)).issues).toBe("- Silver / Gold?");
  expect(await hidden(declared)).toHaveLength(1);
  const prefixed = declared
    .replaceAll("vendor Silver", "VENDOR-Silver")
    .replaceAll("vendor Gold", "VENDOR-Gold")
    .replace("Silver / Gold?", "VENDOR-Silver / VENDOR-Gold?");
  expect(await hidden(prefixed)).toHaveLength(1);
  const partial = declared.replace("Silver / Gold?", "Login?");
  expect((await parse(partial)).issues).toBe("- Login?");
  expect(await hidden(partial)).toHaveLength(2);
  expect(await hidden(g)).toHaveLength(1);
  const fixed = g.replace(" Only vendor Gold is mandatory.", "");
  expect(
    (await compile({ original: fixed, lang: "EN", kind: "md" })).product,
  ).toBeDefined();
});
