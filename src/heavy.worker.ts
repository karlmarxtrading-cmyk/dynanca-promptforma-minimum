import { dec } from "./engine/schema";
import { compile, diffSource, type Input } from "./engine/compile";
self.onmessage = async ({ data }: { data: Input & { diff?: boolean } }) => {
  try {
    if (data.diff) {
      self.postMessage({
        diff: await diffSource(
          typeof data.original === "string"
            ? data.original
            : dec(data.original),
          data.active!,
        ),
      });
      return;
    }
    const result = await compile(data, (s) => self.postMessage({ stage: s }));
    const transfer = result.product
      ? [
          ...new Set(
            [result.product.zip, ...Object.values(result.product.files)].map(
              (b) => b.buffer as ArrayBuffer,
            ),
          ),
        ]
      : [];
    self.postMessage({ result }, { transfer });
  } catch {
    self.postMessage({ error: "COMP-003" });
  }
};
