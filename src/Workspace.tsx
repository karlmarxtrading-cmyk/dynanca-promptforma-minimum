import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  CircleCheck,
  Clipboard,
  Download,
  FileArchive,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  HardDrive,
  LockKeyhole,
  RotateCcw,
  Save,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import { CopyBtn, useUi } from "./ui";
import { dec, enc, limit } from "./engine/document";
import type { Briefing } from "./engine/briefing";
import { draft, type Draft } from "./drafts";
import "./workspace.css";

type Source = Pick<Draft, "original" | "kind">;
const stages: Record<string, [string, string]> = {
  parse: ["Membaca instruksi", "Reading instructions"],
  map: ["Menyusun milestone", "Organizing milestones"],
  zip: ["Membuat paket", "Building package"],
  verify: ["Memeriksa isi paket", "Verifying package contents"],
};
const failures: Record<string, [string, string]> = {
  EMPTY: ["Masukkan prompt terlebih dahulu.", "Enter a prompt first."],
  LIMIT: [
    "Ukuran prompt melebihi batas 10 MiB.",
    "Your prompt exceeds the 10 MiB limit.",
  ],
  ENCODING: [
    "Pilih berkas .md atau .txt berformat UTF-8.",
    "Choose a UTF-8 .md or .txt file.",
  ],
  FILE_EMPTY: [
    "Berkas ini kosong. Pilih berkas lain.",
    "This file is empty. Choose another file.",
  ],
  PACKAGE_LIMIT: [
    "Paket melebihi batas 10.000 berkas atau 100 MiB.",
    "The package exceeds 10,000 files or 100 MiB.",
  ],
  WORKER: [
    "Pemroses di browser gagal dimuat. Periksa koneksi lalu coba lagi.",
    "The browser could not load the processor. Check your connection and try again.",
  ],
  "COMP-001": [
    "Sebagian instruksi belum terpetakan. Coba proses ulang.",
    "Some instructions could not be mapped. Please try again.",
  ],
  "COMP-002": [
    "Isi paket gagal diverifikasi. Coba proses ulang.",
    "The package contents could not be verified. Please try again.",
  ],
  "COMP-003": [
    "Pemrosesan terhenti. Prompt Anda tetap di editor. Coba lagi.",
    "Processing stopped. Your prompt is still in the editor. Please retry.",
  ],
};

export function Workspace({ active }: { active: boolean }) {
  const { lang, t, notify } = useUi();
  const [source, setSource] = useState<Source>();
  const [text, edit] = useState("");
  const [dirty, setDirty] = useState(false);
  const [product, show] = useState<Briefing>();
  const [stage, progress] = useState("");
  const [error, fail] = useState("");
  const [busyFile, setBusyFile] = useState(false);
  const [downloading, saving] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const worker = useRef<Worker | null>(null);
  const run = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLElement>(null);
  const urls = useRef(new Set<string>());
  const original = useMemo(
    () => (source ? dec(source.original) : ""),
    [source],
  );
  const length = useMemo(() => enc(text).length, [text]);
  const edited = !!source && original !== text;

  const busy = !!stage || busyFile || downloading;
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
  useLayoutEffect(() => {
    if (!active) cancel();
  }, [active, cancel]);
  useEffect(() => {
    if (product) {
      results.current?.focus({ preventScroll: true });
      results.current?.scrollIntoView({ block: "nearest" });
    }
  }, [product]);

  function reset() {
    cancel();
    show(undefined);
    setDownloadError("");
    fail("");
  }

  function invalid(code: string) {
    reset();
    fail(t(...(failures[code] ?? failures["COMP-003"])));
  }

  function replace(
    bytes: Uint8Array,
    kind: Draft["kind"],
    active?: string,
    unsaved = false,
  ) {
    if (bytes.length > limit) {
      invalid("LIMIT");
      return;
    }
    let value: string;
    try {
      value = dec(bytes);
    } catch {
      invalid("ENCODING");
      return;
    }
    if (bytes.length && !(active ?? value).trim()) {
      invalid("FILE_EMPTY");
      return;
    }
    if (
      dirty &&
      text &&
      !confirm(
        t("Ganti perubahan yang belum disimpan?", "Replace unsaved changes?"),
      )
    )
      return;
    reset();
    setSource(bytes.length ? { original: bytes, kind } : undefined);
    edit(active ?? value);
    setDirty(unsaved);
  }
  async function pick(file: File) {
    const match = /\.(md|txt)$/i.exec(file.name);
    if (!match) {
      invalid("ENCODING");
      return;
    }
    if (file.size > limit) {
      invalid("LIMIT");
      return;
    }
    if (!file.size) {
      invalid("FILE_EMPTY");
      return;
    }
    const id = run.current;
    setBusyFile(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (run.current !== id) return;
      replace(bytes, match[1].toLowerCase() as "md" | "txt");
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
      if (value) replace(enc(value), "paste", undefined, true);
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
        "light",
        op,
        op === "save" ? { ...snapshot, text, target: "" } : undefined,
      );
      if (run.current !== id) return;
      if (op === "load") {
        if (value) replace(value.original, value.kind, value.text);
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

  function compile() {
    notify("");
    if (!text.trim()) {
      invalid("EMPTY");
      editor.current?.focus();
      return;
    }
    if (length > limit) {
      invalid("LIMIT");
      return;
    }
    reset();
    const id = ++run.current;
    try {
      if (run.current !== id) return;
      progress("parse");
      const w = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onmessageerror = w.onerror = () => {
        if (run.current === id) invalid("WORKER");
      };
      w.onmessage = ({ data }) => {
        if (run.current !== id) return;
        if (data.stage && stages[data.stage]) {
          progress(data.stage);
          return;
        }
        if (data.error || !data.result) {
          invalid(data.error ?? "COMP-003");
          return;
        }
        cancel();
        show(data.result);
      };
      // Preserve exact import bytes until edited. Deleted text stays out of exports.
      w.postMessage({
        original: source && !edited ? source.original : enc(text),
        active: text,
        kind: source?.kind ?? "paste",
        lang,
      });
    } catch {
      if (run.current === id) {
        cancel();
        invalid("WORKER");
      }
    }
  }

  function download(txt: boolean) {
    if (!active || !product || busy) return;
    const id = run.current;
    saving(true);
    setDownloadError("");
    fail("");
    try {
      if (id !== run.current) return;
      const bytes = txt ? product.txt : product.zip;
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
      setDownloadError(
        t("Unduhan gagal. Coba lagi.", "Download failed. Please retry."),
      );
    } finally {
      saving(false);
    }
  }
  const count = product?.milestones.length ?? 0;
  const zipLabel = t(
    "Unduh Paket Pengarahan (.zip)",
    "Download Briefing Package (.zip)",
  );
  const txtLabel = t(
    "Unduh Prompt Eksekusi (.txt)",
    "Download Execution Prompt (.txt)",
  );

  return (
    <main className="work">
      <div className="row between page-title">
        <h1>{t("Ruang kerja", "Workspace")}</h1>
        <p className="privacy">
          <LockKeyhole />
          {t(
            "Isi prompt tetap di browser ini",
            "Your prompt stays in this browser",
          )}
        </p>
      </div>
      <div className="compose panel">
        <section className="field stack">
          <div className="row between">
            <label htmlFor="prompt">{t("Prompt Anda", "Your prompt")}</label>
            <div className="row tools">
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
              <button disabled={busy} onClick={() => picker.current?.click()}>
                <FileUp />
                {t("Impor MD / TXT", "Import MD / TXT")}
              </button>
              <button disabled={busy} onClick={paste}>
                <Clipboard />
                {t("Tempel", "Paste")}
              </button>
              {text ? (
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => replace(new Uint8Array(), "paste")}
                >
                  <FilePlus2 />
                  {t("Baru", "New")}
                </button>
              ) : (
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() =>
                    replace(
                      enc(
                        t(
                          "Buat API untuk daftar produk. Setelah API siap, tampilkan daftar produk di halaman katalog. Jangan ubah fitur login.",
                          "Build an API for the product list. Once the API is ready, show the products on the catalog page. Keep sign-in unchanged.",
                        ),
                      ),
                      "paste",
                    )
                  }
                >
                  <BookOpen />
                  {t("Contoh", "Example")}
                </button>
              )}
            </div>
          </div>
          <div className="editor">
            <textarea
              id="prompt"
              ref={editor}
              readOnly={busy}
              value={text}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              placeholder={t(
                "Tulis atau tempel prompt di sini. Bisa berupa catatan, daftar tugas, tabel, atau Markdown.",
                "Write or paste your prompt here. Notes, task lists, tables, and Markdown all work.",
              )}
              onPaste={(e) => {
                if (!text && !busy) {
                  const value = e.clipboardData.getData("text/plain");
                  if (value) {
                    e.preventDefault();
                    replace(enc(value), "paste", undefined, true);
                  }
                }
              }}
              onChange={(e) => {
                reset();
                edit(e.target.value);
                setDirty(true);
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
                  className="quiet restore"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Kembali ke prompt asli?",
                          "Restore the original prompt?",
                        ),
                      )
                    ) {
                      reset();
                      edit(original);
                      setDirty(true);
                    }
                  }}
                >
                  <RotateCcw />
                  {t("Kembali ke asli", "Restore original")}
                </button>
              ) : dirty ? (
                t("Belum disimpan", "Unsaved")
              ) : null}
            </div>
          </div>
          {(error || length > limit) && (
            <p role="alert" className="error">
              {error || t(...failures.LIMIT)}
            </p>
          )}
          <div className="row between submit-tools">
            {stage ? (
              <>
                <span className="row" role="status">
                  <LoaderCircle className="spin" />
                  {t(...stages[stage])}…
                </span>
                <button onClick={cancel}>{t("Batal", "Cancel")}</button>
              </>
            ) : (
              <>
                <p>
                  {t("Bahasa paket", "Package language")} ·{" "}
                  <strong>{lang}</strong>
                </p>
                <button className="primary" disabled={busy} onClick={compile}>
                  {t("Pecah Menjadi Milestone", "Split into Milestones")}
                  <ArrowRight />
                </button>
              </>
            )}
          </div>
        </section>
        <section
          className="results"
          aria-labelledby="output"
          ref={results}
          tabIndex={-1}
        >
          {product ? (
            <>
              <div className="row between">
                <h2 id="output">
                  <CircleCheck />
                  {count}{" "}
                  {t(
                    "milestone siap",
                    count === 1 ? "milestone ready" : "milestones ready",
                  )}
                </h2>
                <span>{product.lang}</span>
              </div>
              <ol className="milestones">
                {product.milestones.map(({ id, title, dependencies }) => (
                  <li key={id}>
                    <code>{id}</code>
                    <div>
                      {title}
                      {dependencies.length > 0 && (
                        <small>
                          {t("Setelah", "After")} {dependencies.join(", ")}
                        </small>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {product.noteCount > 0 && (
                <p className="notice">
                  {product.noteCount}{" "}
                  {t(
                    "catatan klarifikasi atau anggaran disertakan dalam paket.",
                    product.noteCount === 1
                      ? "clarification or budget note included in the package."
                      : "clarification or budget notes included in the package.",
                  )}
                </p>
              )}
              <div className="downloads">
                {downloadError && (
                  <p className="error" role="alert">
                    {downloadError}
                  </p>
                )}
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => download(false)}
                >
                  <Download /> {zipLabel}
                </button>
                <button disabled={busy} onClick={() => download(true)}>
                  <Download /> {txtLabel}
                </button>
              </div>
              <p>
                {t(
                  "Ekstrak ZIP, lalu berikan isi TXT kepada agen AI yang dapat membaca hasil ekstraksi.",
                  "Extract the ZIP and give the TXT prompt to an AI agent with access to the extracted files.",
                )}
              </p>
              <details>
                <summary>
                  {t("Lihat prompt eksekusi", "View execution prompt")}
                </summary>
                <pre>{dec(product.txt)}</pre>
                <CopyBtn
                  active={active}
                  text={dec(product.txt)}
                  label={t("Salin Prompt Eksekusi", "Copy Execution Prompt")}
                />
              </details>
            </>
          ) : (
            <div className="output-guide">
              <img src="/documents.svg" width="130" height="100" alt="" />
              <h2 id="output">{t("Hasil pemecahan", "Milestone output")}</h2>
              <p>
                {t(
                  "Ringkasan milestone dan dua unduhan akan muncul di sini.",
                  "Your milestone summary and two downloads will appear here.",
                )}
              </p>
              <div>
                <FileArchive />
                <div>
                  <h3>
                    {t("Paket pengarahan", "Briefing package")} <span>ZIP</span>
                  </h3>
                  <p>
                    {t(
                      "Prompt asli, aturan global, dan instruksi tiap milestone.",
                      "Original prompt, global rules, and instructions for each milestone.",
                    )}
                  </p>
                </div>
              </div>
              <div>
                <FileText />
                <div>
                  <h3>
                    {t("Prompt eksekusi", "Execution prompt")} <span>TXT</span>
                  </h3>
                  <p>
                    {t(
                      "Petunjuk bagi agen AI untuk menjalankan milestone sesuai urutan.",
                      "Instructions for your AI agent to run the milestones in order.",
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
      <details className="drafts">
        <summary>
          <HardDrive /> {t("Draf lokal", "Local draft")} <ChevronDown />
        </summary>
        <div className="row">
          <button
            disabled={busy || !text.trim() || length > limit}
            onClick={() => local("save")}
          >
            <Save />
            {t("Simpan draf di browser", "Save draft in browser")}
          </button>
          <button disabled={busy} onClick={() => local("load")}>
            <FolderOpen />
            {t("Muat draf", "Load draft")}
          </button>
          <button
            disabled={busy}
            className="quiet"
            onClick={() => local("delete")}
          >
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
      </details>
    </main>
  );
}
