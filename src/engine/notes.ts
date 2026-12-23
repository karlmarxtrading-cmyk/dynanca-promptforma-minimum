import type { Plan } from "./plan";
import type { Lang } from "./schema";

// These are pointers for the executing agent. They never override the source
// or decide which instruction wins.
const unknown =
  /\b(?:tbd|tbc|todo|unknown|undecided|unspecified|not (?:yet )?(?:known|provided|available|specified|decided)|to be (?:confirmed|decided|determined)|belum (?:ada|pasti|jelas|ditentukan|diketahui|diputuskan|disediakan|tersedia|diberikan|dikonfirmasi)|tidak diketahui|menyusul|masih (?:menunggu|dipertimbangkan)|kontradiksi|bertentangan|contradictory|conflicting)\b|\?{2,}/i;
const action =
  /\b(?:(jangan|tidak boleh|dilarang|do not|don't|must not|never|cannot)\s+)?(?:(?:wajib|harus|must|please|tetap)\s+)?(gunakan|pakai|use|hapus|delete|remove|ubah|change|modify|deploy|publish|add|tambahkan|aktifkan|enable|simpan|save|buat|create|install|pasang)\b\s*([^,;.!?\n]{0,80})/gi;
const aliases: Record<string, string> = {
  pakai: "use",
  gunakan: "use",
  hapus: "delete",
  remove: "delete",
  ubah: "change",
  modify: "change",
  tambahkan: "add",
  aktifkan: "enable",
  simpan: "save",
  buat: "create",
  pasang: "install",
};
const value =
  /\b(limit|max(?:imum)?|maksimal|batas|port|timeout|target|budget|anggaran|deadline|durasi|duration|jumlah|size|ukuran|versi|version)\b((?: [\p{L}_-]+){0,4}?) *(?:[:=]|is|adalah)? *(\d+(?:[.,]\d+)?(?: *(?:mb|mib|gb|kb|px|ms|seconds?|detik|hari|days?|%))?)/giu;
const choice =
  /\b(warna|color|format|database|basis data|bahasa|language|framework|font|platform|tema|theme|mata uang|currency)\b *(?:[:=]|harus|must be|is|adalah|wajib|menggunakan|uses?) +([#\w.-]+)/gi;

export function reviewNotes(source: string, plan: Plan, lang: Lang) {
  const messages = new Map<string, Set<string>>();
  const t = (id: string, en: string) => (lang === "ID" ? id : en);
  function add(owner: string, note: string) {
    const group = messages.get(owner) ?? new Set<string>();
    // Bound repetitive notes separately from the lossless source.
    if (group.size < 8) group.add(note);
    else if (!group.has(note))
      group.add(
        t(
          "Catatan dibatasi. Periksa bagian lengkap.",
          "Notes capped. Review the full section.",
        ),
      );
    messages.set(owner, group);
  }
  for (const issue of plan.issues ?? [])
    add("global", t("Periksa dependensi", "Check dependency") + " · " + issue);

  type Reference = { owner: string; line: number; state: string };
  const seen = new Map<string, Reference>();
  let line = 1,
    fence = "",
    openIssues = false;
  function check(key: string, state: string, owner: string, label = key) {
    const prev = seen.get(key);
    if (!prev) {
      if (seen.size < 20000) seen.set(key, { owner, line, state });
      return;
    }
    if (prev.state === state) return;
    const where = prev.line === line ? String(line) : prev.line + " / " + line;
    const note =
      t(
        "Kemungkinan pertentangan di baris ",
        "Possible conflict on source line(s) ",
      ) +
      where +
      " · " +
      label;
    add(owner, note);
    if (prev.owner !== owner) add(prev.owner, note);
  }
  for (const { start, end, owner } of plan.ranges) {
    const part = source.slice(start, end);
    for (const match of part.matchAll(/([^\n\r]*)(\r\n?|\n|$)/g)) {
      const raw = match[1].trim();
      const marker = /^(?:\x60{3,}|~{3,})/.exec(raw)?.[0];
      if (marker) {
        if (!fence) fence = marker;
        else if (marker.startsWith(fence)) fence = "";
      } else if (!fence && raw) {
        if (/^#+\s/.test(raw))
          openIssues =
            /^#+\s+(?:open issues|pertanyaan terbuka|isu terbuka)\s*$/i.test(
              raw,
            );
        const uncertain = unknown.exec(raw);
        if (
          (openIssues && !/^#|^(?:none|tidak ada|-)\.?$/i.test(raw)) ||
          uncertain ||
          /\?$/.test(raw)
        ) {
          const at =
            uncertain?.index ?? (raw.endsWith("?") ? raw.length - 1 : 0);
          const from = Math.max(0, at - 42);
          const excerpt = raw
            .slice(from, at + 45)
            .replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "")
            .trim();
          add(
            owner,
            t("Belum jelas di baris ", "Unresolved on source line ") +
              line +
              " · “" +
              excerpt +
              "”",
          );
        }
        const text = raw
          .toLowerCase()
          .replace(/[\x60*]/g, "")
          .replace(/\s+/g, " ");
        for (const [, negative, verb, object] of text.matchAll(action)) {
          const target = object.replace(/^(?:the|a|an)\s+/, "").trim();
          if (target || verb === "deploy" || verb === "publish")
            check(
              ((aliases[verb] ?? verb) + " " + target).trim(),
              negative ? "-" : "+",
              owner,
              (verb + " " + target).trim(),
            );
        }
        for (const [, label, context, amount] of text.matchAll(value))
          check((label + context).trim(), amount.replace(/\s+/g, ""), owner);
        for (const [, label, option] of text.matchAll(choice))
          check(label, option.replace(/\.$/, ""), owner);
      }
      if (match[2]) line++;
    }
  }
  return messages;
}
