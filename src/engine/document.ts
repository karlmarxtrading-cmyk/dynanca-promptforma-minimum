import type { Diagnostic, Lang, Span } from "./schema";

export const MiB = 1024 * 1024;
export const limit = 10 * MiB;
export const enc = (s: string) => new TextEncoder().encode(s);
export const dec = (v: Uint8Array) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(v);

export const messages: Record<string, [string, string]> = {
  "DPIS-001": [
    "Gunakan marker DPIS pada baris pertama.",
    "Put the DPIS marker on the first line.",
  ],
  "DPIS-002": [
    "Konversi versi ke DPIS 1.0.",
    "Convert the version to DPIS 1.0.",
  ],
  "DPIS-003": [
    "Lepas pembungkus kode dan teks di luar struktur.",
    "Remove outer code fences and text outside the structure.",
  ],
  "DPIS-004": [
    "Periksa H1, urutan dan Open Issues.",
    "Check H1 names, order and Open Issues.",
  ],
  "DPIS-005": [
    "Periksa urutan enam H2 milestone.",
    "Check the six milestone H2 headings in order.",
  ],
  "DPIS-006": [
    "Lengkapi bagian wajib. Periksa penggunaan NONE.",
    "Complete required content. Check use of NONE.",
  ],
  "DPIS-007": [
    "Gunakan ID berurutan mulai M00.",
    "Use sequential IDs starting at M00.",
  ],
  "DPIS-008": [
    "Gunakan daftar ID terdahulu yang unik, tanpa siklus.",
    "List unique earlier IDs without cycles.",
  ],
  "DPIS-009": [
    "Periksa format, lokasi dan keunikan REQ.",
    "Check REQ syntax, placement and uniqueness.",
  ],
  "DPIS-010": [
    "Periksa AC unik dan daftar COVERS yang sah.",
    "Check unique ACs and valid COVERS lists.",
  ],
  "DPIS-011": [
    "Periksa REF dan cakupan setiap REQ oleh AC.",
    "Check REF targets and AC coverage for every REQ.",
  ],
  "DPIS-012": [
    "Selesaikan isu terbuka sebelum ekspor.",
    "Resolve open issues before export.",
  ],
  "DPIS-013": [
    "Gunakan MD atau TXT dengan encoding UTF-8.",
    "Use a UTF-8 MD or TXT file.",
  ],
  "DPIS-014": [
    "Batas sumber daya terlampaui. Bagi dokumen menjadi bagian lebih kecil.",
    "Resource limit exceeded. Split the document into smaller parts.",
  ],
  "DPIS-015": [
    "Konteks melebihi target. Pertimbangkan standardisasi ulang.",
    "Context exceeds budget. Consider standardizing again.",
  ],
  "DPIS-016": [
    "Referensi sumber belum diverifikasi. Periksa definisi lintas bagian.",
    "Source reference unverified. Check cross-section definitions.",
  ],
  "COMP-001": [
    "Pemetaan sumber gagal. Ekspor diblokir.",
    "Source mapping failed. Export blocked.",
  ],
  "COMP-002": [
    "Integritas paket gagal. Ekspor diblokir.",
    "Package integrity failed. Export blocked.",
  ],
  "COMP-003": [
    "Kompilasi gagal. Sumber tetap tersedia.",
    "Compilation failed. Your source remains available.",
  ],
  "COMP-004": [
    "Pilih lokasi lain dan periksa izin, ruang serta kunci berkas.",
    "Choose another location and check permissions, space and file locks.",
  ],
};
export function diagnostic(
  n: number,
  section = "DPIS",
  sourceRange?: Span,
  expected = "",
  actual = "",
): Diagnostic {
  const code =
    (n > 16 ? "COMP-" : "DPIS-") + String(n > 16 ? n - 16 : n).padStart(3, "0");
  return {
    code,
    messageKey: code,
    severity: [12, 17, 18].includes(n)
      ? "BLOCKER"
      : [15, 16].includes(n)
        ? "WARNING"
        : "ERROR",
    section: section.slice(0, 80),
    sourceRange,
    expected,
    actual: actual.slice(0, 80),
  };
}
export function ensure(ok: unknown, code = 18): asserts ok {
  if (!ok) throw diagnostic(code);
}
export function describe(d: Diagnostic, lang: Lang) {
  const s = d.sourceRange;
  return [
    d.code,
    s && s.startLine + ":" + s.startColumn,
    d.section,
    messages[d.code]?.[lang === "ID" ? 0 : 1],
    d.expected && (lang === "ID" ? "Diharapkan " : "Expected ") + d.expected,
    d.actual && (lang === "ID" ? "Ditemukan " : "Found ") + d.actual,
  ]
    .filter(Boolean)
    .join(" | ");
}
