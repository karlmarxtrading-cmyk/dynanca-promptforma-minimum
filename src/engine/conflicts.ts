import type { Nodes } from "mdast";
import { ensure, type Span } from "./schema";

// Only compare unconditional, explicit obligations with the same subject.
// Never guess precedence, infer a decision, or put document fragments on the clipboard.
type Fact = { key: string; value: string; label: string };
type Located = Fact & {
  start: number;
  end: number;
  section: string;
  scope: string;
};
type Conflict = { first: Span; second: Span; section: string; label: string };

const vendor = [
  /^(?:hanya )?vendor[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:wajib|harus) digunakan (?:saja|secara eksklusif)$/u,
  /^(?:wajib|harus|must) (?:menggunakan|gunakan|use) (?:hanya |only )vendor[ -]+([\p{L}\d][\p{L}\d_.-]*)$/u,
  /^(?:the )?(?:sole|exclusive|only) vendor (?:is|must be|shall be) ([\p{L}\d][\p{L}\d_.-]*)$/u,
  /^(?:hanya )?vendor[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:saja yang boleh digunakan|is required exclusively|is exclusively required)$/u,
  /^(?:wajib|harus) (?:menggunakan |memakai |gunakan )?(?:hanya |eksklusif )(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*)$/u,
  /^(?:wajib|harus|must) (?:menggunakan |memakai |gunakan |use )?(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:only|exclusively|saja|secara eksklusif|sebagai satu-satunya vendor)$/u,
  /^(?:gunakan|pakai|use|must use) (?:hanya |only )(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*)$/u,
  /^(?:vendor|penyedia|pemasok) (?:tunggal |eksklusif )?(?:wajib|harus|must be|shall be) (?:hanya |menggunakan |only |adalah )?([\p{L}\d][\p{L}\d_.-]*)(?: saja| secara eksklusif)?$/u,
  /^(?:only |hanya )(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:is mandatory|is required|is allowed|may be used|must be used|yang diizinkan|yang boleh digunakan|yang wajib digunakan)$/u,
  /^(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:wajib digunakan secara eksklusif|is the only allowed vendor|must be used exclusively|adalah satu-satunya vendor)$/u,
  /^(?:must use|gunakan|pakai) (?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*) (?:only|exclusively|saja|secara eksklusif)$/u,
];
const verbs = new Map([
  ["gunakan", "use"],
  ["menggunakan", "use"],
  ["gunakanlah", "use"],
  ["pakai", "use"],
  ["aktifkan", "enable"],
  ["mengaktifkan", "enable"],
  ["disable", "disable"],
  ["nonaktifkan", "disable"],
  ["menonaktifkan", "disable"],
  ["hapus", "delete"],
  ["remove", "delete"],
  ["menghapus", "delete"],
  ["simpan", "save"],
  ["menyimpan", "save"],
  ["tampilkan", "display"],
  ["menampilkan", "display"],
  ["show", "display"],
  ["terbitkan", "publish"],
  ["menerbitkan", "publish"],
  ["lakukan", "perform"],
]);

function fact(text: string): Fact | undefined {
  const s = text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  if (
    !s ||
    /\b(?:if|unless|except|when|optional|example|previously|formerly|old|historical|superseded|or|jika|bila|apabila|ketika|kecuali|opsional|contoh|dahulu|sebelumnya|lama|digantikan|atau|khusus)\b/.test(
      s,
    )
  )
    return;
  for (const pattern of vendor) {
    const match = pattern.exec(s);
    if (
      match &&
      !/^(?:tunggal|eksklusif|only|saja|mandatory|required)$/.test(match[1])
    )
      return { key: "vendor", value: match[1], label: "Vendor" };
  }
  const useVendor =
    /^(must not|shall not|do not|dilarang|tidak boleh|jangan|must|shall|wajib|harus) (?:menggunakan |gunakan |use |memakai |pakai )?(?:vendor|penyedia|pemasok)[ -]+([\p{L}\d][\p{L}\d_.-]*)$/u.exec(s);
  if (useVendor)
    return {
      key: "useVendor:" + useVendor[2],
      value: /not|jangan|dilarang|tidak/.test(useVendor[1]) ? "-" : "+",
      label: "Vendor",
    };
  const order =
    /^(?:seluruh|semua) (.+?) (?:wajib|harus) (disetujui|diterima|ditolak) otomatis$/.exec(
      s,
    ) ??
    /^all (.+?) (?:must|shall) be automatically (approved|accepted|rejected)$/.exec(
      s,
    );
  if (order)
    return {
      key: "decision:" + order[1],
      value: /^(?:rejected|ditolak)$/.test(order[2]) ? "-" : "+",
      label: "Keputusan / Decision",
    };
  const login =
    /^(?:(?:login|log in|autentikasi|authentication) (?:is )?(wajib|dilarang|required|mandatory|prohibited|forbidden|not allowed)|(?:wajib|harus|dilarang|tanpa|require|forbid|no) (?:login|autentikasi|authentication))$/.exec(
      s,
    );
  if (login)
    return {
      key: "login",
      value:
        /\b(?:dilarang|tanpa|prohibited|forbidden|not allowed|forbid|no)\b/.test(
          s,
        )
          ? "-"
          : "+",
      label: "Login",
    };
  const choice =
    /^(database|basis data|framework|format|port|timeout|mata uang|currency|batas unggahan|upload limit|anggaran|budget|maksimum unggahan) (?:wajib|harus|must be|shall be|=) (?:menggunakan |bernilai |use )?([\p{L}\d_.-]+)(?: (mib|mb|gb|gib|ms|s|detik|seconds?))?$/u.exec(
      s,
    );
  if (choice) {
    const key = choice[1]
      .replace("basis data", "database")
      .replace("maksimum unggahan", "batas unggahan");
    const unit = (choice[3] ?? "").replace(/^(?:seconds?|detik)$/, "s");
    const value = /^\d+$/.test(choice[2])
      ? choice[2].replace(/^0+(?=\d)/, "")
      : choice[2];
    return { key: "choice:" + key + ":" + unit, value, label: "Nilai / Value" };
  }
  const action =
    /^(?:(.{1,80}?) )?(must not|shall not|must|shall|never|do not|wajib|harus|jangan|dilarang|tidak boleh) ([a-z]+)(?: (.+))?$/.exec(
      s,
    );
  if (!action) return;
  const [, actor = "", modal, word, target = ""] = action;
  if (
    actor &&
    /(?:\b(?:tidak|not|must|shall|wajib|harus|jangan|dilarang|note|catatan)\b|[:"“”])/.test(
      actor,
    )
  )
    return;
  const negative = /not|never|jangan|dilarang|tidak/.test(modal);
  const verb = verbs.get(word) ?? word;
  const obj = target.replace(/^(?:the|a|an) /, "");
  const key = JSON.stringify([
    actor,
    verb === "disable" ? "enable" : verb,
    obj,
  ]);
  return {
    key,
    value: negative !== (verb === "disable") ? "-" : "+",
    label: "Aturan / Rule",
  };
}

// Keep offsets into the original UTF-16 text. Ignore code, links, quoted material,
// examples and Markdown containers other than plain paragraphs and list items.
function prose(node: Nodes): boolean {
  return (
    node.type === "text" ||
    node.type === "break" ||
    ((node.type === "emphasis" ||
      node.type === "strong" ||
      node.type === "paragraph") &&
      node.children.every(prose))
  );
}
export class ConflictIndex {
  private facts: Located[] = [];
  private examples = false;
  startSection() {
    this.examples = false;
  }

  scan(
    node: Nodes,
    source: string,
    offset: number,
    section: string,
    scope = "",
  ) {
    if (node.type === "heading") {
      this.examples =
        /\b(?:examples?|contoh|history|riwayat|kutipan|quotes?)\b/i.test(
          source,
        );
      return;
    }
    if (this.examples || node.type !== "paragraph") return;
    if (
      /^\s*(?:\[REQ-\d+\]\s*)?(?:contoh|examples?|riwayat|history|kutipan|quote|aturan lama|old rules?)\b/i.test(
        source,
      )
    )
      return;
    // Mask opaque inline nodes, retaining all offsets. Do not let a link or
    // code span elsewhere in the paragraph hide an independent directive.
    if (!prose(node)) {
      let cursor = 0;
      const pieces: string[] = [];
      for (const child of node.children) {
        if (prose(child)) continue;
        const a = child.position!.start.offset! - node.position!.start.offset!;
        const b = child.position!.end.offset! - node.position!.start.offset!;
        pieces.push(source.slice(cursor, a), "\u0000".repeat(b - a));
        cursor = b;
      }
      source = pieces.join("") + source.slice(cursor);
    }
    let cursor = 0;
    for (const part of source.matchAll(/[;!?\r\n]|\.(?=(?:\*\*|__)?(?:\s|$))|$/g)) {
      const base = cursor;
      cursor = part.index! + 1;
      if (part.index! - base > 512 || part[0] === "?") continue;
      const chunk = source.slice(base, part.index);
      if (chunk.includes("\u0000")) continue;
      const clause = chunk.replace(/^[ \t]*(?:\[REQ-\d+\]\s*)?/i, "").trim();
      if (!clause || /["“”‘’«»]/.test(clause)) continue;
      const f = fact(clause.replace(/\*\*|__/g, ""));
      if (!f) continue;
      ensure(this.facts.length < 20000, 14);
      const start = offset + base + chunk.indexOf(clause);
      const located = {
        ...f,
        start,
        end: start + clause.length,
        section,
        scope,
      };
      this.facts.push(located);
      if (f.key === "vendor")
        this.facts.push({ ...located, key: "useVendor:" + f.value, value: "+" });
    }
  }

  // A global rule applies in each milestone. Different milestones can have
  // distinct local requirements. Keep the earliest witness per pair and scope.
  conflicts(pos: (a: number, b: number) => Span, issues: string): Conflict[] {
    const known = new Set(
      issues.normalize("NFC").toLowerCase().match(/[\p{L}\d_-]+(?:\.[\p{L}\d_-]+)*/gu) ?? [],
    );
    const declared = (f: Located) =>
      known.has(f.value) ||
      (f.key === "vendor" &&
        ["vendor-", "penyedia-", "pemasok-"].some((prefix) =>
          known.has(prefix + f.value),
        ));
    const globals = new Map<string, Located>(),
      locals = new Map<string, Located>();
    const emitted = new Set<string>(),
      result: Conflict[] = [];
    for (const f of this.facts)
      if (!f.scope && !globals.has(f.key)) globals.set(f.key, f);
    for (const f of this.facts) {
      const id = JSON.stringify([f.scope, f.key]);
      const other = globals.get(f.key) ?? locals.get(id);
      if (!other) {
        locals.set(id, f);
        continue;
      }
      if (other.value === f.value || emitted.has(id)) continue;
      emitted.add(id);
      // A declared conflict already has a blocking diagnosis. Suppress only
      // redundant detail, never the original DPIS-012.
      if (declared(other) && declared(f)) continue;
      if (
        f.key.startsWith("decision:") &&
        /\b(?:terima|accept|approve)\b/i.test(issues) &&
        /\b(?:tolak|reject)\b/i.test(issues)
      )
        continue;
      const [a, b] = other.start <= f.start ? [other, f] : [f, other];
      result.push({
        first: pos(a.start, a.end),
        second: pos(b.start, b.end),
        label: f.label,
        section: b.section,
      });
      ensure(result.length <= 1000, 14);
    }
    return result;
  }
}
