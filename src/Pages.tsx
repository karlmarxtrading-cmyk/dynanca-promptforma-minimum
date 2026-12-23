import { useState, type ReactNode } from "react";
import { useUi } from "./ui";

// Bound both the number of elements and the amount of text mounted for review.
export function Pages({
  count,
  size = 30,
  children,
}: {
  count: number;
  size?: number;
  children: (start: number, end: number) => ReactNode;
}) {
  const { t } = useUi();
  const [index, set] = useState(0);
  const start = index < count ? index : 0;
  const end = Math.min(count, start + size);
  return (
    <>
      {count > size && (
        <div className="row pager">
          <button disabled={!start} onClick={() => set(start - size)}>
            {t("Sebelumnya", "Previous")}
          </button>
          <span role="status">
            {start + 1}–{end} / {count}
          </span>
          <button disabled={end >= count} onClick={() => set(end)}>
            {t("Berikutnya", "Next")}
          </button>
        </div>
      )}
      {children(start, end)}
    </>
  );
}

export function TextPages({ text }: { text: string }) {
  const boundary = (n: number) =>
    n > 0 && /[\uDC00-\uDFFF]/.test(text.charAt(n)) ? n - 1 : n;
  return (
    <Pages count={text.length} size={24000}>
      {(a, b) => <pre>{text.slice(boundary(a), boundary(b))}</pre>}
    </Pages>
  );
}
