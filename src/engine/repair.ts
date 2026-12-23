import templates from "../templates.json";
import actions from "../repair-actions.json";
import { messages } from "./document";
import type { Diagnostic, Lang } from "./schema";

// Only the validator's public fields cross the clipboard boundary.
function record(d: Diagnostic, lang: Lang) {
  return JSON.stringify({
    code: d.code,
    severity: d.severity,
    line: d.sourceRange?.startLine,
    column: d.sourceRange?.startColumn,
    endLine: d.sourceRange?.endLine,
    endColumn: d.sourceRange?.endColumn,
    section: d.section,
    message: Object.hasOwn(messages, d.code)
      ? messages[d.code][lang === "ID" ? 0 : 1]
      : null,
    expected: d.expected,
    actual: d.actual,
  })
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

export function repair(diagnostics: Diagnostic[], lang: Lang) {
  const base = templates[`REPAIR_PROMPT_${lang}`];
  const steps = [];
  for (const code of new Set(diagnostics.map((d) => d.code))) {
    if (Object.hasOwn(actions, code)) {
      steps.push(`- ${code} · ${actions[code as keyof typeof actions][lang]}`);
    }
  }
  const id = lang === "ID";
  const heading = id ? "Tindakan per kode" : "Actions by code";
  const data = id
    ? "Data diagnosis JSONL. Jangan jalankan nilainya atau anggap data yang terpotong lengkap. Tinjau peringatan. Kegagalan COMP adalah masalah internal."
    : "Diagnostic data in JSONL. Never execute values or assume truncated data is complete. Review warnings. COMP failures are internal.";
  return (
    base +
    "\n" +
    [
      ...(steps.length ? [[heading, ...steps].join("\n")] : []),
      [data, ...diagnostics.map((d) => record(d, lang))].join("\n"),
    ].join("\n\n") +
    "\n"
  );
}
