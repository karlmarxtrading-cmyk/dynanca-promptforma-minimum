import { chromium } from "playwright";
import assert from "node:assert/strict";
const { QA_URL = "" } = process.env;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(QA_URL));
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  p.setDefaultTimeout(25000);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const link = (name) => p.getByRole("link", { name, exact: true });
  const enter = async (control) => {
    await control.focus();
    await p.keyboard.press("Enter");
  };
  const check = async (locator) => {
    await locator.waitFor();
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 820 });
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert(overflow <= 1, "Overflow at " + width + " by " + overflow);
    }
    // Equivalent layout viewport at 200% zoom on a 1440px desktop.
    await p.setViewportSize({ width: 720, height: 450 });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          [...document.querySelectorAll("button,a")].every(
            (el) => !el.clientWidth || el.scrollWidth <= el.clientWidth + 1,
          ),
      ),
    );
    await p.setViewportSize({ width: 360, height: 820 });
  };
  await p.goto(QA_URL);
  await check(p.locator("#prompt"));
  await p.keyboard.press("Tab");
  assert.equal(
    await p.evaluate(() => document.activeElement.textContent),
    "ID",
  );
  await p.keyboard.press("Tab");
  assert.equal(
    await p.evaluate(() => document.activeElement.textContent),
    "EN",
  );
  await p.locator("#prompt").fill("Keep this draft");
  await enter(button("Pecah Menjadi Milestone"));
  await check(p.locator(".downloads"));
  await enter(link("HEAVY"));
  await check(p.locator("#heavy-prompt"));
  await enter(button("Bantuan"));
  await p.getByText("Mulai dengan HEAVY").waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "detached" });
  assert.equal(
    await p.evaluate(() => document.activeElement.getAttribute("aria-label")),
    "Bantuan",
  );
  await enter(button("EN"));
  await enter(button("Load example"));
  const original = await p.locator("#heavy-prompt").inputValue();
  await enter(button("Validate & Compile"));
  await p.locator(".review").waitFor();
  await enter(p.locator(".review summary").first());
  await enter(p.locator(".review summary").last());
  await check(p.locator(".review select"));
  await enter(button("ID"));
  await p.locator(".package-note").waitFor();
  await enter(button("Edit salinan kerja"));
  assert.equal(await p.locator("#heavy-prompt").inputValue(), original);
  await enter(link("LIGHT"));
  await p.locator(".downloads:visible").waitFor();
  assert.equal(await p.locator("#prompt").inputValue(), "Keep this draft");
  // A new browser load discards editor state. A failed secondary chunk may not.
  await p.reload();
  await p.locator("#prompt").fill("Still available");
  await p.route("**/Heavy-*.js", (route) => route.abort());
  await enter(link("HEAVY"));
  await p
    .getByRole("alert")
    .filter({ hasText: /tidak dapat dimuat/ })
    .waitFor();
  await enter(link("LIGHT"));
  await p.locator("#prompt:visible").waitFor();
  assert.equal(await p.locator("#prompt").inputValue(), "Still available");
  console.log(
    "Keyboard, dialog focus, language, reflow at 320–1440 px, results and chunk failure isolation passed.",
  );
} finally {
  await browser.close();
}
