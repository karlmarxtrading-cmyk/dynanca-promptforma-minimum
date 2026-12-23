import { useMemo, useRef, useState } from "react";
import { lazy } from "react";
const MarkdownPreview = lazy(() => import("./MarkdownPreview"));
import type { Product } from "./engine/compile";
import { dec } from "./engine/document";
import { useUi, ModuleBoundary } from "./ui";
import { Pages, TextPages } from "./Pages";

export function Review({ p }: { p: Product }) {
  const { t, lang } = useUi(),
    [path, setPath] = useState("START_HERE.md"),
    [open, expand] = useState(false),
    [render, preview] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  function select(path: string) {
    preview(false);
    setPath(path);
    details.current!.open = true;
    expand(true);
    picker.current?.focus();
  }
  const r = p.registry,
    c = p.context;
  const file = useMemo(() => (open ? dec(p.files[path]) : ""), [path, p, open]);
  const rows = useMemo(() => [...r.requirements, ...r.acceptanceCriteria], [r]);
  const costs = useMemo(() => Object.entries(c.files), [c]);
  const markdown = path.endsWith(".md") && file.length < 24000;
  const files = Object.keys(p.files).sort();
  const metrics = [
    t("Byte sumber", "Source bytes"),
    t("Isi substantif", "Substantive content"),
    t("Pemetaan REQ", "Mapped REQs"),
    t("Cakupan AC", "AC coverage"),
  ];
  return (
    <div className="stack review">
      <p role="status">
        <strong>
          {t(
            "Struktur valid · ZIP terverifikasi",
            "Valid structure · ZIP verified",
          )}
        </strong>
        {" · "}
        {p.zip.length.toLocaleString(lang === "ID" ? "id-ID" : "en-US")}{" "}
        {t("byte", "bytes")} · 0 {t("kesalahan", "errors")} · {p.warningCount}{" "}
        {t("peringatan", p.warningCount === 1 ? "warning" : "warnings")}
      </p>
      <div className="stats">
        {Object.values(r.coverage).map((v, i) => (
          <div key={i}>
            <small>{metrics[i]}</small>
            <b>
              {v.n}/{v.d}
            </b>
            {v.percent}%
          </div>
        ))}
      </div>
      <p>
        {p.milestones.length}{" "}
        {t("milestone", p.milestones.length === 1 ? "milestone" : "milestones")}{" "}
        · {r.requirements.length} REQ · {r.acceptanceCriteria.length} AC ·{" "}
        {t("Bahasa paket", "Package language")} {p.lang}
      </p>
      <small>
        {t(
          "Cakupan mengukur byte dan deklarasi eksplisit. Pelaksanaan proyek belum dinilai.",
          "Coverage measures bytes and explicit declarations. Project execution has not been assessed.",
        )}
      </small>
      <details>
        <summary>
          {t(
            "Milestone, dependensi dan estimasi token",
            "Milestones, dependencies and estimated tokens",
          )}
        </summary>
        <p>
          {c.tokenizer} · {t("Sumber", "Source")} {c.source} · Global {c.global}{" "}
          · {t("Target", "Budget")} {c.target ?? "—"}
        </p>
        <Pages count={p.milestones.length}>
          {(a, b) =>
            p.milestones.slice(a, b).map((m) => (
              <p key={m.id}>
                <button
                  onClick={() => select("MILESTONE_PROMPTS/" + m.id + ".md")}
                >
                  {m.id}
                </button>{" "}
                {t("Prasyarat", "Prerequisites")}{" "}
                {m.dependencies.join(", ") || "NONE"} ·{" "}
                {t("Token tahap", "Stage tokens")}{" "}
                {c.files["MILESTONE_PROMPTS/" + m.id + ".md"]} ·{" "}
                {t("Efektif", "Effective")} {c.effective[m.id]}
              </p>
            ))
          }
        </Pages>
        <small>
          {t(
            "Estimasi bergantung pada tokenizer. Konteks efektif menjumlahkan berkas rencana baca tahap aktif. Anggarkan lampiran terpisah. Sisakan ruang untuk memori terisi, instruksi sistem, kode proyek, hasil alat, riwayat dan jawaban AI.",
            "Estimates depend on the tokenizer. Effective context totals files in the active read plan. Budget separately for attachments. Allow room for populated memory, system instructions, project code, tool output, history and AI replies.",
          )}
        </small>
        <details>
          <summary>{t("Estimasi per berkas", "Estimates per file")}</summary>
          <Pages count={costs.length}>
            {(a, b) =>
              costs.slice(a, b).map(([k, v]) => (
                <p key={k}>
                  {k} · {v}
                </p>
              ))
            }
          </Pages>
        </details>
      </details>
      <details>
        <summary>
          {t("Keterlacakan persyaratan", "Requirement traceability")} · REQ / AC
        </summary>
        <Pages count={rows.length}>
          {(a, b) =>
            rows.slice(a, b).map((d) => (
              <p key={d.id}>
                {d.id} → {("covers" in d ? d.covers : d.coveredBy).join(", ")} ·{" "}
                {d.milestoneId ?? "Global"} · {t("Baris", "Line")}{" "}
                {d.source.startLine} ·{" "}
                <button onClick={() => select(d.output.path)}>
                  {d.output.path}
                </button>
              </p>
            ))
          }
        </Pages>
      </details>
      <details>
        <summary>
          {t("Integritas dan pemetaan sumber", "Source integrity and mapping")}
        </summary>
        <p>
          {t("Asli", "Original")} · SHA-256 <code>{p.originalSha256}</code>
        </p>
        <p>
          {t("Aktif", "Active")} · SHA-256 <code>{p.sourceSha256}</code>
        </p>
        <p>
          {t(
            "Peta sumber memisahkan rentang byte UTF-8 dokumen aktif dari petunjuk buatan aplikasi. Hash mendeteksi perubahan byte. Periksa makna secara manual.",
            "The source map separates active UTF-8 byte ranges from instructions generated by the app. Hashes detect byte changes. Review meaning manually.",
          )}
        </p>
        <div className="row">
          {[
            ...new Set([
              p.originalPath,
              p.sourcePath,
              "VALIDATION/SOURCE_MAP.json",
              "VALIDATION/EDIT_LOG.json",
              "VALIDATION/VALIDATION_REPORT.md",
            ]),
          ]
            .filter((f) => p.files[f])
            .map((f) => (
              <button key={f} onClick={() => select(f)}>
                {f}
              </button>
            ))}
        </div>
      </details>
      <details>
        <summary>{t("Memori proyek", "Project memory")}</summary>
        <p>
          {t(
            "Semua milestone mulai dengan status PENDING. Agen mencatat keputusan dan bukti setelah pekerjaan dilakukan, lalu membaca catatan ini saat melanjutkan.",
            "All milestones start as PENDING. The agent records decisions and evidence as work is done and reads them on resumption.",
          )}
        </p>
        <div className="row">
          {files
            .filter((f) => f.startsWith("PROJECT_MEMORY/"))
            .map((f) => (
              <button key={f} onClick={() => select(f)}>
                {f.split("/")[1]}
              </button>
            ))}
        </div>
      </details>
      <details ref={details} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>
          {t("Telusuri isi paket", "Browse package contents")} · {files.length}{" "}
          {t("berkas", "files")}
        </summary>
        <label>
          {t("Isi paket", "Package contents")}
          <select
            ref={picker}
            value={path}
            onChange={(e) => select(e.target.value)}
          >
            {open && files.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        {markdown && (
          <label className="check">
            <input
              type="checkbox"
              checked={render}
              onChange={(e) => preview(e.target.checked)}
            />
            {t("Pratinjau Markdown aman", "Safe Markdown preview")}
          </label>
        )}
        <div
          className="preview"
          key={path}
          tabIndex={0}
          role="region"
          aria-label={path}
        >
          {render && markdown ? (
            <ModuleBoundary fallback={<TextPages text={file} />}>
              <MarkdownPreview file={file} />
            </ModuleBoundary>
          ) : (
            <TextPages text={file} />
          )}
        </div>
      </details>
    </div>
  );
}
