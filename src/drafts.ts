import type { Input } from "./engine/compile";
import { dec, enc, limit } from "./engine/document";

export type Draft = {
  original: Uint8Array;
  text: string;
  kind: Input["kind"];
  target: string;
};

function validate(v: Draft | undefined) {
  if (
    !v ||
    !(v.original instanceof Uint8Array) ||
    v.original.length > limit ||
    !["md", "txt", "paste"].includes(v.kind) ||
    typeof v.text !== "string" ||
    enc(v.text).length > limit ||
    typeof v.target !== "string"
  )
    throw new Error("draft");
  dec(v.original);
}

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("promptforma-public-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onblocked = () => reject(new Error("blocked"));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function draft(
  mode: "light" | "heavy",
  op: "save" | "load" | "delete",
  value?: Draft,
): Promise<Draft | undefined> {
  if (op === "save") validate(value);
  const db = await connect();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "drafts",
        op === "load" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("drafts");
      const request =
        op === "save"
          ? store.put(value, mode)
          : op === "delete"
            ? store.delete(mode)
            : store.get(mode);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        const v = op === "load" ? request.result : undefined;
        try {
          if (v !== undefined) validate(v);
          resolve(v);
        } catch (e) {
          reject(e);
        }
      };
    });
  } finally {
    db.close();
  }
}
