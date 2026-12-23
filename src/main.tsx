import { lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { CircleHelp, PanelsTopLeft } from "lucide-react";
import type { Lang } from "./engine/schema";
import { UI, ModuleBoundary, useUi, Modal, advice } from "./ui";
import "./style.css";

const Workspace = lazy(() =>
  import("./Workspace").then((m) => ({ default: m.Workspace })),
);
const Heavy = lazy(() => import("./Heavy"));
const HeavyGuide = lazy(() => import("./HeavyGuide"));
const isHeavy = () =>
  location.pathname.replace(/\/$/, "") === "/workspace/heavy";

function Workspaces() {
  const { t, notify } = useUi();
  const [heavy, setHeavy] = useState(isHeavy);
  const [seen, visit] = useState(() => new Set([heavy]));
  // Keep both editors mounted. Hidden workspaces cancel their own pending work.
  function switchMode(next: boolean, historyEvent = false) {
    const path = next ? "/workspace/heavy" : "/workspace";
    if (!historyEvent && isHeavy() !== next) history.pushState(null, "", path);
    visit((old) => new Set(old).add(next));
    setHeavy(next);
    notify("");
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const back = () => void switchMode(isHeavy(), true);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  });
  return (
    <div className="container modes">
      <nav
        className="mode-picker"
        aria-label={t("Mode ruang kerja", "Workspace mode")}
      >
        {[false, true].map((value) => (
          <a
            key={String(value)}
            href={value ? "/workspace/heavy" : "/workspace"}
            aria-current={value === heavy ? "page" : undefined}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
              e.preventDefault();
              void switchMode(value);
            }}
          >
            {value ? "HEAVY" : "LIGHT"}
          </a>
        ))}
      </nav>
      {seen.has(false) && (
        <div hidden={heavy}>
          <ModuleBoundary>
            <Workspace active={!heavy} />
          </ModuleBoundary>
        </div>
      )}
      {seen.has(true) && (
        <div hidden={!heavy}>
          <ModuleBoundary>
            <Heavy active={heavy} />
          </ModuleBoundary>
        </div>
      )}
    </div>
  );
}

function Help({ close }: { close: () => void }) {
  const { lang, t } = useUi();
  const idx = lang === "ID" ? 1 : 2;
  if (isHeavy())
    return (
      <Modal title={t("Panduan HEAVY", "HEAVY guide")} close={close}>
        <ModuleBoundary>
          <HeavyGuide />
        </ModuleBoundary>
      </Modal>
    );
  return (
    <Modal title={t("Bantuan", "Help")} close={close}>
      <div className="help">
        <p>
          {t(
            "Gunakan LIGHT untuk memecah prompt bebas dalam satu langkah. Pilih HEAVY untuk memeriksa dokumen DPIS, persyaratan dan dependensinya.",
            "Use LIGHT to split a free-form prompt in one step. Choose HEAVY to check a DPIS document, its requirements and dependencies.",
          )}
        </p>
        <h3>{t("Dari prompt ke milestone", "From prompt to milestones")}</h3>
        <ol>
          {advice.slice(1, 4).map((a) => (
            <li key={a[0]}>{a[idx]}</li>
          ))}
        </ol>
        {[4, 5, 6, 7].map((i) => (
          <p key={i}>{advice[i][idx]}</p>
        ))}
        <details>
          <summary>{t("Istilah penting", "Key concepts")}</summary>
          {advice.slice(8).map((a) => (
            <p key={a[0]}>
              <strong>{a[0]}</strong> · {a[idx]}
            </p>
          ))}
        </details>
      </div>
    </Modal>
  );
}

function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem("language") === "EN" ? "EN" : "ID";
    } catch {
      return "ID";
    }
  });
  const [help, setHelp] = useState(false);
  const [message, notify] = useState("");
  const t = (id: string, en: string) => (lang === "ID" ? id : en);
  useEffect(() => {
    document.documentElement.lang = lang.toLowerCase();
    try {
      localStorage.setItem("language", lang);
    } catch {
      /* preference is optional */
    }
  }, [lang]);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => notify(""), 4200);
    return () => clearTimeout(id);
  }, [message]);
  return (
    <UI.Provider value={{ lang, t, notify }}>
      <header>
        <div className="topbar">
          <div className="brand">
            <img width="39" height="39" src="/brand.svg" alt="" />
            <div>
              <span>DYNANCA</span>PromptForma
            </div>
          </div>
          <nav aria-label={t("Aplikasi", "Application")}>
            <a
              href="/workspace"
              aria-current="page"
              onClick={(e) => e.preventDefault()}
            >
              <PanelsTopLeft />
              {t("Ruang kerja", "Workspace")}
            </a>
          </nav>
          <div className="right row">
            <div className="languages">
              {(["ID", "EN"] as const).map((l) => (
                <button
                  key={l}
                  aria-pressed={l === lang}
                  onClick={() => setLang(l)}
                >
                  {l}
                </button>
              ))}
            </div>
            <button
              className="quiet"
              onClick={() => setHelp(true)}
              aria-label={t("Bantuan", "Help")}
            >
              <CircleHelp />
              <span>{t("Bantuan", "Help")}</span>
            </button>
          </div>
        </div>
      </header>
      <Workspaces />
      {help && <Help close={() => setHelp(false)} />}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </UI.Provider>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);
