import fs from "node:fs";
import { expect, test } from "vitest";
import { plan } from "../src/engine/plan";

function checked(source: string) {
  const result = plan(source);
  const parts = new Map([["global", [...result.global]]]);
  for (const m of result.milestones) {
    expect(m.id).toMatch(/^M\d+$/);
    expect(parts.has(m.id)).toBe(false);
    expect(m.parts.join("").trim()).toBeTruthy();
    expect(m.title).toBeTruthy();
    for (const dep of m.dependencies) expect(parts.has(dep)).toBe(true);
    parts.set(m.id, [...m.parts]);
  }
  let offset = 0;
  for (const { start, end, owner } of result.ranges) {
    expect(start).toBe(offset);
    expect(parts.get(owner)?.shift()).toBe(source.slice(start, end));
    offset = end;
  }
  expect(offset).toBe(source.length);
  expect(Array.from(parts.values()).flat()).toEqual([]);
  return result;
}

test("Valid DPIS and drafts with open issues retain scope, IDs and actual dependencies", () => {
  const source = fs.readFileSync(
    "contracts/templates/GOLDEN_INPUT_DPIS.md",
    "utf8",
  );
  for (const input of [
    source,
    source
      .replace("NONE", "Lokasi belum diketahui")
      .replace("Project:", "~~~\n# MILESTONE M05\n~~~\nProject:"),
  ]) {
    const { milestones, global } = checked(input);
    expect(milestones.map((m) => [m.id, m.dependencies])).toEqual([
      ["M00", []],
      ["M01", ["M00"]],
    ]);
    expect(milestones[0].title).toMatch(/^Mengidentifikasi/);
    expect(milestones[1].parts.join("")).toContain("README_REVISED.md");
    expect(global.join("")).toContain("# ABSOLUTE STOP CONDITION");
    expect(global.join("")).not.toContain("## Objective");
  }
});

test("Prose preserves literals, groups related work and sequences distinct tasks", () => {
  const { milestones, global } = checked(
    "\uFEFFJangan ubah C:\\data. Buat tabel produk. Tambahkan kolom \x60harga; lalu pajak\x60. Kemudian buat API untuk produk. Tampilkan dashboard yang membaca API. Jangan lakukan deployment.",
  );
  expect(milestones.map((m) => m.dependencies)).toEqual([[], ["M00"], ["M01"]]);
  expect(milestones[0].parts.join("")).toContain("\x60harga; lalu pajak\x60");
  expect(global.join("")).toContain("Jangan lakukan deployment.");
});

test("Unknown, forward and cyclic dependencies never produce an unusable execution order", () => {
  const result = checked(
    "# Milestone M05: halaman\nDepends on M09\n# Milestone M09: API\nDepends on M05, M17",
  );
  expect(result.milestones.map((m) => m.id)).toEqual(["M09", "M05"]);
  expect(result.issues?.join(" ")).toContain("M17");
  expect(result.issues?.join(" ")).toContain("M05");
});

test("Headings, tables and code are not independent tasks", () => {
  const text =
    "## Tujuan\r\nHasil konsisten.\r\n## Instruksi\r\nUbah tampilan.\r\n| A | B |\r\n|---|---|\r\n| deploy | test |\r\n~~~js\r\n# MILESTONE M09\r\n~~~\r\n# Larangan\r\nJangan hapus data.";
  const result = checked(text);
  expect(result.milestones).toHaveLength(1);
  expect(result.milestones[0].parts.join("")).toContain("| deploy | test |");
  expect(result.global.join("")).toContain("Jangan hapus data.");
});

test("Plain lists, ordered transitions and a single brief request", () => {
  expect(checked("Perbaiki salah ketik.").milestones).toHaveLength(1);
  expect(
    checked(
      "1. Collect sales\n2. Then clean values\n3. Finally calculate revenue",
    ).milestones.map((m) => m.dependencies),
  ).toEqual([[], ["M00"], ["M01"]]);
  expect(checked("Buat halaman, lalu tulis panduan.").milestones).toHaveLength(
    2,
  );
});

test("Headingless mixed-language context and forward data flow with CR separators", () => {
  const { global, milestones } = checked(
    "Saya ingin sistem pemesanan.\rBuat dashboard yang menggunakan API.\rBuild API /orders.\rJangan ubah kontrak.",
  );
  expect(milestones.map((m) => m.dependencies)).toEqual([[], ["M00"]]);
  expect(milestones[0].title).toContain("API /orders");
  expect(global.join("")).toContain("Saya ingin");
});

test("Associates small refinements with their object and separates coordinated tasks", () => {
  const { milestones, global } = checked(
    "# Katalog\nJangan ubah harga.\nBuat tabel dan buat API dan bangun dashboard.",
  );
  expect(milestones.map((m) => m.dependencies)).toEqual([[], ["M00"], ["M01"]]);
  expect(global.join("")).toContain("Jangan ubah harga.");
  expect(
    checked("Buat logo. Ubah warna. Tambahkan border.").milestones,
  ).toHaveLength(1);
});

test("Long prose keeps repeated related instructions together and preserves the full input", () => {
  const text =
    "Jangan hapus versi sebelumnya. " +
    "Buat rangkuman transaksi. ".repeat(5000) +
    "Kemudian kirim ke tim.";
  const { milestones } = checked(text);
  expect(milestones).toHaveLength(2);
  expect(milestones[1].dependencies).toEqual(["M00"]);
});
