// Local-only resource test. Adapted from the historical 48 and 120 milestone benchmark.
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const { QA_URL = "" } = process.env;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(QA_URL));
const golden = readFileSync(
  new URL("../../contracts/templates/GOLDEN_INPUT_DPIS.md", import.meta.url),
  "utf8",
);
const sha = (b) => createHash("sha256").update(b).digest("hex");
function fixture(n, bytes) {
  const block = golden.slice(
    golden.indexOf("# MILESTONE M01"),
    golden.indexOf("# GLOBAL ACCEPTANCE"),
  );
  const id = (i) => "M" + String(i).padStart(2, "0");
  let more = "";
  for (let i = 2; i < n; i++)
    more += block
      .replace("M01", id(i))
      .replaceAll("M00", id(i - 1))
      .replaceAll("REQ-0006", "REQ-" + (10000 + i))
      .replaceAll("REQ-0007", "REQ-" + (20000 + i))
      .replace("AC-0002", "AC-" + (30000 + i));
  const doc = golden
    .replace("# GLOBAL ACCEPTANCE", more + "# GLOBAL ACCEPTANCE")
    .replace("Scope:", "État 🌐 e\u0301\n\n~~~text\n@text@\n~~~\n\nScope:");
  const line =
    "Keep the source and compare every section with the documented criteria. Verify all references in the final report. ".repeat(
      14,
    ) + "\n";
  const fill = bytes - Buffer.byteLength(doc) + 6;
  return Buffer.from(
    doc.replace(
      "@text@",
      line.repeat(Math.ceil(fill / line.length)).slice(0, fill),
    ),
  );
}
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-precise-memory-info"],
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(60000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  await p.goto(QA_URL);
  await p.locator("#prompt").waitFor();
  const input = p.locator("main:visible input[type=file]");
  for (const ext of ["txt", "md"]) {
    const buffer = Buffer.from(
      "\ufeff# Tujuan \r\n\r\nBuat dokumentasi untuk petani 🍀.\r\n",
    );
    await input.setInputFiles({
      name: "L." + ext,
      mimeType: "text/plain",
      buffer,
    });
    await button("Pecah Menjadi Milestone").click();
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      button("Unduh Paket Pengarahan (.zip)").click(),
    ]);
    const z = unzipSync(readFileSync(await d.path()));
    assert.equal(sha(z["SOURCE/ORIGINAL_PROMPT." + ext]), sha(buffer));
  }
  console.log("LIGHT MD + TXT preserve UTF-8 BOM and CRLF.");
  await p.getByRole("link", { name: "HEAVY" }).click();
  await p.locator("#heavy-prompt").waitFor();
  await input.setInputFiles({
    name: "bad.md",
    mimeType: "text/plain",
    buffer: Buffer.from([255]),
  });
  await p.getByRole("alert").filter({ hasText: "DPIS-013" }).waitFor();
  await input.setInputFiles({
    name: "big.md",
    mimeType: "text/plain",
    buffer: Buffer.alloc(10485761, 65),
  });
  await p.getByRole("alert").filter({ hasText: "DPIS-014" }).waitFor();
  await p.evaluate(() => {
    const W = window.Worker;
    window.Worker = class extends W {
      constructor(...args) {
        super(...args);
        const start = performance.now();
        const times = (window.phases = {});
        this.addEventListener("message", ({ data }) => {
          times[data.stage || "done"] = Math.round(performance.now() - start);
        });
      }
    };
  });
  for (const [n, size] of [
    [2, 0],
    [48, 1048576],
    [120, 10485760],
  ]) {
    const buffer = size ? fixture(n, size) : Buffer.from(golden);
    assert(!size || buffer.length === size);
    const begin = performance.now();
    await input.setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer,
    });
    const next = button("Validasi & Kompilasi");
    await p.waitForFunction(
      (len) => document.querySelector("#heavy-prompt").value.length === len,
      buffer.toString().length,
    );
    const loaded = performance.now();
    await next.click();
    await p.locator(".review").waitFor({ timeout: 180000 });
    const done = performance.now();
    const info = await p.evaluate(() => ({
      workerMs: window.phases,
      mainHeap: performance.memory.usedJSHeapSize,
    }));
    await p.locator(".check:visible input").first().check();
    await button("Lanjut ke unduhan").click();
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      button("Unduh ZIP Milestone").click(),
    ]);
    const zip = readFileSync(await dl.path()),
      z = unzipSync(zip);
    assert.equal(sha(z["SOURCE/ORIGINAL_PROMPT.txt"]), sha(buffer));
    assert.equal(JSON.parse(Buffer.from(z["MANIFEST.json"])).order.length, n);
    console.log(
      JSON.stringify({
        size: buffer.length,
        n,
        importMs: Math.round(loaded - begin),
        clickToReviewMs: Math.round(done - loaded),
        zip: zip.length,
        ...info,
      }),
    );
    await button("Edit salinan kerja").click();
    p.once("dialog", (d) => d.accept());
    await button("Baru").click();
    await p.waitForFunction(
      () => document.querySelector("#heavy-prompt").value === "",
    );
  }
} finally {
  await browser.close();
}
