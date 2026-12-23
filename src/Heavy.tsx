import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleCheck,
  Clipboard,
  Download,
  FileArchive,
  FileText,
  FileUp,
  FolderOpen,
  HardDrive,
  LockKeyhole,
  RotateCcw,
  Save,
  Trash2,
  X,
  FilePlus2,
  LoaderCircle,
} from "lucide-react";
import { CopyBtn, useUi } from "./ui";
import { dec, describe, diagnostic, enc, limit } from "./engine/document";
import type { Diagnostic } from "./engine/schema";
import { repair } from "./engine/repair";
import type { Product, Input, diffSource } from "./engine/compile";
import templates from "./templates.json";
import { draft, type Draft } from "./drafts";
import { Review } from "./Review";
import { Pages, TextPages } from "./Pages";
import { workingCopy } from "./workingCopy";
import "./heavy.css";

type Change = Awaited<ReturnType<typeof diffSource>>;
type Source = Pick<Draft, "original" | "kind">;
const stages: Record<string, [string, string]> = {
  parse: ["Memeriksa struktur DPIS", "Validating DPIS structure"],
  map: ["Memetakan sumber", "Mapping source"],
  tokens: ["Menghitung estimasi token", "Estimating tokens"],
  zip: ["Membuat ZIP", "Building ZIP"],
  verify: ["Memeriksa integritas ZIP", "Verifying ZIP integrity"],
  diff: ["Membandingkan revisi", "Comparing revisions"],
};

export default function Heavy({ active }: { active: boolean }) {
  const { lang, t, notify } = useUi();
  const [step, go] = useState(0);
  const [source, setSource] = useState<Source>();
  const [text, edit] = useState("");
  const [target, budget] = useState("");
  const [dirty, setDirty] = useState(false);
  const [stale, markStale] = useState(false);
  const [diagnostics, diagnose] = useState<Diagnostic[]>([]);
  const [issues, block] = useState("");
  const [product, show] = useState<Product>();
  const [ack, accept] = useState(false);
  const [stage, progress] = useState("");
  const [diff, compare] = useState<Change>();
  const [confirmed, consent] = useState(false);
  const [error, fail] = useState("");
  const [busyFile, setBusyFile] = useState(false);
  const [downloading, saving] = useState(false);
  const worker = useRef<Worker | null>(null);
  const run = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const urls = useRef(new Set<string>());
  const original = useMemo(
    () => (source ? dec(source.original) : ""),
    [source],
  );
  const length = useMemo(() => enc(text).length, [text]);
  const edited = !!source && original !== text;
  const warnings = diagnostics.filter((d) => d.severity === "WARNING").length;
  const errors = diagnostics.length - warnings;
  const canDownload =
    !!product && diagnostics.every((d) => d.severity === "WARNING" && ack);
  const repairable = diagnostics.some(
    (d) => d.code.startsWith("DPIS-") && d.severity !== "WARNING",
  );
  const badTarget =
    !!target && (!Number.isSafeInteger(Number(target)) || Number(target) < 1);
  const cancel = useCallback(() => {
    run.current++;
    worker.current?.terminate();
    worker.current = null;
    progress("");
  }, []);
  useLayoutEffect(
    () => () => {
      cancel();
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current.clear();
    },
    [cancel],
  );
  useEffect(() => {
    if (!active) return;
    if (step !== 0) heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);
  useLayoutEffect(() => {
    if (!active) {
      cancel();
      if (stage) go(0);
    }
  }, [active, cancel, stage]);
  function reset() {
    cancel();
    markStale(false);
    diagnose([]);
    block("");
    show(undefined);
    compare(undefined);
    consent(false);
    accept(false);
    fail("");
  }
  function invalidateResult() {
    reset();
    markStale(stale || !!product);
    setDirty(true);
  }
  function invalid(n: number) {
    if (n <= 14) {
      const reason =
        n === 14
          ? t(
              "Batas dokumen 10 MiB terlampaui.",
              "The document exceeds the 10 MiB limit.",
            )
          : n === 1
            ? t("Berkas kosong.", "The file is empty.")
            : t(
                "Pilih berkas MD atau TXT dengan encoding UTF-8.",
                "Choose a UTF-8 MD or TXT file.",
              );
      fail(
        "DPIS-" +
          String(n).padStart(3, "0") +
          " · " +
          reason +
          (text
            ? t(
                " Dokumen sebelumnya tetap di editor.",
                " The previous document is still in the editor.",
              )
            : ""),
      );
    } else fail(describe(diagnostic(n), lang));
  }
  function replace(
    bytes: Uint8Array,
    kind: Input["kind"],
    active?: string,
    tokenTarget = "",
    unsaved = false,
  ) {
    if (bytes.length > limit) {
      invalid(14);
      return;
    }
    let value: string;
    try {
      value = dec(bytes);
    } catch {
      invalid(13);
      return;
    }
    if (
      (dirty || !!product) &&
      !confirm(
        t(
          "Ganti pekerjaan saat ini, termasuk hasil yang belum diunduh?",
          "Replace current work, including any undownloaded results?",
        ),
      )
    )
      return;
    reset();
    setSource(bytes.length ? { original: bytes, kind } : undefined);
    edit(active ?? value);
    budget(tokenTarget);
    setDirty(unsaved);
    go(0);
  }
  async function pick(file: File, correction = false) {
    const match = /\.(md|txt)$/i.exec(file.name);
    if (!match) {
      invalid(13);
      return;
    }
    if (file.size > limit) {
      invalid(14);
      return;
    }
    if (!file.size) {
      invalid(1);
      return;
    }
    const id = run.current;
    setBusyFile(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (run.current !== id) return;
      if (correction) {
        let value;
        try {
          value = dec(bytes);
        } catch {
          invalid(13);
          return;
        }
        if (
          edited &&
          !confirm(
            t(
              "Ganti salinan kerja dengan perbaikan? Dokumen asli tetap tersimpan.",
              "Replace the working copy with the correction? The original is retained.",
            ),
          )
        )
          return;
        reset();
        edit(value);
        setDirty(true);
        go(0);
      } else {
        replace(bytes, match[1].toLowerCase() as "md" | "txt");
      }
    } catch {
      fail(
        t(
          "Berkas tidak dapat dibaca. Coba lagi.",
          "Unable to read this file. Please retry.",
        ),
      );
    } finally {
      setBusyFile(false);
    }
  }
  async function paste() {
    const id = run.current;
    setBusyFile(true);
    try {
      const value = await navigator.clipboard.readText();
      if (run.current !== id) return;
      if (value) replace(enc(value), "paste", undefined, "", true);
      else editor.current?.focus();
    } catch {
      if (run.current !== id) return;
      editor.current?.focus();
      notify(
        t(
          "Tempel langsung di editor dengan Ctrl+V atau menu Tempel.",
          "Paste in the editor with Ctrl+V or the Paste menu.",
        ),
      );
    } finally {
      setBusyFile(false);
    }
  }
  async function local(op: "save" | "load" | "delete") {
    if (
      op === "delete" &&
      !confirm(
        t(
          "Hapus draf tersimpan di browser ini?",
          "Delete the draft in this browser?",
        ),
      )
    )
      return;
    fail("");
    const id = run.current;
    setBusyFile(true);
    try {
      if (run.current !== id) return;
      const snapshot = source ?? { original: enc(text), kind: "paste" };
      const value = await draft(
        "heavy",
        op,
        op === "save" ? { ...snapshot, text, target } : undefined,
      );
      if (run.current !== id) return;
      if (op === "load") {
        if (value)
          replace(value.original, value.kind, value.text, value.target);
        else
          notify(
            t(
              "Belum ada draf di browser ini.",
              "No draft in this browser yet.",
            ),
          );
      } else if (op === "save") {
        setSource(snapshot);
        setDirty(false);
        notify(
          t("Draf disimpan di browser ini.", "Draft saved in this browser."),
        );
      } else notify(t("Draf dihapus.", "Draft deleted."));
    } catch {
      if (run.current !== id) return;
      fail(
        t(
          "Draf tidak dapat diakses. Periksa izin penyimpanan browser.",
          "Draft unavailable. Check your browser storage settings.",
        ),
      );
    } finally {
      setBusyFile(false);
    }
  }
  function compile(ok = false) {
    if (!text.trim() || badTarget || length > limit) return;
    const snapshot = source ?? { original: enc(text), kind: "paste" };
    const need = edited && !ok;
    setSource(snapshot);
    reset();
    go(1);
    const id = ++run.current;
    try {
      if (run.current !== id) return;
      progress(need ? "diff" : "parse");
      const w = new Worker(new URL("./heavy.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onmessageerror = w.onerror = () => {
        if (run.current === id) {
          cancel();
          invalid(19);
        }
      };
      w.onmessage = ({ data }) => {
        if (run.current !== id) return;
        if (data.stage) {
          progress(data.stage);
          return;
        }
        if (run.current !== id) return;
        cancel();
        if (data.error) {
          invalid(19);
          return;
        }
        if (data.diff) {
          compare(data.diff);
          return;
        }
        diagnose(data.result.diagnostics);
        block(data.result.issues);
        show(data.result.product);
      };
      w.postMessage({
        ...snapshot,
        active: text,
        lang,
        target: target ? Number(target) : undefined,
        confirmed: ok,
        diff: need,
      });
    } catch {
      if (run.current === id) {
        cancel();
        invalid(19);
      }
    }
  }
  function download(txt: boolean) {
    if (!active || !canDownload || !product || downloading) return;
    const id = run.current;
    saving(true);
    fail("");
    try {
      if (id !== run.current) return;
      const bytes = txt ? product.files["EXECUTION_PROMPT.txt"] : product.zip;
      const blob = new Blob([bytes.slice()], {
        type: txt ? "text/plain;charset=utf-8" : "application/zip",
      });
      const url = URL.createObjectURL(blob);
      urls.current.add(url);
      const link = document.createElement("a");
      link.href = url;
      link.download = txt ? "PROMPT_EKSEKUSI.txt" : "PAKET_PENGARAHAN.zip";
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => {
          urls.current.delete(url);
          URL.revokeObjectURL(url);
        }, 30000);
      }
    } catch {
      fail(t("Unduhan gagal. Coba lagi.", "Download failed. Please retry."));
    } finally {
      saving(false);
    }
  }
  const titles = [
    t("Dokumen DPIS", "DPIS document"),
    t("Validasi dan tinjau", "Validate and review"),
    t("Unduh hasil", "Download results"),
  ];
  const standard = (
    <CopyBtn
      active={active}
      label={t("Salin Prompt Standardisasi", "Copy Standardization Prompt")}
      text={
        lang === "ID"
          ? templates.STANDARDIZATION_PROMPT_ID
          : templates.STANDARDIZATION_PROMPT_EN
      }
    />
  );
  function move(i: number) {
    fail("");
    go(i);
    if (i === 0) requestAnimationFrame(() => editor.current?.focus());
  }
  const back = (
    <button onClick={() => move(0)}>
      <ArrowLeft />
      {t("Edit salinan kerja", "Edit working copy")}
    </button>
  );
  return (
    <main className="dp-work">
      <div className="row between page-title">
        <h1 ref={heading} tabIndex={-1}>
          {t("Ruang kerja DPIS", "DPIS workspace")}
        </h1>
        <p className="dp-privacy">
          <LockKeyhole />
          {t(
            "Isi prompt tetap di browser ini",
            "Your prompt stays in this browser",
          )}
        </p>
      </div>
      <div className="steps">
        {titles.map((label, i) => (
          <button
            key={i}
            aria-current={i === step ? "step" : undefined}
            disabled={
              !!stage ||
              busyFile ||
              downloading ||
              (i === 1 && !product && !diagnostics.length && !diff) ||
              (i === 2 && !canDownload)
            }
            onClick={() => move(i)}
          >
            <span>{i < step ? <Check /> : i + 1}</span>
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {product && product.lang !== lang && (
        <p className="package-note" role="status">
          {t(
            "Paket ini masih dalam bahasa Inggris. Untuk petunjuk berbahasa Indonesia, kembali ke dokumen lalu kompilasi ulang.",
            "This package still uses Indonesian. Return to the document and compile again for English instructions.",
          )}
        </p>
      )}
      {step === 0 && (
        <fieldset className="dp-compose" disabled={busyFile}>
          <section className="panel dp-field stack">
            <div className="row dp-tools">
              <input
                type="file"
                hidden
                accept=".md,.txt"
                ref={picker}
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) void pick(file);
                }}
              />
              <button onClick={() => picker.current?.click()}>
                <FileUp />
                {t("Pilih MD / TXT", "Choose MD / TXT")}
              </button>
              <button onClick={paste}>
                <Clipboard />
                {t("Tempel", "Paste")}
              </button>
              <button
                onClick={() => {
                  if (
                    text &&
                    !dirty &&
                    !product &&
                    !confirm(
                      t(
                        "Ganti dokumen aktif dengan contoh?",
                        "Replace the active document with the example?",
                      ),
                    )
                  )
                    return;
                  replace(enc(templates.GOLDEN_INPUT_DPIS), "md");
                }}
              >
                <BookOpen />
                {t("Muat contoh", "Load example")}
              </button>
              <button
                className="quiet"
                disabled={!text && !source}
                onClick={() => replace(new Uint8Array(), "paste")}
              >
                <FilePlus2 />
                {t("Baru", "New")}
              </button>
            </div>
            <div className="dp-editor">
              <div className="row between">
                <label htmlFor="heavy-prompt">
                  {t("Dokumen aktif", "Active document")}
                </label>
                <span>{source?.kind.toUpperCase() ?? "DPIS v1.0"} · UTF-8</span>
              </div>
              <textarea
                id="heavy-prompt"
                ref={editor}
                value={text}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                placeholder={t(
                  "Tempel dokumen DPIS di sini atau pilih berkas MD/TXT…",
                  "Paste your DPIS document here or choose an MD/TXT file…",
                )}
                onPaste={(e) => {
                  if (!text && !source) {
                    const value = e.clipboardData.getData("text/plain");
                    if (value) {
                      e.preventDefault();
                      replace(enc(value), "paste", undefined, "", true);
                    }
                  }
                }}
                onChange={(e) => {
                  const next = workingCopy(text, e.target.value);
                  if (next.length > limit || enc(next).length > limit) {
                    invalid(14);
                    return;
                  }
                  invalidateResult();
                  edit(next);
                }}
              />
              <div className="row between">
                <span>
                  {length.toLocaleString(lang === "ID" ? "id-ID" : "en-US")}{" "}
                  {t("byte", length === 1 ? "byte" : "bytes")} ·{" "}
                  {t("maks.", "max.")} 10 MiB
                </span>
                {edited ? (
                  <button
                    className="quiet dp-restore"
                    onClick={() => {
                      if (
                        confirm(
                          t(
                            "Kembali ke dokumen asli?",
                            "Restore original document?",
                          ),
                        )
                      ) {
                        invalidateResult();
                        edit(original);
                      }
                    }}
                  >
                    <RotateCcw />
                    {t("Kembali ke asli", "Restore original")}
                  </button>
                ) : (
                  <span>
                    {dirty
                      ? t("Belum disimpan", "Unsaved")
                      : source
                        ? t("Sumber asli", "Original source")
                        : ""}
                  </span>
                )}
              </div>
            </div>
            <div className="row between dp-submit-tools">
              <details className="dp-settings" open={!!badTarget || undefined}>
                <summary>
                  {t("Anggaran konteks", "Context budget")}
                  {target && " · " + target}
                </summary>
                <label className="target">
                  {t("Target token", "Token budget")}
                  <input
                    id="heavy-budget"
                    type="number"
                    min={1}
                    step={1}
                    value={target}
                    placeholder={t("Opsional", "Optional")}
                    aria-invalid={badTarget}
                    aria-describedby={
                      badTarget ? "budget-error" : "budget-help"
                    }
                    onChange={(e) => {
                      invalidateResult();
                      budget(e.target.value);
                    }}
                  />
                </label>
                <small id="budget-help">
                  {t(
                    "Jika diisi, setiap tahap yang melampaui target akan ditandai. Estimasi token berbeda antar-model.",
                    "Set a target to flag stages that exceed it. Token estimates vary across models.",
                  )}
                </small>
              </details>
              <button
                className="primary"
                disabled={!text.trim() || badTarget}
                onClick={() => compile()}
              >
                {t("Validasi & Kompilasi", "Validate & Compile")}
                <ArrowRight />
              </button>
            </div>
            <small>
              {t("Bahasa paket", "Package language")} · <strong>{lang}</strong>{" "}
              ·{" "}
              {t(
                "Pilih ID atau EN sebelum kompilasi. Isi sumber tidak diterjemahkan.",
                "Select ID or EN before compiling. Source text stays in its original language.",
              )}
            </small>
            {stale && (
              <p role="status">
                {t(
                  "Hasil sebelumnya kedaluwarsa. Validasi dan kompilasi ulang sebelum mengunduh.",
                  "Previous results are out of date. Validate and compile again before downloading.",
                )}
              </p>
            )}
            {badTarget && (
              <p className="error" id="budget-error" role="alert">
                {t(
                  "Masukkan bilangan bulat positif.",
                  "Enter a positive whole number.",
                )}
              </p>
            )}
          </section>
          <aside className="stack">
            <section className="panel guide stack">
              <h2>
                <BookOpen />
                {t("Belum punya MASTER.md?", "Need a MASTER.md?")}
              </h2>
              <p>
                {t(
                  "Muat contoh untuk melihat format DPIS 1.0. Untuk prompt bebas, salin petunjuk ini lalu berikan bersama teks asli kepada AI pilihan Anda. Impor MASTER.md hasilnya dan jalankan validasi.",
                  "Load the example to see DPIS 1.0. For free-form prompts, copy these instructions and give them to your chosen AI with the original text. Import the resulting MASTER.md and validate it.",
                )}
              </p>
              {standard}
              <small>
                {t(
                  "Hanya petunjuk yang disalin. Periksa kebijakan privasi AI sebelum berbagi dokumen. Bandingkan hasilnya dengan teks asli untuk menemukan isi yang terlewat.",
                  "Only instructions are copied. Check the AI service’s privacy policy before sharing. Compare the result with the original to catch omissions.",
                )}
              </small>
            </section>
            <section className="panel stack">
              <h2>
                <HardDrive />
                {t("Draf lokal", "Local draft")}
              </h2>
              <button disabled={!text} onClick={() => local("save")}>
                <Save />
                {t("Simpan draf di browser", "Save draft in browser")}
              </button>
              <div className="row between draft-buttons">
                <button onClick={() => local("load")}>
                  <FolderOpen />
                  {t("Muat draf", "Load draft")}
                </button>
                <button onClick={() => local("delete")}>
                  <Trash2 />
                  {t("Hapus draf", "Delete draft")}
                </button>
              </div>
              <small>
                {t(
                  "Satu draf per mode di profil browser ini. Menyimpan akan menimpa draf sebelumnya. Draf tidak disinkronkan atau dienkripsi oleh aplikasi. Siapa pun yang memakai profil ini dapat membaca atau menghapusnya.",
                  "One draft per mode in this browser profile. Saving replaces the previous draft. The app does not sync or encrypt drafts. Anyone using this profile can read or delete them.",
                )}
              </small>
            </section>
          </aside>
        </fieldset>
      )}
      {step === 1 && (
        <section className="panel dp-field stack" aria-busy={!!stage}>
          {stage ? (
            <div className="row between" role="status">
              <h2>
                <LoaderCircle className="heavy-spin" />
                {t(...stages[stage])}…
              </h2>
              <button
                onClick={() => {
                  cancel();
                  go(0);
                  notify(
                    t(
                      "Pemrosesan dibatalkan. Dokumen tetap tersedia.",
                      "Processing cancelled. Your document is still available.",
                    ),
                  );
                }}
              >
                <X />
                {t("Batal", "Cancel")}
              </button>
            </div>
          ) : (
            <>
              {diff && (
                <>
                  <h2>{t("Tinjau perubahan", "Review changes")}</h2>
                  <p>
                    {t("REQ yang berubah", "Changed REQs")} ·{" "}
                    {diff.changed.length}
                  </p>
                  {diff.changed.length > 0 && (
                    <TextPages text={diff.changed.join(", ")} />
                  )}
                  <small>
                    {t(
                      "− dihapus · + ditambahkan. Tinjau perbedaan sebelum menyetujui.",
                      "− removed · + added. Review the differences before confirming.",
                    )}
                  </small>
                  <div className="diff">
                    <Pages count={diff.parts.length} size={10}>
                      {(a, b) =>
                        diff.parts.slice(a, b).map((part, i) => (
                          <div
                            key={a + i}
                            className={part.type === "+" ? "added" : "removed"}
                          >
                            <strong>
                              {part.type}{" "}
                              {part.type === "+"
                                ? t("Ditambahkan", "Added")
                                : t("Dihapus", "Removed")}
                            </strong>
                            <TextPages text={part.text} />
                          </div>
                        ))
                      }
                    </Pages>
                  </div>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => consent(e.target.checked)}
                    />
                    {t(
                      "Saya mengonfirmasi semua perubahan, termasuk REQ yang dihapus atau diubah.",
                      "I confirm all changes, including removed or changed REQs.",
                    )}
                  </label>
                  <div className="row between">
                    {back}
                    <button
                      className="primary"
                      disabled={!confirmed}
                      onClick={() => compile(true)}
                    >
                      {t("Validasi & Kompilasi", "Validate & Compile")}
                      <ArrowRight />
                    </button>
                  </div>
                </>
              )}
              {diagnostics.length > 0 && (
                <>
                  <h2>
                    {product
                      ? t("Tinjau peringatan", "Review warnings")
                      : t(
                          "Dokumen perlu diperbaiki",
                          "Please fix the document",
                        )}
                  </h2>
                  <div className="diagnostics">
                    <p role="alert">
                      {errors}{" "}
                      {t("kesalahan", errors === 1 ? "error" : "errors")} ·{" "}
                      {warnings}{" "}
                      {t("peringatan", warnings === 1 ? "warning" : "warnings")}
                    </p>
                    {issues && (
                      <>
                        <strong>Open Issues</strong>
                        <TextPages text={issues} />
                      </>
                    )}
                    <Pages count={diagnostics.length}>
                      {(a, b) =>
                        diagnostics.slice(a, b).map((d, i) => (
                          <p key={i}>
                            <strong>
                              {d.severity === "WARNING"
                                ? t("Peringatan", "Warning")
                                : d.severity === "BLOCKER"
                                  ? t("Penghambat", "Blocker")
                                  : t("Kesalahan", "Error")}
                            </strong>{" "}
                            · {describe(d, lang)}
                          </p>
                        ))
                      }
                    </Pages>
                  </div>
                  {product ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={ack}
                        onChange={(e) => accept(e.target.checked)}
                      />
                      {t(
                        "Saya sudah meninjau peringatan.",
                        "I have reviewed the warnings.",
                      )}
                    </label>
                  ) : repairable ? (
                    <>
                      <p>
                        {t(
                          "Sunting salinan kerja sendiri atau salin petunjuk beserta diagnosis untuk AI pilihan Anda. Bagikan MASTER.md hanya jika sesuai dengan kebijakan privasi layanan itu. Impor perbaikan lalu validasi ulang. Sumber asli tetap disimpan.",
                          "Edit the working copy yourself or copy the instructions and diagnostics for an AI of your choice. Only share MASTER.md if the service’s privacy policy suits you. Import the correction and validate again. The original is retained.",
                        )}
                      </p>
                      <div className="row">
                        <CopyBtn
                          active={active}
                          label={t(
                            "Salin Prompt Perbaikan",
                            "Copy Repair Prompt",
                          )}
                          text={repair(diagnostics, lang)}
                        />
                        <input
                          type="file"
                          hidden
                          ref={picker}
                          accept=".md,.txt"
                          onChange={(e) => {
                            const file = e.currentTarget.files?.[0];
                            e.currentTarget.value = "";
                            if (file) void pick(file, true);
                          }}
                        />
                        <button
                          disabled={busyFile}
                          onClick={() => picker.current?.click()}
                        >
                          <FileUp />
                          {t("Impor perbaikan", "Import correction")}
                        </button>
                        {standard}
                      </div>
                    </>
                  ) : null}
                </>
              )}
              {product && (
                <>
                  <div className="row between">
                    <h2>
                      <CircleCheck />
                      {t("Tinjau paket", "Review package")}
                    </h2>
                    <button
                      disabled={!canDownload}
                      className="primary"
                      onClick={() => move(2)}
                    >
                      {titles[2]}
                      <ArrowRight />
                    </button>
                  </div>
                  <Review p={product} />
                </>
              )}
              {!diff && (
                <div className="row between">
                  {back}
                  {product ? (
                    <button disabled={!canDownload} onClick={() => move(2)}>
                      {t("Lanjut ke unduhan", "Continue to downloads")}
                      <ArrowRight />
                    </button>
                  ) : (
                    <button onClick={() => compile()}>
                      {t("Coba lagi", "Try again")}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}
      {step === 2 && product && canDownload && (
        <section className="panel dp-field stack">
          <div>
            <h2>
              <CircleCheck />
              {t("Paket siap diunduh", "Package ready to download")}
            </h2>
            <p>
              {t(
                "Unduh kedua berkas secara terpisah. Lokasi simpan mengikuti pengaturan browser.",
                "Download both files separately. Your browser settings determine where they are saved.",
              )}
            </p>
          </div>
          <div className="files">
            <div className="stack">
              <FileArchive />
              <h3>PAKET_PENGARAHAN.zip</h3>
              <p>
                {Object.keys(product.files).length} {t("berkas", "files")} ·{" "}
                {product.milestones.length}{" "}
                {t(
                  "milestone",
                  product.milestones.length === 1 ? "milestone" : "milestones",
                )}{" "}
                · {product.lang}
              </p>
              <button
                className="primary"
                disabled={downloading}
                onClick={() => download(false)}
              >
                <Download />
                {t("Unduh ZIP Milestone", "Download Milestone ZIP")}
              </button>
            </div>
            <div className="stack">
              <FileText />
              <h3>PROMPT_EKSEKUSI.txt</h3>
              <p>
                {t(
                  "Identik dengan EXECUTION_PROMPT.txt di ZIP.",
                  "Identical to EXECUTION_PROMPT.txt in the ZIP.",
                )}
              </p>
              <button
                className="primary"
                disabled={downloading}
                onClick={() => download(true)}
              >
                <Download />
                {t("Unduh Prompt Eksekusi", "Download Execution Prompt")}
              </button>
            </div>
          </div>
          <div className="row between">
            <h3>{t("Prompt eksekusi", "Execution prompt")}</h3>
            <CopyBtn
              active={active}
              text={product.execution}
              label={t("Salin Prompt Eksekusi", "Copy Execution Prompt")}
            />
          </div>
          <pre className="preview">{product.execution}</pre>
          <small className="sha">SHA-256 ZIP · {product.sha256}</small>
          <p>
            {t(
              "Ekstrak ZIP ke subfolder kosong di proyek, lalu berikan isi TXT kepada agen yang dapat membaca folder tersebut.",
              "Extract the ZIP into an empty project subfolder, then give the TXT contents to an agent with access to that folder.",
            )}
          </p>
          <div className="row between">
            <button onClick={() => move(1)}>
              <ArrowLeft />
              {t("Tinjau paket", "Review package")}
            </button>
            {back}
          </div>
        </section>
      )}
    </main>
  );
}
