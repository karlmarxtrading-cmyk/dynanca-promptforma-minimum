import {
  Component,
  Suspense,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, Copy, X } from "lucide-react";
import type { Lang } from "./engine/schema";
import edu from "./education.json";

export const advice = edu.map((s) => s.split("||"));
type Translate = (id: string, en: string) => string;
export const UI = createContext<{
  lang: Lang;
  t: Translate;
  notify: (message: string) => void;
}>({ lang: "ID", t: (id) => id, notify: () => {} });
export const useUi = () => useContext(UI);

// A failed optional chunk must not unmount the other mode's unsaved editor.
export class ModuleBoundary extends Component<{
  children: ReactNode;
  fallback?: ReactNode;
}> {
  static contextType = UI;
  declare context: React.ContextType<typeof UI>;
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { t } = this.context;
    if (this.state.failed)
      return (
        <>
          <p className="error" role="alert">
            {t(
              "Bagian ini tidak dapat dimuat. Simpan pekerjaan yang masih terbuka sebelum memuat ulang halaman.",
              "This section could not load. Save any open work before reloading the page.",
            )}
          </p>
          {this.props.fallback}
        </>
      );
    return (
      <Suspense fallback={<p role="status">{t("Memuat…", "Loading…")}</p>}>
        {this.props.children}
      </Suspense>
    );
  }
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useUi();
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row between">
        <h2>{title}</h2>
        <button
          className="quiet icon"
          type="button"
          aria-label={t("Tutup", "Close")}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function CopyBtn({
  active = true,
  text,
  label,
  disabled = false,
  className = "",
}: {
  active?: boolean;
  text: string;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useUi();
  const [fallback, setFallback] = useState(false);
  const [copied, setCopied] = useState(false);
  const pending = useRef(0);
  useLayoutEffect(() => {
    setCopied(false);
    setFallback(false);
    return () => {
      pending.current++;
    };
  }, [text, active]);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);
  async function copy() {
    const id = ++pending.current;
    if (!active || disabled) return;
    try {
      // An OS can convert LF to CRLF in native text. Keep a byte-exact web
      // representation alongside standard text when the browser supports it.
      if (
        text.includes("\n") &&
        typeof ClipboardItem !== "undefined" &&
        ClipboardItem.supports?.("web text/plain")
      ) {
        const blob = new Blob([text], {
          type: "text/plain",
          endings: "transparent",
        });
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "text/plain": blob, "web text/plain": blob }),
          ]);
        } catch {
          if (id !== pending.current) return;
          await navigator.clipboard.writeText(text);
        }
      } else {
        await navigator.clipboard.writeText(text);
      }
      if (id === pending.current) setCopied(true);
    } catch {
      if (id === pending.current) setFallback(true);
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={copy}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? t("Disalin", "Copied") : label}
      </button>
      {fallback && (
        <Modal title={label} close={() => setFallback(false)}>
          <p>
            {t(
              "Pilih teks dan salin secara manual.",
              "Select the text and copy it manually.",
            )}
          </p>
          <textarea
            aria-label={label}
            readOnly
            autoFocus
            rows={6}
            ref={(el) => {
              el?.select();
            }}
            onFocus={(e) => e.currentTarget.select()}
            value={text}
          />
        </Modal>
      )}
    </>
  );
}
