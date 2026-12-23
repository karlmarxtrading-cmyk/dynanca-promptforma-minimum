import assert from "node:assert/strict";
import { chromium } from "playwright";

const { QA_URL } = process.env;
const site = new URL(QA_URL);
assert(
  ["127.0.0.1", "localhost", "[::1]"].includes(site.hostname) &&
    ["http:", "https:"].includes(site.protocol) &&
    !site.username &&
    !site.password,
  "Only a loopback QA server is allowed",
);

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    baseURL: site.origin,
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const failures = [];
  page.on("pageerror", (e) => failures.push(e.name));
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === site.origin)
      return route.continue();
    failures.push("non-local request");
    return route.abort();
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const light = page.locator("#prompt");
  const heavy = page.locator("#heavy-prompt");
  const lightResult = page.locator(".work .milestones");
  const heavyResult = page.locator(".dp-work .review");
  const toast = (text) =>
    page.locator(".toast").filter({ hasText: text }).waitFor();
  const mode = async (name) => {
    await page.getByRole("link", { name, exact: true }).click();
    await page
      .locator('.mode-picker a[aria-current="page"]')
      .filter({ hasText: name })
      .waitFor();
    assert.equal(
      new URL(page.url()).pathname,
      name === "LIGHT" ? "/workspace" : "/workspace/heavy",
    );
  };
  async function openDrafts() {
    await light.waitFor();
    if (await page.locator(".drafts:not([open])").count()) {
      await page.locator(".drafts summary").click();
    }
  }
  async function save() {
    await button("Save draft in browser").click();
    await toast("Draft saved");
  }
  async function load(editor, expected) {
    await button("Load draft").click();
    if (!expected) await toast("No draft");
    else
      await page.waitForFunction(
        ([el, value]) => el.value === value,
        [await editor.elementHandle(), expected],
      );
    assert.equal(await editor.inputValue(), expected);
  }
  async function remove() {
    page.once("dialog", (d) => d.accept());
    await button("Delete draft").click();
    await toast("Draft deleted");
    await page.reload();
    await light.waitFor();
    await openDrafts();
  }

  await page.goto("/");
  await light.waitFor();
  await button("EN").click();

  // Seed the original version-1 database independently of the current draft code.
  const legacy = "Legacy working text 🌏";
  await page.evaluate(
    (text) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("promptforma", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("drafts");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("drafts", "readwrite");
          const original = new TextEncoder().encode("Legacy original\r\n");
          tx.objectStore("drafts").put(
            { original, text, kind: "txt", target: "" },
            "legacy-synthetic",
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    legacy,
  );
  await openDrafts();
  await load(light, "");
  const textA = "Organize the coastal survey. Keep all photographs.";
  await light.fill(textA);
  await save();
  await mode("HEAVY");
  await load(heavy, "");
  await button("Load example").click();
  const master = await heavy.inputValue();
  assert.match(master, /DPIS: 1\.0/);
  await save();

  // Hold only the real worker script load. Switching must terminate the pending
  // worker before its response can be delivered, regardless of machine speed.
  async function cancelOnSwitch(pattern, action, next, result) {
    const resume = Promise.withResolvers();
    await context.route(
      pattern,
      async (route) => {
        await resume.promise;
        await route.continue();
      },
      { times: 1 },
    );
    await page.evaluate(() => {
      const stop = Worker.prototype.terminate;
      window.workerTerminated = false;
      Worker.prototype.terminate = function () {
        window.workerTerminated = true;
        Worker.prototype.terminate = stop;
        return stop.call(this);
      };
    });
    try {
      const pending = page.waitForRequest(pattern);
      await button(action).click();
      await pending;
      await mode(next);
      await page.waitForFunction(() => window.workerTerminated);
      assert.equal(await result.count(), 0);
    } finally {
      resume.resolve();
    }
  }
  await cancelOnSwitch(
    /\/heavy\.worker-[^/]+\.js$/,
    "Validate & Compile",
    "LIGHT",
    heavyResult,
  );
  assert.equal(await light.inputValue(), textA);
  await cancelOnSwitch(
    /\/worker-[^/]+\.js$/,
    "Split into Milestones",
    "HEAVY",
    lightResult,
  );
  assert.equal(await heavy.inputValue(), master);
  await button("Validate & Compile").click();
  await heavyResult.waitFor();
  await mode("LIGHT");
  assert.equal(await heavyResult.isVisible(), false);
  assert.equal(await lightResult.count(), 0);
  await button("Split into Milestones").click();
  await lightResult.waitFor();
  const titles = await lightResult.innerText();
  await page.goBack();
  await heavyResult.waitFor();
  assert.equal(await lightResult.isVisible(), false);
  await page.goForward();
  await lightResult.waitFor();
  assert.equal(await lightResult.innerText(), titles);
  await mode("HEAVY");
  await heavyResult.waitFor();
  await page.reload();
  await heavy.waitFor();
  assert.equal(new URL(page.url()).pathname, "/workspace/heavy");
  assert.equal(await heavy.inputValue(), "");
  await load(heavy, master);

  const other = await browser.newPage({ baseURL: site.origin });
  await other.goto("/workspace/heavy");
  await other.getByRole("button", { name: "Muat draf", exact: true }).click();
  await other.locator(".toast").filter({ hasText: "Belum ada draf" }).waitFor();
  assert.equal(await other.locator("#heavy-prompt").inputValue(), "");
  await other.close();
  const tab = await context.newPage();
  await tab.goto("/workspace");
  await tab.locator(".drafts summary").click();
  await tab.getByRole("button", { name: "Load draft", exact: true }).click();
  await tab.waitForFunction(
    (v) => document.querySelector("#prompt").value === v,
    textA,
  );
  await tab.close();
  await page.bringToFront();
  await mode("LIGHT");
  await openDrafts();
  await load(light, textA);
  const textB = "Only replace this mode.";
  await light.fill(textB);
  await save();
  await page.reload();
  await light.waitFor();
  await openDrafts();
  await load(light, textB);
  await remove();
  await load(light, "");
  await mode("HEAVY");
  await load(heavy, master);
  const readLegacy = () =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const o = indexedDB.open("promptforma");
          o.onsuccess = () => {
            const q = o.result
              .transaction("drafts")
              .objectStore("drafts")
              .get("legacy-synthetic");
            q.onsuccess = () => {
              resolve(q.result.text);
              o.result.close();
            };
            q.onerror = reject;
          };
          o.onerror = reject;
        }),
    );
  assert.equal(await readLegacy(), legacy);
  for (const problem of ["corrupt", "full", "denied"]) {
    await page.reload();
    await heavy.waitFor();
    await heavy.fill(master);
    await page.evaluate(async (problem) => {
      if (problem === "corrupt") {
        await new Promise((resolve, reject) => {
          const q = indexedDB.open("promptforma-public-v1");
          q.onsuccess = () => {
            const tx = q.result.transaction("drafts", "readwrite");
            tx.objectStore("drafts").put({ text: 123 }, "heavy");
            tx.oncomplete = () => {
              q.result.close();
              resolve();
            };
            tx.onabort = reject;
          };
        });
      } else if (problem === "full")
        IDBObjectStore.prototype.put = () => {
          throw new DOMException("full", "QuotaExceededError");
        };
      else
        IDBFactory.prototype.open = () => {
          throw new DOMException("denied", "SecurityError");
        };
    }, problem);
    await button(
      problem === "full" ? "Save draft in browser" : "Load draft",
    ).click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Draft unavailable" })
      .waitFor();
    assert.equal(await heavy.inputValue(), master);
    assert.equal(await page.locator(".toast").count(), 0);
    await button("Validate & Compile").click();
    await heavyResult.waitFor();
  }
  assert.deepEqual(failures, []);
  console.log(
    "PASS profiles, tabs, legacy isolation, manual save/overwrite/load/delete, history, Worker cancellation, storage failure recovery",
  );
} finally {
  await browser.close();
}
