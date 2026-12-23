import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Nodes } from "mdast";
import { ConflictIndex } from "./conflicts";
import {
  acId,
  dec,
  diagnostic,
  enc,
  ensure,
  hash,
  headings,
  ir,
  limit,
  mId,
  mid,
  names,
  reqId,
  type Diagnostic,
  type IR,
  type Milestone,
  type Span,
} from "./schema";

const parser = unified().use(remarkParse).use(remarkGfm).freeze();
const marker = "<!-- DPIS: 1.0 -->";
export type Parse = {
  diagnostics: Diagnostic[];
  project?: IR;
  issues: string;
  prefix?: Span;
};
// Sparse UTF-16→UTF-8 index. All anchors are code point boundaries.
export function coordinates(text: string) {
  const anchors = [0],
    bytes = [0],
    lines = [0];
  let total = 0;
  for (let i = 0; i < text.length;) {
    const c = text.codePointAt(i)!;
    if (c === 10 || (c === 13 && text.charCodeAt(i + 1) !== 10))
      lines.push(i + 1);
    total += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
    i += c > 65535 ? 2 : 1;
    if (i - anchors.at(-1)! >= 512) {
      anchors.push(i);
      bytes.push(total);
    }
  }
  function floor(a: number[], v: number) {
    let lo = 0,
      hi = a.length;
    while (lo + 1 < hi) {
      const m = (lo + hi) >> 1;
      if (a[m] <= v) lo = m;
      else hi = m;
    }
    return lo;
  }
  function point(v: number) {
    ensure(
      v >= 0 &&
        v <= text.length &&
        (v === text.length ||
          !(text.charCodeAt(v) >= 0xdc00 && text.charCodeAt(v) <= 0xdfff)),
      17,
    );
    const l = floor(lines, v),
      i = floor(anchors, v);
    return [
      bytes[i] + enc(text.slice(anchors[i], v)).length,
      l + 1,
      v - lines[l] + 1,
    ];
  }
  return (start: number, end = start): Span => {
    const [byteStart, startLine, startColumn] = point(start),
      [byteEnd, endLine, endColumn] = point(end);
    return { byteStart, byteEnd, startLine, startColumn, endLine, endColumn };
  };
}
export function ingest(input: Uint8Array | string, kind: string) {
  ensure(/^(md|txt|paste)$/i.test(kind), 13);
  ensure(input.length <= limit, 14);
  const data = typeof input === "string" ? enc(input) : input.slice();
  ensure(data.length <= limit, 14);
  try {
    const text = dec(data);
    if (typeof input === "string") ensure(input === text, 13);
    return { data, text };
  } catch {
    throw diagnostic(13);
  }
}
type Block = {
  name: string;
  start: number;
  after: number;
  end: number;
  subs: Block[];
  nodes: Nodes[];
};
export async function parse(
  input: Uint8Array | string,
  kind = "md",
): Promise<Parse> {
  const diagnostics: Diagnostic[] = [];
  let issues = "";
  try {
    const { text, data } = ingest(input, kind);
    const sourceSha256 = await hash(data);
    const bom = Number(text.startsWith("\uFEFF")),
      body = text.slice(bom);
    const first = body.match(/^(?:[ \t]*(?:\r\n?|\n))*([^\n\r]*)/)!;
    const firstLine = first[1],
      start = bom + first[0].length - firstLine.length;
    const pos = coordinates(text);
    function add(
      n: number,
      section: string,
      r: Span,
      expected = "",
      actual = "",
    ) {
      if (diagnostics.length >= 1000) throw diagnostic(14);
      diagnostics.push(diagnostic(n, section, r, expected, actual));
    }
    if (firstLine !== marker) {
      add(/<!--\s*DPIS:/.test(firstLine) ? 2 : 1, "DPIS", pos(start), marker);
      if (/^(?:\x60{3}|~{3})/.test(firstLine.trim()) || body.includes(marker))
        add(3, "DPIS", pos(start));
      return { diagnostics, issues };
    }
    // Protect the Markdown parser from pathological structural density, never truncate.
    if (body.length > 100000) {
      let count = 0;
      for (const _ of body.matchAll(
        /^[ \t]{0,4}(?:#{1,6}\s|[-+*>]\s|\|)|\[[^\]\r\n]{0,32}\]|\r\n?|\n/gm,
      )) {
        if (++count > 165000) throw diagnostic(14);
      }
    }
    const ast = parser.parse(body);
    const begin = (n: Nodes) => n.position!.start.offset! + bom,
      end = (n: Nodes) => n.position!.end.offset! + bom;
    const blocks: Block[] = [];
    const blank: Block = {
      name: "DPIS",
      start: 0,
      after: 0,
      end: text.length,
      subs: [],
      nodes: [],
    };
    let current = blank,
      sub = blank;
    for (const node of ast.children) {
      const a = begin(node),
        b = end(node);
      if (a === start && node.type === "html" && text.slice(a, b) === marker)
        continue;
      if (node.type === "heading" && node.depth <= 2) {
        const raw = text.slice(a, b);
        const found = raw.match(/^#{1,2}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
        const name = found?.[1] ?? "?";
        if (!found)
          add(node.depth === 1 ? 4 : 5, current.name, pos(a, b), "ATX");
        const next = {
          name,
          start: a,
          after: b,
          end: text.length,
          subs: [],
          nodes: [],
        };
        sub.end = a;
        if (node.depth === 1) {
          current.end = a;
          blocks.push(next);
          current = next;
        } else {
          if (current === blank) add(3, "DPIS", pos(a));
          current.subs.push(next);
        }
        sub = next;
      } else if (current === blank) add(3, "DPIS", pos(a, b), marker);
      else sub.nodes.push(node);
    }
    const prefix = pos(0, blocks[0]?.start ?? text.length);
    if (
      text.slice(start + marker.length, blocks[0]?.start ?? text.length).trim()
    )
      add(3, "DPIS", prefix);
    const globalSections: IR["globalSections"] = [],
      milestones: Milestone[] = [],
      requirements: IR["requirements"] = [],
      acceptanceCriteria: IR["acceptanceCriteria"] = [];
    const refs: { id: string; source: Span; sectionKey: string }[] = [],
      declared = new Set<string>(),
      accepts = new Set<string>(),
      seenAC = new Set<string>();
    const loc = (b: Block) => pos(b.start, b.after);
    const content = (b: Block) => text.slice(b.after, b.end).trim();
    const isMs = (b: Block) => /^MILESTONE\b/.test(b.name);
    const count = blocks.filter(isMs).length;
    ensure(count + 24 <= 10000, 14);
    const expected = [
      ...names.slice(0, 5),
      ...Array<string>(Math.max(1, count)).fill("MILESTONE"),
      ...names.slice(5),
    ];
    const depLoc = new Map<string, Span>();
    const ordered = new Map<string, number>();
    let warned = false;
    const conflicts = new ConflictIndex();
    function scan(root: Nodes, sectionKey: string, milestoneId?: string, inspectConflicts = true) {
      const stack: Nodes[] = [root];
      while (stack.length) {
        const node = stack.pop()!;
        if (
          (node.type === "paragraph" || node.type === "heading") &&
          sectionKey !== names[5] &&
          sectionKey !== "Dependencies" &&
          sectionKey !== "Acceptance Criteria" &&
          inspectConflicts
        ) {
          conflicts.scan(node, text.slice(begin(node), end(node)), begin(node), sectionKey, milestoneId);
        }
        if (
          [
            "blockquote",
            "code",
            "inlineCode",
            "html",
            "definition",
            "footnoteDefinition",
          ].includes(node.type)
        ) {
          if (
            !warned &&
            ["definition", "footnoteDefinition"].includes(node.type)
          ) {
            add(16, sectionKey, pos(begin(node)));
            warned = true;
          }
          continue;
        }
        if (
          !warned &&
          [
            "link",
            "image",
            "linkReference",
            "imageReference",
            "footnoteReference",
          ].includes(node.type)
        ) {
          add(16, sectionKey, pos(begin(node)));
          warned = true;
        }
        if (
          node.type === "listItem" ||
          node.type === "paragraph" ||
          node.type === "text"
        ) {
          const a = begin(node),
            b = end(node),
            raw = text.slice(a, b);
          if (node.type === "listItem") {
            const head = raw.match(
              /^(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?\[?(REQ|AC|COVERS)(?=[\s:_\-\d\]])/i,
            );
            if (head) {
              const isReq = head[1].toUpperCase() === "REQ";
              const m = isReq
                ? raw.match(/^-[ \t]+\[(REQ-\d+)\]\s+(\S[\s\S]*)$/)
                : raw.match(
                    /^-[ \t]+\[(AC-\d+)\][ \t]+\[COVERS:[ \t]*([^\]\r\n]+)\]\s+(\S[\s\S]*)$/,
                  );
              const source = pos(a, b),
                id = m?.[1] ?? "?";
              const record = { id, sectionKey, milestoneId, source };
              if (isReq) {
                const allowed = milestoneId
                  ? headings.slice(2, 5).includes(sectionKey)
                  : [2, 3, 4, 6, 7, 8].includes(names.indexOf(sectionKey));
                if (
                  !m ||
                  !allowed ||
                  !reqId.safeParse(id).success ||
                  declared.has(id)
                )
                  add(9, sectionKey, source, "- [REQ-0001] …", id);
                else {
                  declared.add(id);
                  requirements.push(record);
                }
              } else {
                const covers = (m?.[2] ?? "").split(",").map((x) => x.trim());
                if (
                  !m ||
                  sectionKey !== (milestoneId ? headings[5] : names[5]) ||
                  !acId.safeParse(id).success ||
                  accepts.has(id) ||
                  new Set(covers).size !== covers.length ||
                  covers.some((x) => !reqId.safeParse(x).success)
                )
                  add(
                    10,
                    sectionKey,
                    source,
                    "- [AC-0001] [COVERS: REQ-0001] …",
                    id,
                  );
                else {
                  accepts.add(id);
                  seenAC.add(milestoneId ?? "GLOBAL");
                  acceptanceCriteria.push({ ...record, covers });
                }
              }
            }
          }
          if (
            node.type === "paragraph" &&
            /^\[(REQ|AC|COVERS)[-:\s]/i.test(raw) &&
            !/(?:[-+*]|\d+[.)])[ \t]+$/.test(text.slice(Math.max(a - 16, 0), a))
          )
            add(/^\[REQ/i.test(raw) ? 9 : 10, sectionKey, pos(a), "- […]");
          if (node.type === "text") {
            for (const m of raw.matchAll(/\bREF:[ \t]*([^\s,;.!?()[\]]*)/g))
              refs.push({
                id: m[1],
                source: pos(a + m.index!, a + m.index! + m[0].length),
                sectionKey,
              });
            if (
              !warned &&
              /(?:https?:\/\/|[A-Za-z]:\\|(?:^|\s)\.{1,2}\/|\b[\w.-]+\.(?:md|txt|png|pdf|js|zip)\b)/i.test(
                raw,
              )
            ) {
              add(16, sectionKey, pos(a));
              warned = true;
            }
          }
        }
        if ("children" in node)
          for (let i = node.children.length - 1; i >= 0; i--)
            stack.push(node.children[i]);
      }
    }
    for (let i = 0; i < Math.max(expected.length, blocks.length); i++) {
      const block = blocks[i];
      if (!block || expected[i] !== (isMs(block) ? "MILESTONE" : block.name))
        add(
          4,
          block?.name ?? "DPIS",
          block ? loc(block) : pos(text.length),
          expected[i] ?? "—",
          block?.name ?? "—",
        );
      if (!block) continue;
      const source = pos(block.start, block.end),
        key = block.name;
      if (isMs(block)) {
        const id = key.slice(10),
          expectedId = mid(milestones.length);
        if (key !== "MILESTONE " + expectedId)
          add(7, "MILESTONE", loc(block), expectedId, id);
        ordered.set(id, milestones.length);
        const ms: Milestone = { id, source, sections: [], dependencies: [] };
        milestones.push(ms);
        for (let j = 0; j < Math.max(6, block.subs.length); j++) {
          const h = block.subs[j];
          if (h?.name !== headings[j])
            add(
              5,
              id,
              h ? loc(h) : loc(block),
              headings[j] ?? "—",
              h?.name ?? "—",
            );
          if (!h) continue;
          const val = content(h);
          if (
            !val ||
            (val === "NONE" && ![headings[1], headings[3]].includes(h.name))
          )
            add(6, id + "/" + h.name, loc(h));
          ms.sections.push({
            key: h.name,
            scope: "MILESTONE",
            milestoneId: id,
            source: pos(h.start, h.end),
          });
          if (h.name === "Dependencies" && val !== "NONE") {
            const seen = new Set<string>();
            for (const n of h.nodes) {
              if (n.type !== "list" || n.ordered) {
                add(8, id, loc(h), "NONE / - M00");
                continue;
              }
              for (const item of n.children) {
                const r = pos(begin(item), end(item)),
                  dep =
                    text
                      .slice(begin(item), end(item))
                      .trim()
                      .match(/^[-*+]\s+(\S+)$/)?.[1] ?? "";
                if (!mId.safeParse(dep).success || seen.has(dep))
                  add(8, id, r, "- M00", dep);
                else {
                  seen.add(dep);
                  ms.dependencies.push(dep);
                  depLoc.set(id + "/" + dep, r);
                }
              }
            }
          }
          conflicts.startSection();
          for (const n of h.nodes) scan(n, h.name, id);
        }
        conflicts.startSection();
        for (const n of block.nodes) scan(n, key, id);
        if (!seenAC.has(id)) add(10, id, loc(block), headings[5]);
      } else {
        globalSections.push({ key, source, scope: "GLOBAL" });
        const open = block.subs.filter((h) => h.name === "Open Issues");
        if (open.length !== Number(key === names[0]))
          add(4, key, loc(block), "## Open Issues");
        if (open.length) {
          const val = content(open[0]);
          if (!val) add(6, "Open Issues", loc(open[0]));
          else if (val !== "NONE") {
            issues = val;
            add(12, "Open Issues", loc(open[0]));
          }
        }
        const val = [
          ...block.nodes,
          ...block.subs
            .filter((h) => h.name !== "Open Issues")
            .flatMap((h) => h.nodes),
        ]
          .map((n) => text.slice(begin(n), end(n)))
          .join("\n")
          .trim();
        if (!val || (val === "NONE" && ![2, 3, 4].includes(names.indexOf(key))))
          add(6, key, loc(block));
        for (const h of [block, ...block.subs]) {
          conflicts.startSection();
          for (const n of h.nodes) scan(n, key, undefined, h.name !== "Open Issues");
        }
        if (key === names[5] && !seenAC.has("GLOBAL")) add(10, key, loc(block));
      }
    }
    // Also inspect active directives when the document declares unrelated issues.
    {
      const notes: string[] = [];
      for (const { first, second, section, label } of conflicts.conflicts(pos, issues)) {
        const where = [first, second].map(s => s.startLine + ":" + s.startColumn).join(" ↔ ");
        add(12, section, second, "Open Issues", label + " · " + where);
        notes.push("- Konflik / Conflict · " + label + " · " + where);
      }
      if (!issues) issues = notes.join("\n");
    }
    if (!declared.size) add(9, names[2], prefix, "REQ");
    const covered = new Set<string>();
    for (const c of acceptanceCriteria)
      for (const id of c.covers)
        if (!declared.has(id)) add(10, c.sectionKey, c.source, "COVERS", id);
        else covered.add(id);
    for (const r of requirements)
      if (!covered.has(r.id)) add(11, r.sectionKey, r.source, "COVERS", r.id);
    for (const r of refs)
      if (!declared.has(r.id)) add(11, r.sectionKey, r.source, "REF", r.id);
    // Kahn's algorithm also diagnoses cycles on graphs containing forward references.
    const degrees = milestones.map(() => 0),
      children = milestones.map(() => [] as number[]);
    milestones.forEach((m, i) => {
      for (const dep of m.dependencies) {
        const j = ordered.get(dep);
        if (j === undefined || j >= i)
          add(
            8,
            m.id,
            depLoc.get(m.id + "/" + dep)!,
            i === 0 ? "NONE" : "M00 … " + mid(i - 1),
            dep,
          );
        if (j !== undefined) {
          degrees[i]++;
          children[j].push(i);
        }
      }
    });
    const queue = degrees.flatMap((d, i) => (d ? [] : [i]));
    for (let i = 0; i < queue.length; i++)
      for (const j of children[queue[i]]) if (--degrees[j] === 0) queue.push(j);
    if (queue.length < degrees.length) {
      const m = milestones[degrees.findIndex((d) => d > 0)];
      add(8, m.id, m.source, "DAG", "↻");
    }
    if (diagnostics.some((d) => d.severity !== "WARNING"))
      return { issues, diagnostics };
    const project = ir.parse({
      dpisVersion: "1.0",
      sourceSha256,
      globalSections,
      milestones,
      requirements,
      acceptanceCriteria,
      diagnostics,
    });
    return { issues, project, prefix, diagnostics };
  } catch (e) {
    diagnostics.push(
      (e as Diagnostic).code
        ? (e as Diagnostic)
        : diagnostic(e instanceof RangeError ? 14 : 19),
    );
    return { issues, diagnostics };
  }
}
