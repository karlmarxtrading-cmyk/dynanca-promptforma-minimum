import templates from "../templates.json";
import { enc } from "./document";
import type { Lang } from "./schema";

export const readPlan = "VALIDATION/READ_PLAN.json";
export const sessionPolicy = {
  directory: ".promptforma/<packageId>/",
  immutableSeed: "PROJECT_MEMORY/",
  private: true,
  conflicts:
    "keep both revisions, reconcile from evidence under exclusive lock",
  onMismatch:
    "stop, verify original pair then reconcile external records without overwriting",
  recovery:
    "restore last valid snapshot, recheck hashes and dependent results before reuse",
  outsideExportAndPublic: true,
  atomic: true,
  revision: 0,
  preservePrevious: true,
  compareRevisionBeforeWrite: true,
  fields: [
    "workspace",
    "version",
    "packageId",
    "step",
    "sourceSha256",
    "revision",
    "implementation",
    "prerequisites",
    "acceptance",
    "facts",
    "evidencePath",
    "evidenceSha256",
    "decisions",
    "time",
    "blockers",
    "next",
    "status",
  ],
};
export const versions = {
  packageVersion: "3.0",
  compilerVersion: "3.0.0",
  templateVersion: "3.0",
} as const;
export async function identity(
  mode: "HEAVY" | "LIGHT",
  config: object,
  sourceSha256: string,
  originalSha256: string,
) {
  const basis = JSON.stringify([
    versions.packageVersion,
    versions.compilerVersion,
    versions.templateVersion,
    mode,
    Object.entries(config).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    sourceSha256,
    originalSha256,
  ]);
  const bytes = await crypto.subtle.digest("SHA-256", enc(basis));
  return Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export function handoff(
  lang: Lang,
  mode: "HEAVY" | "LIGHT",
  source: string,
  id: string,
) {
  if (mode === "HEAVY")
    return templates[
      ("GENERATED_EXECUTION_PROMPT_" + lang) as
        "GENERATED_EXECUTION_PROMPT_ID" | "GENERATED_EXECUTION_PROMPT_EN"
    ]
      .replace("{sourceSha256}", source)
      .replace("{packageId}", id);
  const t = (a: string, b: string) => (lang === "ID" ? a : b);
  return (
    "PAKET_PENGARAHAN.zip · " +
    mode +
    "\nsourceSha256 = " +
    source +
    "\npackageId = " +
    id +
    "\n" +
    t(
      "Ekstrak aman terpisah. Verifikasi MANIFEST.json, ID, TXT dan SOURCE/SHA256SUMS. Jika gagal minta berkas asli. Ikuti START_HERE.md. Tidak ada izin tambahan.",
      "Extract safely apart. Verify MANIFEST.json, IDs, TXT and SOURCE/SHA256SUMS. On mismatch request originals. Follow START_HERE.md. Grants no additional scope or permissions.",
    ) +
    "\n"
  );
}
export function procedure(lang: Lang) {
  return lang === "ID"
    ? "Salin PROJECT_MEMORY sekali ke .promptforma/<packageId>/ privat di workspace di luar paket dan public. Pertahankan progres. Pilih tahap siap pertama sesuai urutan seed. Cek revisi dan hash bukti prasyarat. Pulihkan catatan rusak dari bukti. Buka ulang hanya dampak dan turunannya. Jika terhambat, lanjutkan cabang bebas. PASS perlu bukti. Kunci dan simpan atomik sesuai kolom seed bila revisi sama, naikkan revisi dan simpan cadangan sah."
    : "Copy PROJECT_MEMORY once to private workspace .promptforma/<packageId>/ outside package and public. Preserve progress. Take first ready step in seed order. Verify prerequisite revisions and proof hashes. Recover corrupt state from proof. Reopen only affected work and descendants. Continue independent branches if blocked. PASS requires proof. Lock and save seed fields atomically on matching revision, increment and keep last valid copy.";
}

export const footerText = (lang: Lang, id: string) =>
  lang === "ID"
    ? "Prosedur · Uji AC. Baca CONTEXT/REF_" + id + ".md jika ada."
    : "Procedure · Test ACs. Read CONTEXT/REF_" + id + ".md if present.";
