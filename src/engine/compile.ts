import { countTokens } from "gpt-tokenizer/encoding/cl100k_base";
import { diffLines } from "diff";
import templates from "../templates.json";
import { ingest, parse } from "./parser";
import {
  budgetSchema,
  dec,
  describe,
  diagnostic,
  enc,
  ensure,
  hash,
  initialSchema,
  graphSchema,
  manifestSchema,
  mapSchema,
  msPath,
  names,
  paths,
  same,
  tokenizer,
  traceSchema,
  type Diagnostic,
  type Files,
  type IR,
  type Lang,
  type Span,
} from "./schema";
import {
  archive,
  budget,
  checksums,
  graph,
  json,
  man,
  mapping,
  memory,
  report,
  status,
  sums,
  trace,
  verify,
} from "./verify";

export type Input = {
  original: string | Uint8Array;
  active?: string;
  kind: "md" | "txt" | "paste";
  lang: Lang;
  target?: number;
  confirmed?: boolean;
};
const index = (p: IR | undefined, src: Uint8Array) =>
  new Map(
    p?.requirements.map((r) => [
      r.id,
      dec(src.subarray(r.source.byteStart, r.source.byteEnd)),
    ]),
  );
export async function diffSource(before: string, after: string) {
  const a = ingest(before, "md"),
    b = ingest(after, "md");
  const x = index((await parse(before)).project, a.data),
    y = index((await parse(after)).project, b.data);
  const changed = [...new Set([...x.keys(), ...y.keys()])].filter(
    (id) => x.get(id) !== y.get(id),
  );
  const parts = diffLines(before, after, { maxEditLength: 2500 }) ?? [
    { value: before, removed: true, added: false },
    { value: after, removed: false, added: true },
  ];
  return {
    changed,
    parts: parts
      .filter((p) => p.added || p.removed)
      .map((p) => ({ type: p.added ? "+" : "-", text: p.value })),
  };
}
export { repair } from "./repair";
export const estimate = (s: string) =>
  countTokens(s, { disallowedSpecial: new Set() });
export type Product = Awaited<ReturnType<typeof build>>;
export async function compile(
  input: Input,
  progress = (s: string) => {},
): Promise<{ diagnostics: Diagnostic[]; issues: string; product?: Product }> {
  try {
    progress("parse");
    const orig = ingest(input.original, input.kind),
      originalSha = await hash(orig.data);
    const active = input.active ?? orig.text;
    const r = await parse(active, input.kind);
    if (!r.project || !r.prefix)
      return { diagnostics: r.diagnostics, issues: r.issues };
    const edits =
      active !== orig.text ? await diffSource(orig.text, active) : null;
    if (edits && !input.confirmed)
      throw diagnostic(6, "EDIT_LOG", undefined, "✓");
    progress("map");
    const product = await build(
      input,
      orig.data,
      originalSha,
      enc(active),
      r.project,
      r.prefix,
      edits,
      progress,
    );
    return { diagnostics: r.project.diagnostics, issues: "", product };
  } catch (e) {
    const d = e as Diagnostic;
    return { issues: "", diagnostics: [d.messageKey ? d : diagnostic(19)] };
  }
}
async function build(
  input: Input,
  orig: Uint8Array,
  originalSha256: string,
  src: Uint8Array,
  p: IR,
  prefix: Span,
  edits: Awaited<ReturnType<typeof diffSource>> | null,
  progress: (s: string) => void,
) {
  const files: Files = {},
    lang = input.lang,
    t = (a: string, b: string) => (lang === "ID" ? a : b);
  const config = { kind: input.kind, lang, target: input.target ?? null };
  const {
      milestones,
      globalSections,
      requirements,
      acceptanceCriteria,
      sourceSha256,
      diagnostics,
    } = p,
    order = milestones.map((m) => m.id);
  const originalPath =
      "SOURCE/ORIGINAL_PROMPT." + (input.kind === "txt" ? "txt" : "md"),
    sourcePath = edits ? "SOURCE/COMPILED_INPUT.md" : originalPath;
  files[originalPath] = orig;
  if (edits) {
    files[sourcePath] = src;
    files[report + "EDIT_LOG.json"] = json({
      originalSha256,
      sourceSha256,
      confirmed: input.confirmed,
      changed: edits.changed,
      diff: edits.parts.map((d) => ({
        type: d.type,
        bytes: enc(d.text).length,
        lines: d.text.split(/\r\n?|\n/).length,
      })),
    });
  }
  const links: string[] = [];
  const link = (path: string, up = false) => {
    links.push(path);
    return "[" + path.split("/").pop() + "](" + (up ? "../" : "") + path + ")";
  };
  const destinations = new Map<string, { path: string; base: number }>();
  const generated: { path: string; byteStart: number; byteEnd: number }[] = [];
  const partitions: {
    classification: "STRUCTURAL_ONLY" | "EMITTED";
    source: Span;
    outputs: typeof generated;
  }[] = [{ source: prefix, classification: "STRUCTURAL_ONLY", outputs: [] }];
  function emit(source: Span, path: string, footer = "") {
    const slice = src.subarray(source.byteStart, source.byteEnd);
    if (footer) {
      const tail = enc("\n\n---\n\n" + footer + "\n");
      const result = new Uint8Array(slice.length + tail.length);
      result.set(slice);
      result.set(tail, slice.length);
      files[path] = result;
      generated.push({ path, byteStart: slice.length, byteEnd: result.length });
    } else files[path] = slice;
    partitions.push({
      source,
      classification: "EMITTED",
      outputs: [{ path, byteStart: 0, byteEnd: slice.length }],
    });
    destinations.set(path, { path, base: source.byteStart });
  }
  for (const g of globalSections) emit(g.source, paths[names.indexOf(g.key)]);
  for (const m of milestones)
    emit(
      m.source,
      msPath(m.id),
      t("Baca aturan global dan status", "Read global rules and state") +
        " · " +
        link("AGENTS.md", true) +
        " · " +
        link(status, true) +
        "\n\n" +
        t("Prasyarat", "Prerequisites") +
        " · " +
        (m.dependencies.map((id) => link(msPath(id), true)).join(", ") ||
          "NONE"),
    );
  partitions.sort((a, b) => a.source.byteStart - b.source.byteStart);
  const dest = (r: IR["requirements"][number]) => {
    const path = r.milestoneId
      ? msPath(r.milestoneId)
      : paths[names.indexOf(r.sectionKey)];
    const d = destinations.get(path);
    ensure(d, 17);
    return {
      path,
      byteStart: r.source.byteStart - d.base,
      byteEnd: r.source.byteEnd - d.base,
    };
  };
  const covered = new Map<string, string[]>();
  for (const c of acceptanceCriteria)
    for (const id of c.covers) {
      if (!covered.has(id)) covered.set(id, []);
      covered.get(id)!.push(c.id);
    }
  const mapped = requirements.map((r) => ({
    ...r,
    output: dest(r),
    coveredBy: covered.get(r.id),
  }));
  const measure = (n: number, d: number) => ({ n, d, percent: (100 * n) / d });
  const coverage = {
    source_byte_coverage: measure(
      partitions.reduce((x, r) => x + r.source.byteEnd - r.source.byteStart, 0),
      src.length,
    ),
    substantive_emission_coverage: measure(
      partitions.reduce((x, r) => x + (r.outputs[0]?.byteEnd ?? 0), 0),
      src.length - prefix.byteEnd,
    ),
    declared_requirement_mapping: measure(mapped.length, requirements.length),
    declared_requirement_acceptance_coverage: measure(
      covered.size,
      requirements.length,
    ),
  };
  files[mapping] = json(
    mapSchema.parse({
      sourceSha256,
      originalSha256,
      coverage,
      partitions,
      generated,
    }),
  );
  const registry = traceSchema.parse({
    coverage,
    requirements: mapped,
    acceptanceCriteria: acceptanceCriteria.map((c) => ({
      ...c,
      output: dest(c),
    })),
  });
  files[trace] = json(registry);
  files[graph] = json(
    graphSchema.parse({
      nodes: order,
      edges: milestones.flatMap((m) =>
        m.dependencies.map((from) => ({ from, to: m.id })),
      ),
      order,
    }),
  );
  files[status] = json(
    initialSchema.parse({
      schemaVersion: "1.0",
      currentMilestone: null,
      nextMilestone: "M00",
      milestones: milestones.map(({ id, dependencies }) => ({
        id,
        dependencies,
        status: "PENDING",
        evidence: [],
      })),
    }),
  );
  const execution =
    t(
      "Gunakan PAKET_PENGARAHAN.zip yang menyertai PROMPT_EKSEKUSI.txt ini. Jika belum diekstrak, periksa jalur arsip dan ekstrak ke subfolder kosong di proyek tanpa menimpa file. Cocokkan sourceSha256 di MANIFEST.json dengan nilai di bawah. Jika paket tidak tersedia atau tidak cocok, berhenti dan minta paket yang benar.",
      "Use PAKET_PENGARAHAN.zip supplied with this PROMPT_EKSEKUSI.txt. If needed, check archive paths and extract it to an empty project subfolder without overwriting files. Match sourceSha256 in MANIFEST.json to the value below. If the package is missing or does not match, stop and request the correct package.",
    ) +
    "\nsourceSha256 = " + sourceSha256 +
    "\nMilestone · " + (order.length === 1 ? order[0] : order[0] + " → " + order[order.length-1]) +
    "\n\n" +
    templates[
      lang === "ID"
        ? "GENERATED_EXECUTION_PROMPT_ID"
        : "GENERATED_EXECUTION_PROMPT_EN"
    ];
  files["EXECUTION_PROMPT.txt"] = enc(execution);
  files["START_HERE.md"] = enc(
    t(
      "# Mulai di sini\n\nEkstrak ke subfolder kosong di proyek tanpa menimpa file lain. Berikan isi ",
      "# Start here\n\nExtract to an empty project subfolder without overwriting other files. Give the contents of ",
    ) +
      link("EXECUTION_PROMPT.txt") +
      t(
        " kepada agen yang dapat membaca paket. Cocokkan sourceSha256 pada prompt dengan MANIFEST.json dan periksa SOURCE/SHA256SUMS. Berhenti jika tidak cocok.\n\nBaca AGENTS.md, kontrak global sesuai urutan tautan, lalu status, keputusan, dan bukti di PROJECT_MEMORY. Lanjutkan milestone berikutnya setelah memeriksa prasyarat. Status VALID hanya menyatakan struktur paket lolos pemeriksaan. Tinjau peringatan di VALIDATION/VALIDATION_REPORT.md. Makna dan keberhasilan proyek masih harus dinilai.",
        " to an agent with access to the package. Match the prompt’s sourceSha256 against MANIFEST.json and check SOURCE/SHA256SUMS. Stop on any mismatch.\n\nRead AGENTS.md, the global contracts in link order, then the state, decisions and evidence in PROJECT_MEMORY. Resume the next milestone after checking its prerequisites. VALID only confirms structural checks. Review warnings in VALIDATION/VALIDATION_REPORT.md. Meaning and project success still need assessment.",
      ) +
      "\n\n" +
      link("AGENTS.md") +
      " · " +
      link(status) +
      " · " +
      link(msPath("M00")) +
      "\n",
  );
  files["AGENTS.md"] = enc(
    "# DYNANCA PROMPTFORMA\n\n" +
      t("Gunakan berkas ini sebagai pengarahan. Pertahankan AGENTS.md milik proyek dan ikuti instruksi yang berlaku. ", "Use this file as guidance. Preserve the project's own AGENTS.md and follow applicable instructions. ") +
      t(
        "Hormati kebijakan agent dan instruksi proyek yang sah. Verifikasi baseline dan pertahankan hasil yang benar. Baca semua kontrak di bawah, PROJECT_MEMORY dan hanya konteks yang diperlukan. Ikuti urutan MANIFEST.json dan prasyarat. Periksa setiap AC, catat bukti dan keputusan. Pulihkan dari checkpoint, buka ulang hanya bagian terdampak. Patuhi STOP_CONDITION dan serahkan hasil. Paket ini tidak memberi izin publikasi.",
        "Respect agent policies and authorized project instructions. Check the baseline and preserve verified work. Read all contracts below, PROJECT_MEMORY and only necessary context. Follow MANIFEST.json order and prerequisites. Verify each AC and record evidence and decisions. Resume from the checkpoint and reopen only affected work. Deliver and obey STOP_CONDITION. This package grants no publishing authority.",
      ) +
      "\n\n" +
      paths.map((p) => "- " + link(p)).join("\n") +
      "\n\n" +
      link(memory + "CURRENT_STATE.md") +
      " · " +
      link(status) +
      " · " +
      link(graph) +
      "\n",
  );
  files[memory + "CURRENT_STATE.md"] = enc(
    t(
      "# Belum dimulai\n\nBerikutnya M00. Periksa baseline serta bukti pada tiap sesi. Catat progres, hambatan dan langkah berikut di sini.",
      " # Not started\n\nNext M00. Check the baseline and evidence each session. Record progress, blockers and next steps here.",
    ).trim() +
      "\n\nPENDING → IN_PROGRESS → PASS / FAIL / BLOCKED\n\n" +
      t(
        "PASS perlu bukti nyata dan prasyarat PASS. Coba ulang FAIL setelah diperbaiki, BLOCKED setelah hambatan teratasi.",
        "PASS requires evidence and passed dependencies. Retry FAIL after a fix and BLOCKED after resolution.",
      ) +
      "\n",
  );
  files[memory + "DECISION_LOG.md"] = enc(
    t(
      "| Milestone | Keputusan | Alasan | Dampak | Waktu |",
      "| Milestone | Decision | Reason | Impact | Time |",
    ) + "\n|---|---|---|---|---|\n",
  );
  files[memory + "EVIDENCE_INDEX.md"] = enc(
    t(
      "| REQ / AC | Milestone | Perintah / uji | Hasil aktual | Lokasi |",
      "| REQ / AC | Milestone | Command / test | Actual result | Path |",
    ) + "\n|---|---|---|---|---|\n",
  );
  progress("tokens");
  const costs: Record<string, number> = {},
    effective: Record<string, number> = {};
  const mandatory = [
    "AGENTS.md",
    "EXECUTION_PROMPT.txt",
    "START_HERE.md",
    ...paths,
    ...Object.keys(files).filter((p) => p.startsWith(memory)),
    graph,
  ];
  for (const path of mandatory) costs[path] = estimate(dec(files[path]));
  const global = Object.values(costs).reduce((x, y) => x + y, 0),
    warnings: string[] = [];
  for (const m of milestones) {
    const path = msPath(m.id);
    costs[path] = estimate(dec(files[path]));
    effective[m.id] =
      global +
      costs[path] +
      m.dependencies.reduce((sum, id) => sum + costs[msPath(id)], 0);
    if (input.target && effective[m.id] > input.target) {
      warnings.push(m.id);
      diagnostics.push(
        diagnostic(
          15,
          m.id,
          m.source,
          String(input.target),
          String(effective[m.id]),
        ),
      );
    }
  }
  const context = budgetSchema.parse({
    tokenizer,
    source: estimate(dec(src)),
    files: costs,
    global,
    effective,
    warnings,
    target: config.target,
    excluded: [
      "filled memory",
      "project files",
      "tool outputs",
      "chat history",
    ],
  });
  files[budget] = json(context);
  const state = diagnostics.length ? "VALID_WITH_WARNINGS" : "VALID";
  files[report + "VALIDATION_REPORT.md"] = enc(
    "# " +
      state +
      "\n\n" +
      t(
        "Pemeriksaan mencakup struktur DPIS, prasyarat, pemetaan byte, cakupan deklarasi REQ dan AC, serta hash dokumen asli dan aktif. Ekspor hanya tersedia setelah aplikasi membaca ulang ZIP dan memeriksa entri, manifest, checksum, serta prompt eksekusi. Periksa SOURCE/SHA256SUMS setelah pemindahan. Makna, referensi eksternal dan pelaksanaan proyek belum dinilai.",
        "Checks cover DPIS structure, prerequisites, byte mapping, declared REQ and AC coverage, and original and active document hashes. Export requires reopening the ZIP and verifying entries, manifest, checksums and execution prompt. Check SOURCE/SHA256SUMS after transfer. Meaning, external references and project execution are unassessed.",
      ) +
      "\n\nOriginal SHA-256 " +
      originalSha256 +
      "\n\nActive SHA-256 " +
      sourceSha256 +
      "\n\n" +
      "REQ " +
      requirements.length +
      " · AC " +
      acceptanceCriteria.length +
      " · Milestones " +
      order.length +
      " · ERROR 0 · WARNING " +
      diagnostics.length +
      "\n\n" +
      Object.entries(coverage)
        .map(
          ([k, v]) =>
            "- " + k + " " + v.n + "/" + v.d + " (" + v.percent + "%)",
        )
        .join("\n") +
      "\n\n" +
      diagnostics.map((d) => describe(d, lang)).join("\n") +
      "\n",
  );
  files[man] = enc("");
  files[sums] = enc("");
  ensure(links.every((l) => Object.hasOwn(files, l)));
  const entries = Object.keys(files).sort();
  files[sums] = new Uint8Array(
    entries.filter((p) => p !== sums).reduce((n, p) => n + p.length + 67, 0),
  );
  for (let n = 0; n < 5; n++) {
    const len = files[man].length;
    files[man] = json(
      manifestSchema.parse({
        packageVersion: "1.0",
        dpisVersion: "1.0",
        compilerVersion: "1.1.0",
        templateVersion: "1.0",
        tokenizer,
        config,
        originalPath,
        sourcePath,
        originalSha256,
        sourceSha256,
        order,
        checksums: sums,
        files: entries.map((path) => ({ path, size: files[path].length })),
      }),
    );
    if (files[man].length === len) break;
  }
  progress("zip");
  files[sums] = await checksums(files);
  const zip = archive(files);
  progress("verify");
  const sha256 = await verify(zip, files, execution);
  return {
    files,
    zip,
    sha256,
    originalSha256,
    sourceSha256,
    sourcePath,
    originalPath,
    warningCount: diagnostics.length,
    registry,
    context,
    milestones,
    execution,
    state,
    lang,
  };
}
