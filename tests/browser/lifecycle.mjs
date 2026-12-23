import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const origin = process.env.QA_URL;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
const b = await chromium.launch({ channel: "chrome" });
try {
  const c = await b.newContext({
    baseURL: origin,
    permissions: [],
    serviceWorkers: "block",
  });
  const requests = [],
    errors = [];
  await c.addCookies([
    { url: origin, name: "laravel-session", value: "old-cookie" },
  ]);
  await c.route("**/*", (route) => {
    const req = route.request(),
      url = new URL(req.url());
    requests.push(url.pathname);
    if (
      req.method() !== "GET" ||
      url.origin !== origin ||
      url.search ||
      req.postData() ||
      !/^\/(?:workspace(?:\/heavy)?|brand\.svg|documents\.svg|build\/assets\/[\w.-]+)?$/.test(
        url.pathname,
      )
    ) {
      errors.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.name));
  p.on("dialog", (d) => d.accept());
  const btn = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => btn(name).click();
  const denied = async (name, expected) => {
    await click(name);
    const dialog = p.getByRole("dialog");
    await dialog.waitFor();
    const actual = await dialog.locator("textarea").inputValue();
    assert(actual.includes(expected) && !actual.includes("DO_NOT_SHARE"));
    assert.equal(await btn("Copied").count(), 0);
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
  };
  await p.goto("/");
  await p.locator("#prompt").waitFor();
  assert(
    !requests.some((r) => /Heavy|heavy\.worker|MarkdownPreview|Admin/.test(r)),
  );
  const initial = [...requests];
  assert.equal(
    await p
      .locator(
        "meta[name=account],meta[name=role],meta[name=csrf-token],#secret",
      )
      .count(),
    0,
  );
  await p.locator(".drafts summary").click();
  await p.getByText(/Satu draf per mode/).waitFor();
  await p.locator(".drafts summary").click();
  await click("EN");
  await p.locator(".drafts summary").click();
  await p
    .getByText(/One draft per mode/)
    .filter({ visible: true })
    .waitFor();
  await p.locator("#prompt").fill("DO_NOT_SHARE");
  await click("Save draft in browser");
  await p.locator(".toast").filter({ hasText: "Draft saved" }).waitFor();
  const tab = await c.newPage();
  await tab.goto("/workspace/heavy");
  await tab.locator("#heavy-prompt").waitFor();
  await tab.bringToFront();
  await p.bringToFront();
  await tab.close();
  await p.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    new BroadcastChannel("pf-access").postMessage("changed");
  });
  assert.equal(await p.locator("#prompt").inputValue(), "DO_NOT_SHARE");
  await p.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(
      Worker.prototype,
      "onmessage",
    );
    Object.defineProperty(Worker.prototype, "onmessage", {
      configurable: true,
      set(handler) {
        original.set.call(this, (event) => {
          if (!event.data.stage && !window.delayed)
            window.delayed = () => handler(event);
          else handler(event);
        });
      },
    });
  });
  await click("Split into Milestones");
  await p.waitForFunction(() => !!window.delayed);
  await click("Cancel");
  await p.locator("#prompt").fill("NEW_SOURCE");
  await click("Split into Milestones");
  await p.locator(".downloads").waitFor();
  const before = await p.locator(".results pre").textContent();
  await p.evaluate(() => window.delayed());
  await p.waitForTimeout(150);
  assert.equal(await p.locator(".results pre").textContent(), before);
  await Promise.all([
    p.waitForEvent("download"),
    click("Download Execution Prompt (.txt)"),
  ]);
  await p.getByRole("link", { name: "HEAVY" }).click();
  await p.locator("#heavy-prompt").waitFor();
  await p
    .getByText(/One draft per mode/)
    .filter({ visible: true })
    .waitFor();
  await click("ID");
  await p
    .locator(".dp-work")
    .getByText(/Satu draf per mode/)
    .waitFor();
  await click("EN");
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        write: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
        writeText: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    }),
  );
  await denied("Copy Standardization Prompt", "DYNANCA");
  const ed = p.locator("#heavy-prompt");
  const golden = fs.readFileSync(
    "contracts/templates/GOLDEN_INPUT_DPIS.md",
    "utf8",
  );
  for (const [file, code] of [
    ["INVALID_DUPLICATE.md", "DPIS-009"],
    ["INVALID_SECTION.md", "DPIS-005"],
  ]) {
    if (await ed.inputValue()) await click("New");
    await ed.fill(fs.readFileSync("contracts/" + file, "utf8"));
    await click("Validate & Compile");
    await p.locator(".diagnostics").filter({ hasText: code }).waitFor();
    assert(await p.locator(".steps button").last().isDisabled());
    await denied("Copy Repair Prompt", code);
    await click("Edit working copy");
    await ed.fill(golden);
    assert.equal(await btn("Copy Repair Prompt").count(), 0);
    await click("Validate & Compile");
    await p.locator(".diff").waitFor();
    assert(await btn("Validate & Compile").isDisabled());
    await click("Edit working copy");
  }
  await click("New");
  await ed.fill(golden);
  await click("Validate & Compile");
  await p.locator(".review").waitFor();
  assert.equal(await btn("Copy Repair Prompt").count(), 0);
  assert(await btn("Continue to downloads").isDisabled());
  await p.locator(".diagnostics + .check input").check();
  await click("Continue to downloads");
  await denied("Copy Execution Prompt", "sourceSha256");
  await p.reload();
  await ed.waitFor();
  assert.equal(await ed.inputValue(), "");
  assert.deepEqual(errors, []);
  assert(!requests.includes("/session"));
  console.log(
    JSON.stringify({
      initial,
      requests,
      staleIgnored: true,
      denialFallback: true,
      invalidBlocked: true,
      errors,
    }),
  );
} finally {
  await b.close();
}
