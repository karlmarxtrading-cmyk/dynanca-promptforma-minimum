import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { unzipSync } from "fflate";
import { chromium } from "playwright";

const { QA_URL = "" } = process.env;
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(QA_URL))
  throw Error("Set QA_URL to http://127.0.0.1:PORT.");
const { origin } = new URL(QA_URL);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (name) =>
  readFileSync(
    new URL("../../contracts/templates/" + name, import.meta.url),
    "utf8",
  );
const key = randomUUID();
const filename = randomUUID() + ".md";
const correctionName = randomUUID() + ".txt";
const light = "Buat panduan untuk " + key + ". Pertahankan teks asli.";
const preview = [
  "**" + key + "**",
  "[Reference](https://example.invalid/doc)",
  "![Example](https://example.invalid/image.png)",
  '<img alt="raw HTML" src="https://example.invalid/example.png">',
  '<a href="https://example.invalid/">HTML</a>',
].join("\n\n");
const active = read("GOLDEN_INPUT_DPIS.md").replace(
  "Project:",
  preview + "\n\nProject:",
);
const original = active
  .replace("Open Issues\nNONE", "Open Issues\n- Ask " + key)
  .replace("REF: REQ-0003", "REF: REQ-9876");
const sensitive = [
  key,
  filename,
  correctionName,
  sha(light),
  sha(original),
  sha(active),
  "REQ-9876",
  "PROJECT_MEMORY/",
  "sourceSha256",
  "PAKET_PENGARAHAN.zip",
  "PROMPT_EKSEKUSI.txt",
];
const assets = new Set(
  readdirSync(new URL("../../public/build/assets/", import.meta.url)).map(
    (name) => "/build/assets/" + name,
  ),
);
const allowed = new Set([
  "/",
  "/workspace",
  "/brand.svg",
  "/documents.svg",
  "/workspace/heavy",
  ...assets,
]);
let stage = "start Chrome";
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    acceptDownloads: true,
    serviceWorkers: "block",
  });
  // Reject any non-local request before it leaves the browser, including
  // resource loads from the document preview. Never print headers or bodies.

  const observed = [],
    violations = [],
    consoleMessages = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const isRead =
      req.method() === "GET" &&
      !req.postDataBuffer() &&
      allowed.has(url.pathname);
    const clean =
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      url.origin === origin;
    const fields = req.url() + JSON.stringify(await req.allHeaders());
    if (
      !clean ||
      !isRead ||
      sensitive.some((value) => fields.includes(value))
    ) {
      violations.push(stage);
      return route.abort();
    }
    observed.push({ path: url.pathname, fields });
    await route.continue();
  });
  await context.routeWebSocket("**/*", (ws) => {
    violations.push(stage);
    void ws.close();
  });
  await context.addInitScript(() => {
    let clipboard = "";
    window.qaClipboardReady = false;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        readText: async () => clipboard,
        writeText: async (text) => {
          clipboard = text;
          window.qaClipboardReady = !!text;
        },
        write: async (items) => {
          const item = items[0];
          const plain = await (await item.getType("text/plain")).text();
          clipboard = item.types.includes("web text/plain")
            ? await (await item.getType("web text/plain")).text()
            : plain;
          if (clipboard !== plain.replaceAll("\r\n", "\n"))
            window.qaClipboardMismatch = true;
          window.qaClipboardReady = !!clipboard;
        },
      },
    });
  });
  const page = await context.newPage();
  page.on("console", (m) => consoleMessages.push(m.text()));
  page.on("pageerror", () => violations.push(stage));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  async function copy(label) {
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await click(label);
    await page.waitForFunction(() => window.qaClipboardReady === true);
    const value = await clipboard();
    stage = "copied " + label;
    return value;
  }
  async function download(label, filename) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click(label),
    ]);
    assert.equal(download.suggestedFilename(), filename);
    return readFileSync(await download.path());
  }
  async function packageFiles(zipLabel, textLabel, source) {
    const zip = await download(zipLabel, "PAKET_PENGARAHAN.zip");
    const text = await download(textLabel, "PROMPT_EKSEKUSI.txt");
    const files = unzipSync(zip);
    const manifest = JSON.parse(Buffer.from(files["MANIFEST.json"]).toString());
    assert.ok(text.equals(files["EXECUTION_PROMPT.txt"]));
    assert.equal(manifest.sourceSha256, sha(source));
    assert.equal(sha(files[manifest.sourcePath]), sha(source));
    assert.ok(text.toString().includes("sourceSha256 = " + sha(source)));
    sensitive.push(
      sha(zip),
      sha(text),
      zip.toString("base64").slice(0, 48),
      text.toString().slice(0, 40),
    );
    return { zip, text, files, manifest };
  }

  stage = "public root";
  await page.goto(origin);
  await page.waitForURL(origin + "/workspace");
  await page.locator("#prompt").waitFor();
  stage = "LIGHT paste and compile";
  await page.evaluate((text) => navigator.clipboard.writeText(text), light);
  await click("Tempel");
  assert.equal(await page.locator("#prompt").inputValue(), light);
  await click("Pecah Menjadi Milestone");
  const first = await packageFiles(
    "Unduh Paket Pengarahan (.zip)",
    "Unduh Prompt Eksekusi (.txt)",
    light,
  );

  stage = "HEAVY standardization";
  await page.getByRole("link", { name: "HEAVY" }).click();
  const editor = page.locator("#heavy-prompt");
  await editor.waitFor();
  assert.equal(await editor.inputValue(), "");
  assert.equal(
    await copy("Salin Prompt Standardisasi"),
    read("STANDARDIZATION_PROMPT_ID.txt"),
  );
  await click("EN");
  assert.equal(
    await copy("Copy Standardization Prompt"),
    read("STANDARDIZATION_PROMPT_EN.txt"),
  );
  const upload = (name, source) =>
    page.locator('.dp-work input[type="file"]').setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
  stage = "HEAVY invalid import and repair";
  await upload(filename, original);
  await click("Validate & Compile");
  await page.getByText(/Resolve open issues before export/).waitFor();
  const blocked = page.locator(".dp-work .steps button").last();
  assert.ok(await blocked.isDisabled());
  assert.ok((await page.locator(".diagnostics").innerText()).includes(key));
  for (const lang of ["EN", "ID"]) {
    if (lang === "ID") await click("ID");
    const repair = await copy(
      lang === "EN" ? "Copy Repair Prompt" : "Salin Prompt Perbaikan",
    );
    for (const value of [
      "DPIS-011",
      "DPIS-012",
      "REQ-9876",
      lang === "EN" ? "Resolve open issues" : "Selesaikan isu terbuka",
    ]) {
      stage = "repair " + lang + " missing " + value;
      assert.ok(repair.includes(value));
    }
    stage = "repair prompt privacy";
    assert.ok(repair.startsWith(read("REPAIR_PROMPT_" + lang + ".txt")));
    const rows = repair
      .split("\n")
      .filter((l) => l.startsWith("{"))
      .map((l) => JSON.parse(l));
    assert.ok(
      rows.some((r) => r.code === "DPIS-012" && r.severity === "BLOCKER"),
    );
    assert.ok(
      rows.some((r) => r.code === "DPIS-011" && r.actual === "REQ-9876"),
    );
    assert.ok(!repair.includes("{{DIAGNOSTICS}}") && !repair.includes(key));
  }
  await click("EN");
  stage = "HEAVY correction and diff gate";
  await upload(correctionName, active);
  await editor.waitFor();
  assert.equal(await editor.inputValue(), active);
  await click("Validate & Compile");
  await page.getByRole("heading", { name: "Review changes" }).waitFor();
  assert.ok(await button("Validate & Compile").isDisabled());
  assert.ok(await blocked.isDisabled());
  assert.ok((await page.locator(".diff").innerText()).includes("REQ-9876"));
  await page.getByRole("checkbox", { name: /I confirm all changes/ }).check();
  await click("Validate & Compile");
  stage = "HEAVY warnings and safe Markdown";
  await page.getByText(/Valid structure · ZIP verified/).waitFor();
  assert.ok(
    (await page.locator(".diagnostics").innerText()).includes("DPIS-016"),
  );
  assert.ok(await blocked.isDisabled());
  assert.ok(await button("Continue to downloads").isDisabled());
  await page.getByText(/Browse package contents/).click();
  const sourcePath = "SOURCE/COMPILED_INPUT.md";
  await page.locator(".review select").selectOption(sourcePath);
  const region = page.getByRole("region", { name: sourcePath });
  assert.ok((await region.innerText()).includes('alt="raw HTML"'));
  await page.getByRole("checkbox", { name: "Safe Markdown preview" }).check();
  await region.locator("strong").filter({ hasText: key }).waitFor();
  assert.equal(
    await region
      .locator(
        "img,a,iframe,script,audio,video,source,object,embed,[src],[href]",
      )
      .count(),
    0,
  );
  await page
    .getByRole("checkbox", { name: /I have reviewed the warnings/ })
    .check();
  await click("Continue to downloads");
  stage = "HEAVY downloads";
  const { zip, text, files, manifest } = await packageFiles(
    "Download Milestone ZIP",
    "Download Execution Prompt",
    active,
  );
  assert.equal(manifest.sourcePath, sourcePath);
  assert.equal(manifest.originalSha256, sha(original));
  assert.equal(sha(files[manifest.originalPath]), sha(original));
  assert.equal(manifest.config.lang, "EN");
  assert.equal(await copy("Copy Execution Prompt"), text.toString());
  assert.ok(
    (await page.locator(".dp-work .sha").innerText()).includes(sha(zip)),
  );
  stage = "invalidate stale output";
  await click("Edit working copy");
  await editor.fill(active + "\nEdited");
  await page.getByText(/Previous results are out of date/).waitFor();
  assert.ok(await blocked.isDisabled());
  assert.equal(await button("Download Milestone ZIP").count(), 0);
  stage = "HEAVY paste";
  await page.evaluate((text) => navigator.clipboard.writeText(text), original);
  page.once("dialog", (dialog) => dialog.accept());
  await click("Paste");
  await page.waitForFunction(
    (expected) => document.getElementById("heavy-prompt")?.value === expected,
    original,
  );
  assert.ok(await blocked.isDisabled());
  assert.ok(!(await page.evaluate(() => window.qaClipboardMismatch)));
  stage = "network and console checks";
  assert.equal(violations.length, 0);
  assert.ok(!observed.some((r) => r.path === "/session"));
  const logs = new URL("../../storage/logs/", import.meta.url);
  const logText = readdirSync(logs)
    .filter((f) => f.endsWith(".log"))
    .map((f) => readFileSync(new URL(f, logs), "utf8"))
    .join("");
  for (const marker of [
    key,
    filename,
    correctionName,
    sha(original),
    sha(active),
  ])
    assert.ok(!logText.includes(marker));
  for (const value of sensitive) {
    assert.ok(!observed.some((r) => r.fields.includes(value)));
    assert.ok(!consoleMessages.some((m) => m.includes(value)));
  }
  await context.close();
  console.log(
    JSON.stringify({
      passed: true,
      chrome: browser.version(),
      sessionChecks: observed.filter((r) => r.path === "/session").length,
      assetRequests: observed.filter((r) => assets.has(r.path)).length,
      blockedOrLeaked: violations.length,
      lightBytes: first.zip.length,
      heavyBytes: zip.length,
      logMarkers: 0,
      paths: [...new Set(observed.map((r) => r.path))],
      matchingDownloads: true,
      safeMarkdown: true,
      staleBlocked: true,
    }),
  );
} catch (error) {
  // Do not dump request data.
  const line = error.stack?.match(/privacy\.mjs:(\d+):/)?.[1];
  console.error("Local privacy test failed at " + stage, error.name, line);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
