import type { Input } from "./compile";
import { reviewNotes } from "./notes";
import { plan, type Plan } from "./plan";
import { dec, enc, hash, limit, msPath, type Files, type Lang } from "./schema";
import { archive, extract, json, man } from "./verify";

export interface Briefing {
  lang: Lang;
  zip: Uint8Array;
  txt: Uint8Array;
  milestones: Omit<Plan["milestones"][number], "parts">[];
  noteCount: number;
}

// Every source span must be emitted, in full and exactly once. Reconstruct
// from the assigned parts, including repeated instructions and whitespace.
export function checkPlan(text: string, p: Plan) {
  const groups = new Map([["global", { parts: p.global, index: 0 }]]);
  if (!p.milestones.length) throw Error("COMP-001");
  for (const { id, parts, dependencies } of p.milestones) {
    if (
      !/^M\d+$/.test(id) ||
      groups.has(id) ||
      !parts.some((s) => s.trim()) ||
      dependencies.some((d) => d === "global" || !groups.has(d))
    )
      throw Error("COMP-001");
    groups.set(id, { parts, index: 0 });
  }
  let offset = 0;
  for (const { start, end, owner } of p.ranges) {
    const group = groups.get(owner);
    if (
      !group ||
      offset !== start ||
      end <= start ||
      end > text.length ||
      group.parts[group.index++] !== text.slice(start, end) ||
      /[\uDC00-\uDFFF]/.test(text.charAt(start))
    )
      throw Error("COMP-001");
    offset = end;
  }
  if (
    offset !== text.length ||
    [...groups.values()].some((g) => g.index !== g.parts.length)
  )
    throw Error("COMP-001");
}

export async function compileBriefing(
  input: Input,
  progress: (stage: string) => void = () => {},
): Promise<Briefing> {
  progress("parse");
  let text: string;
  try {
    text =
      input.active ??
      (typeof input.original === "string"
        ? input.original
        : dec(input.original));
  } catch {
    throw Error("ENCODING");
  }
  if (!text.trim()) throw Error("EMPTY");
  if (text.length > limit) throw Error("LIMIT");
  const bytes = enc(text);
  if (bytes.length > limit) throw Error("LIMIT");
  if (dec(bytes) !== text) throw Error("ENCODING");
  const p = plan(text);
  progress("map");
  checkPlan(text, p);
  const { lang } = input;
  const t = (id: string, en: string) => (lang === "ID" ? id : en);
  const notes = reviewNotes(text, p, lang);
  const noteBlock = (owner: string) => {
    const entries = notes.get(owner);
    return entries
      ? "\n\n## " +
          t("Periksa saat diperlukan", "Check when relevant") +
          "\n\n" +
          [...entries].map((n) => "- " + n).join("\n")
      : "";
  };
  const sourcePath =
    "SOURCE/ORIGINAL_PROMPT." + (input.kind === "txt" ? "txt" : "md");
  const sourceSha256 = await hash(bytes);
  const files: Files = { [sourcePath]: bytes };
  const milestones = p.milestones.map(({ id, title, dependencies }) => ({
    id,
    title,
    dependencies,
  }));
  const order = milestones.map((m) => m.id);
  const rules = "GLOBAL_INSTRUCTIONS.md";
  const execution =
    [
      t(
        "Gunakan PAKET_PENGARAHAN.zip yang menyertai prompt ini. Cocokkan sourceSha256 di MANIFEST.json dengan nilai berikut.",
        "Use the accompanying PAKET_PENGARAHAN.zip. Match sourceSha256 in MANIFEST.json to the value below.",
      ),
      "sourceSha256 = " + sourceSha256,
      "",
      t(
        "Baca GLOBAL_INSTRUCTIONS.md. Jalankan berkas di MILESTONE_PROMPTS/ dalam urutan berikut dan penuhi prasyarat masing-masing.",
        "Read GLOBAL_INSTRUCTIONS.md. Execute the files in MILESTONE_PROMPTS/ in this order, respecting their prerequisites.",
      ),
      order.map((id) => id + ".md").join(" → "),
      "",
      t(
        "Ikuti tujuan, batasan, hasil, dan kriteria penerimaan dalam sumber asli (" +
          sourcePath +
          "). Jika pembagian ini berbeda dari sumber, ikuti sumber. Tangani informasi yang belum jelas pada tahap yang memerlukannya tanpa mengarang keputusan. Paket ini tidak memperluas lingkup atau memberi izin baru.",
        "Follow the goals, constraints, deliverables and acceptance criteria in the original source (" +
          sourcePath +
          "). The source takes precedence over this breakdown. Resolve uncertainties when needed without inventing decisions. This package grants no additional scope or permissions.",
      ),
    ].join("\n") + "\n";
  files["EXECUTION_PROMPT.txt"] = enc(execution);
  files[man] = json({ sourcePath, sourceSha256, order, milestones });
  files["START_HERE.md"] = enc(
    [
      "# DYNANCA PromptForma",
      t(
        "Berikan EXECUTION_PROMPT.txt kepada agen beserta paket ini.",
        "Give EXECUTION_PROMPT.txt to the agent along with this package.",
      ),
      "[" +
        rules +
        "](" +
        rules +
        ") · [" +
        sourcePath +
        "](" +
        sourcePath +
        ")",
      order.map((id) => "- [" + id + "](" + msPath(id) + ")").join("\n"),
    ].join("\n\n") + "\n",
  );
  files[rules] = enc(
    "# " +
      t("Pengarahan global", "Global instructions") +
      "\n\n" +
      t("Acuan utama", "Source of truth") +
      " · [" +
      sourcePath +
      "](" +
      sourcePath +
      ")\n\n" +
      t(
        "Ikuti batasan sumber di setiap tahap. Jika ada informasi yang kurang atau bertentangan, periksa konteks asli dan minta klarifikasi hanya bila diperlukan untuk melanjutkan sesuai kewenangan.",
        "Apply the source constraints throughout. For missing or conflicting information, check the original context and seek clarification only when needed to proceed within your authority.",
      ) +
      noteBlock("global") +
      "\n\n" +
      p.global.join("\n\n") +
      "\n",
  );
  for (const { id, dependencies, parts } of p.milestones) {
    const deps = dependencies.length
      ? "\n\n" +
        t("Prasyarat", "Prerequisites") +
        " · " +
        dependencies.map((d) => "[" + d + "](" + d + ".md)").join(", ")
      : "";
    files[msPath(id)] = enc(
      "# " +
        id +
        "\n\n" +
        t("Ikuti", "Follow") +
        " [" +
        rules +
        "](../" +
        rules +
        ")" +
        deps +
        noteBlock(id) +
        "\n\n" +
        t(
          "Kerjakan sesuai pengarahan berikut.",
          "Carry out the following instructions.",
        ) +
        "\n\n" +
        parts.join("\n\n") +
        "\n",
    );
  }
  progress("zip");
  try {
    const zip = archive(files);
    progress("verify");
    // Reopen, verify names, CRCs and every byte before exposing either download.
    const unpacked = extract(zip, files);
    return {
      lang,
      zip,
      txt: unpacked["EXECUTION_PROMPT.txt"],
      milestones,
      noteCount: [...notes.values()].reduce((n, group) => n + group.size, 0),
    };
  } catch (e) {
    if ((e as { code?: string }).code === "DPIS-014")
      throw Error("PACKAGE_LIMIT");
    throw Error("COMP-002");
  }
}
