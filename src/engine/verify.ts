import { unzipSync, zipSync } from "fflate";
import {
  footerText,
  identity,
  handoff,
  sessionPolicy,
  readPlan,
} from "./session";
import { route, accounting } from "./reading";
import { z } from "zod";
import {
  dec,
  enc,
  hash,
  same,
  ensure,
  limit,
  MiB,
  positive,
  reqId,
  manifestSchema,
  mapSchema,
  traceSchema,
  initialSchema,
  graphSchema,
  budgetSchema,
  headings,
  names,
  paths,
  msPath,
  mid,
  type Files,
  type Span,
} from "./schema";
export const sums = "SOURCE/SHA256SUMS",
  man = "MANIFEST.json",
  memory = "PROJECT_MEMORY/",
  report = "VALIDATION/",
  trace = report + "REQUIREMENT_TRACEABILITY.json",
  mapping = report + "SOURCE_MAP.json",
  graph = report + "DEPENDENCY_GRAPH.json",
  budget = report + "CONTEXT_BUDGET.json",
  status = memory + "MILESTONE_STATUS.json";
export const json = (v: unknown) => enc(JSON.stringify(v, null, 2) + "\n");
export const read = (files: Files, path: string) =>
  JSON.parse(dec(files[path]));
export async function checksums(files: Files) {
  const rows = [];
  for (const path of Object.keys(files).sort())
    if (path !== sums) rows.push((await hash(files[path])) + "  " + path);
  return enc(rows.join("\n") + "\n");
}
export function safe(entries: string[], size: number) {
  ensure(entries.length <= 10000 && size <= 100 * MiB, 14);
  const set = new Set<string>();
  for (const p of entries) {
    const key = p.toUpperCase();
    ensure(
      /^(?:[A-Z_0-9]+\/)?[A-Z0-9_]+(?:\.(?:md|txt|json))?$/.test(p) &&
        !/(?:^|\/)(?:CON|NUL|AUX|PRN|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(p) &&
        !set.has(key),
      20,
    );
    set.add(key);
  }
}
export function archive(files: Files) {
  const keys = Object.keys(files).sort();
  safe(
    keys,
    keys.reduce((n, p) => n + files[p].length, 0),
  );
  return zipSync(Object.fromEntries(keys.map((p) => [p, files[p]])), {
    level: 6,
    mtime: new Date(2000, 0, 1),
  });
}
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let j = 0; j < 8; j++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(b: Uint8Array) {
  let v = -1;
  for (let i = 0; i < b.length; i++) v = (v >>> 8) ^ table[(v ^ b[i]) & 255];
  return ~v >>> 0;
}
// Only accept the canonical non-Zip64, contiguous archive written by this build.
export function extract(zip: Uint8Array, expected: Files) {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.length);
  const u = (i: number) => dv.getUint32(i, true),
    w = (i: number) => dv.getUint16(i, true),
    end = zip.length - 22;
  ensure(end >= 0 && u(end) === 0x06054b50 && !u(end + 4) && w(end + 20) === 0);
  const count = w(end + 10),
    start = u(end + 16),
    keys = Object.keys(expected).sort();
  ensure(
    count === keys.length &&
      count === w(end + 8) &&
      count <= 10000 &&
      start + u(end + 12) === end,
  );
  let c = start,
    offset = 0,
    total = 0;
  const crcs: number[] = [],
    names: string[] = [];
  for (let i = 0; i < count; i++) {
    ensure(
      u(c) === 0x02014b50 && u(c + 42) === offset && u(offset) === 0x04034b50,
    );
    const n = w(c + 28),
      name = dec(zip.subarray(c + 46, c + 46 + n)),
      size = u(c + 24);
    ensure(
      name === keys[i] &&
        size === expected[name]?.length &&
        w(offset + 26) === n &&
        dec(zip.subarray(offset + 30, offset + 30 + n)) === name,
    );
    ensure(
      w(c + 8) === 0 &&
        [0, 8].includes(w(c + 10)) &&
        (w(c + 40) & 0xf000) !== 0xa000 &&
        !w(c + 30) &&
        !w(c + 32) &&
        !w(offset + 28),
    );
    ensure(
      same(zip.subarray(c + 6, c + 30), zip.subarray(offset + 4, offset + 28)),
    );
    offset += 30 + n + u(c + 20);
    c += 46 + n;
    total += size;
    names.push(name);
    crcs.push(u(c - n - 30));
  }
  safe(names, total);
  ensure(offset === start && c === end);
  const files = unzipSync(zip);
  for (const [i, name] of names.entries())
    ensure(crc32(files[name]) === crcs[i] && same(files[name], expected[name]));
  return files;
}
export function verifySlices(files: Files) {
  return inspectSlices(files).manifest;
}
function inspectSlices(files: Files) {
  const manifest = manifestSchema.parse(read(files, man)),
    map = mapSchema.parse(read(files, mapping)),
    t = traceSchema.parse(read(files, trace));
  const src = files[manifest.sourcePath];
  ensure(
    map.sourceSha256 === manifest.sourceSha256 &&
      map.originalSha256 === manifest.originalSha256,
    17,
  );
  // The source order is normative, independently of archive entry order.
  const sections = names.map((heading, i) => ({ heading, path: paths[i] }));
  sections.splice(
    5,
    0,
    ...manifest.order.map((id, i) => {
      ensure(id === mid(i), 17);
      return { heading: "MILESTONE " + id, path: msPath(id) };
    }),
  );
  ensure(map.partitions.length === sections.length + 1, 17);
  const tails = new Map(map.generated.map((g) => [g.path, g]));
  ensure(
    tails.size === map.generated.length && tails.size === manifest.order.length,
    17,
  );
  const targets = new Map<string, Span>();
  let at = 0,
    emitted = 0;
  for (const [i, p] of map.partitions.entries()) {
    const { byteStart: a, byteEnd: b } = p.source;
    ensure(a === at && b > a && b <= src.length, 17);
    const slice = src.subarray(a, b);
    if (i === 0)
      ensure(
        p.classification === "STRUCTURAL_ONLY" &&
          !p.outputs.length &&
          dec(slice).trim() === "<!-- DPIS: 1.0 -->",
        17,
      );
    else {
      const { path, heading } = sections[i - 1];
      const output = p.outputs[0];
      const file = files[path];
      const title = dec(slice)
        .match(/^#[ \t]+([^\r\n]+)/)?.[1]
        .replace(/[ \t]+#+[ \t]*$/, "")
        .trimEnd();
      ensure(
        p.classification === "EMITTED" &&
          title === heading &&
          p.outputs.length === 1 &&
          output.path === path &&
          output.byteStart === 0 &&
          output.byteEnd === slice.length &&
          !!file &&
          same(slice, file.subarray(0, slice.length)),
        17,
      );
      // Only milestone files carry generated instructions after the source.
      if (path.startsWith("MILESTONE_PROMPTS/")) {
        const tail = tails.get(path);
        ensure(
          tail?.byteStart === output.byteEnd &&
            tail.byteEnd > tail.byteStart &&
            tail.byteEnd === file.length &&
            dec(file.subarray(tail.byteStart)).startsWith("\n\n---\n\n"),
          17,
        );
      } else ensure(file.length === output.byteEnd, 17);
      targets.set(path, p.source);
      emitted += slice.length;
    }
    at = b;
  }
  ensure(at === src.length, 17);
  const items = [...t.requirements, ...t.acceptanceCriteria];
  const covered = new Map<string, string[]>();
  const ids = new Set<string>();
  for (const item of items) {
    const { source: s, output: o } = item,
      section = targets.get(o.path);
    const path = item.milestoneId
      ? msPath(item.milestoneId)
      : paths[names.indexOf(item.sectionKey)];
    ensure(
      !ids.has(item.id) &&
        path === o.path &&
        section !== undefined &&
        o.byteStart + section.byteStart === s.byteStart &&
        o.byteEnd + section.byteStart === s.byteEnd &&
        s.byteStart < s.byteEnd &&
        s.byteEnd <= section.byteEnd,
      17,
    );
    ids.add(item.id);
    const b = src.subarray(s.byteStart, s.byteEnd);
    const raw = dec(b);
    ensure(
      raw.match(/^-[ \t]+\[([^\]]+)\]\s+\S/)?.[1] === item.id &&
        same(files[o.path].subarray(o.byteStart, o.byteEnd), b),
      17,
    );
    if ("covers" in item) {
      // Check the declaration itself, not just two copies of the same metadata.
      const declared = raw
        .match(/^-[ \t]+\[AC-\d+\][ \t]+\[COVERS:([^\]\r\n]+)\]\s+\S/)?.[1]
        .split(",")
        .map((s) => s.trim());
      ensure(
        item.sectionKey === (item.milestoneId ? headings[5] : names[5]) &&
          declared?.length === item.covers.length &&
          declared.every((id, i) => id === item.covers[i]) &&
          new Set(declared).size === declared.length,
        17,
      );
      for (const id of item.covers) {
        if (!covered.has(id)) covered.set(id, []);
        covered.get(id)!.push(item.id);
      }
    } else {
      ensure(
        item.milestoneId
          ? headings.slice(2, 5).includes(item.sectionKey)
          : [2, 3, 4, 6, 7, 8].includes(names.indexOf(item.sectionKey)),
        17,
      );
    }
  }
  ensure(covered.size === t.requirements.length, 17);
  for (const req of t.requirements) {
    const reverse = covered.get(req.id);
    ensure(
      reverse?.length === req.coveredBy.length &&
        reverse.every((ac, i) => ac === req.coveredBy[i]),
      17,
    );
  }
  // Check every recorded position in a single pass over the UTF-8 source.
  // Lines are 1-based and columns count UTF-16 code units, as in the editor.
  const points = [...map.partitions, ...items]
    .flatMap(({ source: s }) => [
      [s.byteStart, s.startLine, s.startColumn],
      [s.byteEnd, s.endLine, s.endColumn],
    ])
    .sort((a, b) => a[0] - b[0]);
  let line = 1,
    column = 1,
    offset = 0;
  for (const [end, row, col] of points) {
    while (offset < end) {
      const c = src[offset++];
      if (c === 10 || (c === 13 && src[offset] !== 10)) {
        line++;
        column = 1;
      } else if ((c & 0xc0) !== 0x80) column += c >= 0xf0 ? 2 : 1;
    }
    ensure(line === row && column === col, 17);
  }
  const values = [src.length, emitted, t.requirements.length, covered.size];
  for (const [i, m] of Object.values(map.coverage).entries())
    ensure(m.n === values[i] && m.d === m.n && m.percent === 100, 17);
  ensure(same(json(map.coverage), json(t.coverage)), 17);
  return {
    manifest,
    tails,
    requirements: t.requirements.length,
    criteria: t.acceptanceCriteria.length,
  };
}

export async function verify(
  zip: Uint8Array,
  expected: Files,
  execution?: string,
  measure?: (text: string) => number,
) {
  const files = extract(zip, expected),
    { manifest: m, tails, requirements, criteria } = inspectSlices(files);
  const original =
    "SOURCE/ORIGINAL_PROMPT." + (m.config.kind === "txt" ? "txt" : "md");
  const edited = m.originalSha256 !== m.sourceSha256;
  const compiled = "SOURCE/COMPILED_INPUT.md";
  const log = report + "EDIT_LOG.json";
  const validation = report + "VALIDATION_REPORT.md";
  const start = "START_HERE.md",
    agents = "AGENTS.md",
    prompt = "EXECUTION_PROMPT.txt";
  const current = memory + "CURRENT_STATE.md",
    decisions = memory + "DECISION_LOG.md",
    evidence = memory + "EVIDENCE_INDEX.md";
  const globalDocs = [
    agents,
    prompt,
    start,
    ...paths,
    status,
    current,
    decisions,
    evidence,
    graph,
  ];
  const contextDocs = [...globalDocs, ...m.order.map(msPath)];
  const modern = m.packageVersion === "3.0";
  if (!modern)
    ensure(
      m.compilerVersion !== "3.0.0" &&
        m.templateVersion === "1.0" &&
        !m.packageId &&
        !m.mode &&
        !m.session,
    );
  const modernInfo = modern
    ? route(
        m.config.lang,
        files,
        traceSchema.parse(read(files, trace)),
        m.order,
        dec(files[validation]).match(/^DPIS-016 \|/gm)?.length ?? 0,
      )
    : null;
  const required = [
    ...(modernInfo
      ? [
          readPlan,
          ...Object.keys(modernInfo.generated).filter(
            (p) => !globalDocs.includes(p),
          ),
        ]
      : []),
    ...contextDocs,
    man,
    mapping,
    trace,
    validation,
    budget,
    original,
    sums,
    ...(edited ? [compiled, log] : []),
  ].sort();
  ensure(
    m.originalPath === original &&
      m.sourcePath === (edited ? compiled : original) &&
      m.files.length === required.length &&
      Object.keys(files).length === required.length &&
      m.files.every(
        ({ path, size }, i) =>
          path === required[i] && size > 0 && files[path]?.length === size,
      ) &&
      files[original].length <= limit &&
      files[m.sourcePath].length <= limit,
  );
  ensure(
    same(files[sums], await checksums(files)) &&
      (await hash(files[m.originalPath])) === m.originalSha256 &&
      (await hash(files[m.sourcePath])) === m.sourceSha256,
  );
  if (edited) {
    dec(files[original]); // Validate the separate original as UTF-8 as well.
    const edits = z
      .object({
        confirmed: z.literal(true),
        originalSha256: z.literal(m.originalSha256),
        sourceSha256: z.literal(m.sourceSha256),
        changed: z.array(reqId),
        diff: z
          .array(
            z.object({
              type: z.enum(["+", "-"]),
              bytes: positive,
              lines: positive,
            }),
          )
          .nonempty(),
      })
      .parse(read(files, log));
    const delta = edits.diff.reduce(
      (n, d) => n + (d.type === "+" ? d.bytes : -d.bytes),
      0,
    );
    ensure(
      new Set(edits.changed).size === edits.changed.length &&
        files[original].length + delta === files[compiled].length,
    );
  }
  const instructions = dec(files[prompt]);
  if (modern) {
    const id = await identity(
      "HEAVY",
      m.config,
      m.sourceSha256,
      m.originalSha256,
    );
    ensure(
      m.mode === "HEAVY" &&
        m.compilerVersion === "3.0.0" &&
        m.templateVersion === "3.0" &&
        id === m.packageId &&
        same(json(m.session), json(sessionPolicy)) &&
        same(
          json(read(files, status)),
          json({
            ...initialSchema.parse(read(files, status)),
            packageId: id,
            sourceSha256: m.sourceSha256,
            ...sessionPolicy,
          }),
        ) &&
        instructions === handoff(m.config.lang, "HEAVY", m.sourceSha256, id) &&
        (execution === undefined || execution === instructions),
    );
  } else {
    const lines = instructions.split("\n");
    ensure(
      (execution === undefined || same(enc(execution), files[prompt])) &&
        lines[0].includes("PAKET_PENGARAHAN.zip") &&
        lines[1] === "sourceSha256 = " + m.sourceSha256 &&
        lines[2] ===
          "Milestone · M00" +
            (m.order.length > 1 ? " → " + m.order.at(-1) : "") &&
        instructions.includes(start) &&
        instructions.includes(agents),
    );
  }
  const summary = dec(files[validation]);
  const stateText = dec(files[current]);
  const warnings = summary.match(/^DPIS-01[56] \|/gm)?.length ?? 0;
  ensure(
    summary.startsWith(warnings ? "# VALID_WITH_WARNINGS\n" : "# VALID\n") &&
      summary.includes("Original SHA-256 " + m.originalSha256) &&
      summary.includes("Active SHA-256 " + m.sourceSha256) &&
      summary.includes(
        "REQ " +
          requirements +
          " · AC " +
          criteria +
          " · Milestones " +
          m.order.length +
          " · ERROR 0 · WARNING " +
          warnings +
          "\n",
      ) &&
      stateText.includes("M00") &&
      stateText.includes("PENDING") &&
      [decisions, evidence].every((path) =>
        dec(files[path]).includes("\n|---|---|---|---|---|"),
      ),
  );
  // Only inspect links emitted by the compiler. User Markdown remains opaque.
  function checkLinks(text: string, targets: string[], up = false) {
    const links = Array.from(text.matchAll(/\[([^\[\]\n]+)\]\(([^()\n]+)\)/g));
    ensure(
      links.length === targets.length &&
        targets.every(
          (path, i) =>
            links[i][1] === path.split("/").pop() &&
            links[i][2] === (up ? "../" : "") + path,
        ),
    );
  }
  if (modernInfo) {
    for (const [k, v] of Object.entries(modernInfo.generated))
      ensure(same(v, files[k]));
    ensure(same(json(modernInfo.plan), files[readPlan]) && !!m.config.target);
    ensure(
      same(
        json(
          accounting(
            files,
            modernInfo,
            files[m.sourcePath],
            m.config.target!,
            undefined,
            measure,
          ),
        ),
        files[budget],
      ),
    );
  } else {
    checkLinks(dec(files[start]), [prompt, agents, status, msPath("M00")]);
    checkLinks(dec(files[agents]), [...paths, current, status, graph]);
  }
  const g = graphSchema.parse(read(files, graph)),
    state = initialSchema.parse(read(files, status)),
    b = budgetSchema.parse(read(files, budget));
  ensure(
    state.milestones.length === m.order.length &&
      g.nodes.length === m.order.length &&
      g.order.length === m.order.length &&
      b.target === m.config.target &&
      b.source > 0 &&
      (summary.match(/^DPIS-015 \|/gm)?.length ?? 0) === b.warnings.length &&
      Object.keys(b.effective).length === m.order.length &&
      (modern ||
        (Object.keys(b.files).length === contextDocs.length &&
          contextDocs.every((path) => b.files[path] > 0) &&
          b.global === globalDocs.reduce((n, path) => n + b.files[path], 0))),
  );
  const previous = new Set<string>();
  let edge = 0,
    warning = 0;
  for (const [i, { id, dependencies }] of state.milestones.entries()) {
    ensure(
      m.order[i] === id &&
        g.nodes[i] === id &&
        g.order[i] === id &&
        new Set(dependencies).size === dependencies.length,
    );
    const path = msPath(id);
    const footer = dec(files[path].subarray(tails.get(path)!.byteStart));
    if (modern)
      ensure(footer === "\n\n---\n\n" + footerText(m.config.lang, id) + "\n");
    else
      checkLinks(footer, [agents, status, ...dependencies.map(msPath)], true);
    let cost = b.global + b.files[path];
    for (const dep of dependencies) {
      const e = g.edges[edge++];
      ensure(previous.has(dep) && e?.from === dep && e.to === id);
      cost += b.files[msPath(dep)];
    }
    if (modern) cost = b.effective[id];
    else ensure(b.effective[id] === cost);
    if (b.target !== null && cost > b.target)
      ensure(b.warnings[warning++] === id);
    previous.add(id);
  }
  ensure(edge === g.edges.length && warning === b.warnings.length);
  return hash(zip);
}
