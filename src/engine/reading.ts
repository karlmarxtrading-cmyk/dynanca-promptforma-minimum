import { countTokens } from "gpt-tokenizer/encoding/cl100k_base";
import {
  dec,
  enc,
  paths,
  msPath,
  tokenizer,
  type Files,
  type Lang,
  type traceSchema,
} from "./schema";
import { procedure } from "./session";
import type { z } from "zod";
type Registry = z.infer<typeof traceSchema>;
export const core = "CONTEXT/CORE.md";
export const baseRead = [
  "EXECUTION_PROMPT.txt",
  "START_HERE.md",
  "AGENTS.md",
  core,
];
export const estimate = (s: string) =>
  countTokens(s, { disallowedSpecial: new Set() });
export const referencePath = (id: string) => "CONTEXT/REF_" + id + ".md";
export function route(
  lang: Lang,
  files: Files,
  registry: Registry,
  order: string[],
  notices: number,
) {
  const t = (a: string, b: string) => (lang === "ID" ? a : b);
  // Compact only structural labels at validated declaration offsets. All bodies remain verbatim.
  const units = [...registry.requirements, ...registry.acceptanceCriteria];
  const byPath = new Map<string, typeof units>(),
    byId = new Map(registry.requirements.map((x) => [x.id, x]));
  for (const row of units) {
    if (row.milestoneId) continue;
    const k = row.output.path;
    if (!byPath.has(k)) byPath.set(k, []);
    byPath.get(k)!.push(row);
  }
  const text = paths
    .map((k) => {
      const bytes = files[k],
        chunks: string[] = [];
      let cursor = 0;
      for (const item of (byPath.get(k) ?? []).sort(
        (a, b) => a.output.byteStart - b.output.byteStart,
      )) {
        const { byteStart: a, byteEnd: b } = item.output;
        chunks.push(dec(bytes.subarray(cursor, a)));
        const raw = dec(bytes.subarray(a, b));
        const label =
          "covers" in item
            ? "A" +
              item.id.slice(3).replace(/^0+/, "") +
              "→" +
              item.covers.map((x) => x.slice(4).replace(/^0+/, "")).join(",")
            : "R" + item.id.slice(4).replace(/^0+/, "");
        chunks.push(
          raw.replace(
            "covers" in item
              ? /^-[ \t]+\[(?:REQ|AC)-\d+\](?:[ \t]+\[COVERS:[^\]\r\n]+\])?(?=\s)/
              : /^-[ \t]+\[REQ-\d+\](?=\s)/,
            () => label,
          ),
        );
        cursor = b;
      }
      return chunks.join("") + dec(bytes.subarray(cursor));
    })
    .join("\n");
  const { candidates: attachments, fullReading: full } = references(text);
  const generated: Files = {};
  generated[core] = enc(text);
  generated["AGENTS.md"] = enc(
    t(
      "Prosedur · Ikuti instruksi proyek. Keputusan pemilik terbaru dan revisi sah mengikat. Pertahankan larangan, bahasa dan lingkup. Blokir konflik material, laporkan lokasi dan dampak. Dilarang publikasi tanpa izin.",
      "Procedure · Respect project instructions, latest owner decisions and approved revisions. Preserve prohibitions, language and scope. Block material conflicts, report locations and impact. No publication without permission.",
    ) + "\n",
  );
  generated["START_HERE.md"] = enc(
    t(
      "Prosedur · Baca AGENTS.md, CONTEXT/CORE.md (R=REQ, A→R=AC mencakup nomor REQ) dan MILESTONE_PROMPTS/<ID>.md mulai M00. ",
      "Procedure · Read AGENTS.md, CONTEXT/CORE.md (R=REQ, A→R=AC covers REQ numbers) and MILESTONE_PROMPTS/<ID>.md from M00. ",
    ) +
      procedure(lang) +
      (full
        ? t(
            " Baca lengkap lampiran wajib dan tabel saat konteks belum sah. Cocokkan makna dan simpan hash. Minta yang kurang dahulu.",
            " Read required attachments and tables fully unless still verified in context. Match meaning, record hashes. Request missing inputs first.",
          )
        : "") +
      (notices ? t(" Tinjau DPIS-016.", " Check DPIS-016.") : "") +
      t(
        " Jika melebihi konteks, baca berurutan tanpa memotong aturan.",
        " If over budget, read in order without dropping rules.",
      ) +
      "\n",
  );
  const commonRefs = refIds(text);
  const steps = order.map((id) => {
    const path = msPath(id),
      refs = new Set<string>(),
      active = [...baseRead, path];
    const find = (keys: Iterable<string>) => {
      for (const key of keys) {
        const x = byId.get(key);
        if (x?.milestoneId && x.milestoneId !== id) refs.add(key);
      }
    };
    find(commonRefs);
    find(refIds(dec(files[path])));
    const parts: string[] = [];
    for (const ref of refs) {
      const x = byId.get(ref)!,
        o = x.output,
        piece = dec(files[o.path].subarray(o.byteStart, o.byteEnd));
      parts.push(x.milestoneId + " · " + piece);
      find(refIds(piece));
    }
    if (parts.length) {
      const k = referencePath(id);
      generated[k] = enc(
        t("Rujukan saja", "References only") + "\n" + parts.join("\n"),
      );
      active.push(k);
    }
    return { id, files: active, refs: [...refs] };
  });
  const plan = {
    classification:
      "IDs and spans explicit, signals heuristic only, other applicability unresolved",
    steps,
    units: units.map((x) => ({
      id: x.id,
      owner: x.milestoneId ?? "GLOBAL",
      origin: x.output,
      source: [x.source.byteStart, x.source.byteEnd],
      active: x.milestoneId ? msPath(x.milestoneId) : core,
      kind: "covers" in x ? "acceptance" : "requirement",
      condition: "verbatim",
      signals: signals(
        dec(
          files[x.output.path].subarray(x.output.byteStart, x.output.byteEnd),
        ),
      ),
      when: x.milestoneId ?? "ALL",
      links: "covers" in x ? x.covers : x.coveredBy,
    })),
  };
  return {
    generated,
    plan,
    external: { candidates: attachments, fullReading: full, tokens: null },
  };
}
export function accounting(
  files: Files,
  routeInfo: {
    plan: { steps: { id: string; files: string[] }[] };
    external: ReturnType<typeof references>;
  },
  source: Uint8Array,
  target: number,
  shared = baseRead,
  measure = estimate,
) {
  const costs: Record<string, number> = {},
    effective: Record<string, number> = {},
    bytes: Record<string, number> = {},
    warnings: string[] = [];
  for (const step of routeInfo.plan.steps) {
    let n = 0;
    for (const k of step.files) {
      costs[k] ??= measure(dec(files[k]));
      bytes[k] = files[k].length;
      n += costs[k];
    }
    effective[step.id] = n;
    if (n > target) warnings.push(step.id);
  }
  return {
    tokenizer,
    target,
    source: measure(dec(source)),
    global: shared.reduce((s, k) => s + costs[k], 0),
    files: costs,
    bytes,
    effective,
    warnings,
    excluded: [
      "external documents",
      "live state",
      "tools",
      "repository",
      "chat",
    ],
    external: routeInfo.external,
    overflow: "sequential, no truncation",
  };
}

export function references(text: string) {
  const candidates = [
    ...new Set(
      Array.from(
        text.matchAll(
          /(?:^|[\s\W])([\p{L}\d_.-]{1,200}\.(?:md|pdf|zip|docx|txt))(?=[\s\W]|$)/giu,
        ),
        (m) => m[1],
      ),
    ),
  ];
  const fullReading =
    /\b(?:seluruh|selengkapnya|lengkap|penuh|entire|full|whole|all)\b.{0,55}\b(?:PRD|lampiran|attachment|specification|dokumen)\b|\b(?:PRD|lampiran|attachment|dokumen)\b.{0,48}\b(?:penuh|lengkap|full)\b/i.test(
      text,
    );
  return { candidates, fullReading, tokens: null };
}

// Signals only index complete spans. They cannot remove text, grant authority or settle disputes.
const kinds = {
  action: /\b(?:must|wajib|buat|create|test|uji|deliver|serahkan)\b/i,
  prohibition: /\b(?:jangan|dilarang|tidak boleh|never|must not|do not)\b/i,
  condition: /\b(?:if|only|unless|except|jika|bila|kecuali|hanya)\b/i,
  proof: /\b(?:proof|bukti|evidence|hasil|result|AC)\b/i,
  authority: /\b(?:owner|approval|pemilik|izin|otoritas|persetujuan)\b/i,
  scope: /\b(?:scope|lingkup|audit|global|lokal|local)\b/i,
};
export function signals(s: string) {
  return Object.entries(kinds)
    .filter(([, re]) => re.test(s))
    .map(([k]) => k);
}
function refIds(text: string) {
  return new Set(
    Array.from(text.matchAll(/\bREF:[ \t]*(REQ-\d+)\b/g), (m) => m[1]),
  );
}

// One compilation only. Cache by exact text, including during the read-back pass.
export function meter() {
  const cache = new Map<string, number>();
  return (text: string) => {
    const known = cache.get(text);
    if (known !== undefined) return known;
    const value = estimate(text);
    cache.set(text, value);
    return value;
  };
}
