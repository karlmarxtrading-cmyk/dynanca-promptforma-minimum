import { accounting, signals, references } from "./reading";
import type { Input } from "./compile";
import { reviewNotes } from "./notes";
import { plan, type Plan } from "./plan";
import {
  dec,
  enc,
  hash,
  same,
  limit,
  msPath,
  type Files,
  type Lang,
} from "./schema";
import {
  archive,
  extract,
  json,
  man,
  checksums,
  sums,
  read,
  budget,
  status,
} from "./verify";

import {
  identity,
  versions,
  procedure,
  sessionPolicy,
  readPlan,
  handoff,
} from "./session";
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
      (text[start - 1] === "\r" && text[start] === "\n") ||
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
  const original =
    input.active !== undefined && !input.confirmed
      ? bytes
      : typeof input.original === "string"
        ? enc(input.original)
        : input.original;
  if (original.length > limit) throw Error("LIMIT");
  try {
    if (!dec(original).trim()) throw Error("EMPTY");
  } catch (e) {
    if ((e as Error).message === "EMPTY") throw e;
    throw Error("ENCODING");
  }
  const edited = !same(original, bytes);
  if (edited && !input.confirmed) throw Error("UNCONFIRMED");
  const originalPath =
    "SOURCE/ORIGINAL_PROMPT." + (input.kind === "txt" ? "txt" : "md");
  const sourcePath = edited ? "SOURCE/COMPILED_INPUT.md" : originalPath;
  const sourceSha256 = await hash(bytes),
    originalSha256 = edited ? await hash(original) : sourceSha256;
  const config = { kind: input.kind, lang, target: input.target ?? 4096 };
  if (!Number.isSafeInteger(config.target) || config.target <= 0)
    throw Error("LIMIT");
  const packageId = await identity(
    "LIGHT",
    config,
    sourceSha256,
    originalSha256,
  );
  const files: Files = { [originalPath]: original, [sourcePath]: bytes };
  const milestones = p.milestones.map(({ id, title, dependencies }) => ({
    id,
    title,
    dependencies,
  }));
  const order = milestones.map((m) => m.id);
  const rules = "GLOBAL_INSTRUCTIONS.md",
    prompt = "EXECUTION_PROMPT.txt",
    start = "START_HERE.md";
  const shared = [prompt, start, rules];
  files[prompt] = enc(handoff(lang, "LIGHT", sourceSha256, packageId));
  files[start] = enc(
    order.map((id) => id + ".md").join(" → ") +
      "\n" +
      t(
        "Prosedur · Baca GLOBAL_INSTRUCTIONS.md dan MILESTONE_PROMPTS/<ID>.md. ",
        "Procedure · Read GLOBAL_INSTRUCTIONS.md and MILESTONE_PROMPTS/<ID>.md. ",
      ) +
      procedure(lang) +
      "\n" +
      t(
        "Ikuti sumber aktif dan keputusan pemilik terbaru. Pertahankan bahasa dan lingkup. Contoh bukan izin. Tahan tindakan terkait konflik atau bahan wajib yang hilang, laporkan lokasi dan dampak. Jika melebihi " +
          config.target +
          " token, baca bertahap tanpa menghapus isi.",
        "Follow the active source and latest owner decisions. Preserve language and scope. Examples grant no authority. Hold actions affected by conflicts or missing required inputs, reporting location and impact. Above " +
          config.target +
          " tokens read sequentially without omissions.",
      ) +
      "\n",
  );

  if (!p.explicit && order.length > 1)
    files[start] = enc(
      dec(files[start]) +
        t(
          "Pembagian berupa saran. Periksa konteks sumber bila ragu.",
          "Grouping is suggested. Check nearby source if unclear.",
        ) +
        "\n",
    );
  const positions = new Map<string, { path: string; at: number }>();
  function emit(owner: string, path: string, parts: string[], header: string) {
    const prefix = header + noteBlock(owner) + "\n\n";
    positions.set(owner, { path, at: enc(prefix).length });
    files[path] = enc(prefix + parts.join("\n\n") + "\n");
  }
  emit("global", rules, p.global, t("Aturan bersama", "Shared rules"));
  for (const { id, dependencies, parts } of p.milestones) {
    emit(
      id,
      msPath(id),
      parts,
      "# " +
        id +
        " · [../" +
        rules +
        "](../" +
        rules +
        ")" +
        (dependencies.length
          ? "\n" +
            (p.explicit
              ? t("Bukti", "Evidence")
              : t("Cek usulan urutan", "Check suggested order")) +
            " · " +
            dependencies.map((d) => "[" + d + "](" + d + ".md)").join(", ")
          : ""),
    );
  }
  let cursor = 0;
  const units = p.ranges.map(({ start, end, owner }, i) => {
    const item = positions.get(owner)!,
      piece = text.slice(start, end);
    const byteStart = cursor,
      at = item.at;
    cursor += enc(piece).length;
    item.at += cursor - byteStart + 2;
    if (
      !same(
        files[item.path].subarray(at, item.at - 2),
        bytes.subarray(byteStart, cursor),
      )
    )
      throw Error("COMP-001");
    return {
      id: i,
      owner,
      kind: owner === "global" ? "shared" : "task",
      sourcePath,
      start,
      end,
      byteStart,
      byteEnd: cursor,
      path: item.path,
      offset: at,
      when: owner === "global" ? "ALL" : owner,
      condition: "verbatim",
      signals: signals(piece),
    };
  });
  if (cursor !== bytes.length) throw Error("COMP-001");
  const steps = milestones.map(({ id, dependencies }) => ({
    id,
    dependencies,
    files: [...shared, msPath(id)],
  }));
  const planData = {
    steps,
    units,
    grouping: p.explicit ? "explicit" : "suggested",
    unresolved: p.issues ?? [],
    signals: "heuristic only",
  };
  files[readPlan] = json(planData);
  const cost = accounting(
    files,
    { plan: planData, external: references(text) },
    bytes,
    config.target,
    shared,
  );

  files[budget] = json(cost);
  files[status] = json({
    ...sessionPolicy,
    packageId,
    sourceSha256,
    schemaVersion: "3.0",
    milestones: milestones.map(({ id, dependencies }) => ({
      id,
      dependencies,
      status: "PENDING",
      evidence: [],
    })),
  });
  const manifest = {
    ...versions,
    mode: "LIGHT",
    config,
    packageId,
    sourcePath,
    sourceSha256,
    originalPath,
    originalSha256,
    order,
    milestones,
    session: sessionPolicy,
    files: Object.keys(files)
      .sort()
      .map((path) => ({ path, size: files[path].length })),
  };
  files[man] = enc("");
  files[sums] = enc("");
  const keys = Object.keys(files).sort();
  files[sums] = new Uint8Array(
    keys.filter((k) => k !== sums).reduce((n, k) => n + 67 + k.length, 0),
  );
  for (let pass = 0; pass < 5; pass++) {
    const before = files[man].length;
    manifest.files = keys.map((path) => ({ path, size: files[path].length }));
    files[man] = json(manifest);
    if (before === files[man].length) break;
  }
  files[sums] = await checksums(files);
  progress("zip");
  try {
    const zip = archive(files);
    progress("verify");
    const unpacked = extract(zip, files);
    const m = read(unpacked, man);
    if (
      m.files.length !== keys.length ||
      manifest.files.some(
        ({ path, size }, i) =>
          keys[i] !== path || unpacked[path].length !== size,
      ) ||
      !same(unpacked[sums], await checksums(unpacked)) ||
      !same(json(m), json(manifest)) ||
      (await hash(unpacked[sourcePath])) !== sourceSha256 ||
      (await hash(unpacked[originalPath])) !== originalSha256 ||
      dec(unpacked[prompt]) !==
        handoff(lang, "LIGHT", sourceSha256, m.packageId) ||
      !same(unpacked[readPlan], json(planData)) ||
      steps.some((s) => s.files.some((k) => !unpacked[k]))
    )
      throw Error("COMP-002");
    return {
      lang,
      zip,
      txt: unpacked[prompt],
      milestones,
      noteCount:
        cost.warnings.length +
        [...notes.values()].reduce((n, group) => n + group.size, 0),
    };
  } catch (e) {
    if ((e as { code?: string }).code === "DPIS-014")
      throw Error("PACKAGE_LIMIT");
    throw Error("COMP-002");
  }
}
