import { compileBriefing } from "./engine/briefing";
import type { Input } from "./engine/compile";

self.onmessage = async ({ data }: { data: Input }) => {
  try {
    const result = await compileBriefing(data, (stage) =>
      self.postMessage({ stage }),
    );
    self.postMessage(
      { result },
      { transfer: [result.zip.buffer, result.txt.buffer] },
    );
  } catch (e) {
    const code = e instanceof Error ? e.message : "";
    self.postMessage({
      error: /^(EMPTY|LIMIT|PACKAGE_LIMIT|ENCODING|COMP-00[12])$/.test(code)
        ? code
        : "COMP-003",
    });
  }
};
