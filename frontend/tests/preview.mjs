import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL("../index.html", import.meta.url).href;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const errors = [];
try {
  const page = await browser.newPage({
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (request) =>
    errors.push(request.url().slice(0, 100)),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (hex) => {
          window.lastCopied = hex;
        },
      },
    });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const text = async (locator, expected) =>
    assert.equal(await locator.innerText(), expected);
  const selectTime = async (time) =>
    page.getByRole("radio", { name: time, exact: true }).check();
  const close = async () => {
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  };

  await page.goto(url);
  await button("Switch to dark mode").click();
  await page.reload();
  await button("Switch to light mode").waitFor();
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await button("Switch to light mode").click();
    await page.waitForSelector("html[data-theme=" + theme + "]");
    const minimum = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      function luminance(name) {
        const color = css
          .getPropertyValue("--" + name)
          .trim()
          .replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
        if (!/^#[a-f0-9]{6}$/i.test(color))
          throw Error("Missing color " + name);
        return color
          .slice(1)
          .match(/../g)
          .reduce((sum, v, i) => {
            const c = parseInt(v, 16) / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
      }
      return Math.min(
        ...[
          "text surface",
          "text page",
          "muted surface",
          "muted page",
          "on-accent accent",
          "strong surface",
          "on-booked booked",
          "on-done done",
          "on-cancelled cancelled",
          "on-primary primary",
          "on-primary primary-hover",
          "on-danger danger",
          "on-danger danger-hover",
          "on-selected selected",
          "on-poster poster",
        ].map((pair) => {
          const [a, b] = pair.split(" ").map(luminance);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }),
      );
    });
    assert(minimum >= 4.5, theme + " contrast " + minimum);
    console.log(theme, "minimum text contrast", minimum.toFixed(2));
    for (const route of [
      "foundations",
      "components",
      "forms",
      "bookings",
      "tables",
      "dashboard",
    ]) {
      await page.goto(url + "#" + route);
      await page.waitForSelector('a[aria-current][href="#' + route + '"]');
      await page.evaluate(() => document.fonts.ready);
      for (const width of [320, 375, 390, 640, 768, 800, 1024, 1280, 1920]) {
        await page.setViewportSize({ width, height: 840 });
        const issues = await page.evaluate(() => {
          const nodes = [
            ...document.querySelectorAll(
              "html,main,.panel,.org-card,.navbar,.swatch",
            ),
          ];
          return nodes
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.tagName + "." + el.className);
        });
        assert.deepEqual(
          issues,
          [],
          route + " overflow at " + width + ": " + issues,
        );
        if (process.env.PREVIEW && [1280, 390].includes(width))
          await page.screenshot({
            path:
              process.env.PREVIEW + "/" + route + "-" + theme + width + ".png",
            fullPage: true,
          });
      }
      assert(
        await page.evaluate(() =>
          [...document.images].every((img) => img.naturalWidth),
        ),
      );
    }
    await link("Foundations").click();
    await button("View scales").waitFor();
  }
  console.log("Layout and assets passed");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto(url);
    await button("View scales").click();
    await dialog.getByRole("button", { name: "Copy 900 #530837" }).click();
    assert.equal(await page.evaluate(() => window.lastCopied), "#530837");
    await close();
    assert(
      await button("View scales").evaluate(
        (el) => document.activeElement === el,
      ),
    );
    await link("Explore components").click();
    await button("Open dialog").click();
    await close();
    assert(
      await button("Open dialog").evaluate(
        (el) => document.activeElement === el,
      ),
    );
    await button("Cancel booking").click();
    await button("Confirm").click();
    await button("Dismiss notification").click();
    await button("Save changes").click();
    assert.equal(
      await button("Save changes").getAttribute("aria-busy"),
      "true",
    );
    await page.getByText("Sample saved").waitFor();
    await link("Forms & pickers").click();
    const customer = page.getByLabel("Customer name");
    await customer.focus();
    await page.keyboard.press("Tab");
    await page.getByText("Enter your name.").waitFor();
    await customer.fill("A very long customer name for the sample form");
    await page.getByRole("combobox").selectOption("bgc");
    await page.getByLabel("Booking reference").fill("A-024");
    await page.getByText("Reference format accepted.").waitFor();
    assert(await page.getByRole("radio", { name: "9:30 AM" }).isDisabled());
    await selectTime("9:00 AM");
    await page.getByLabel("Appointment date").fill("2026-12-22");
    assert(await button("Test form").isDisabled());
    await selectTime("10:30 AM");
    await button("Test form").click();
    await page.getByText("Sample form submitted").waitFor();
    await link("Booking cards").click();
    await page.getByRole("button", { name: /Common Cuts/ }).click();
    await page.getByRole("button", { name: /Pasig Branch/ }).click();
    assert(
      (await page.locator(".booking").innerText()).includes("Pasig Branch"),
    );
    await link("Tables & lists").click();
    await button("Next page").click();
    await button("View A-027").click();
    await dialog.getByText("Sen Reyes").waitFor();
    await close();
    await page.getByLabel("Search queue").fill("missing");
    await page.getByText("No results").waitFor();
    await button("Clear search").click();
    await button("View A-022").waitFor();
    await link("Dashboard preview").click();
    await button("View details").click();
    await dialog.getByText("A-024").waitFor();
    await close();
    const search = page.getByRole("searchbox");
    await search.fill("nothing");
    await button("Clear filters").click();
    await search.fill("Maginhawa");
    assert.equal(await page.locator(".org-card").count(), 1);
    await page.locator(".org-card").click();
    await page.getByRole("button", { name: /Quezon City Branch/ }).click();
    await selectTime("11:30 AM");
    await button("Preview ticket").click();
    await text(page.locator(".stub strong"), "B-012");
    await button("Reset").click();
    await text(page.locator(".stub strong"), "A-024");
    console.log("Control and dashboard flows passed at", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
