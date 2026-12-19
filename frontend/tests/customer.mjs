import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) => errors.push(r.url().slice(0, 80)));
  page.setDefaultTimeout(7000);
  const customer = new URL("../customer.html", import.meta.url).href;
  const guide = new URL("../index.html", import.meta.url).href;
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const nav = page.getByRole("navigation", { name: "Customer navigation" });
  const active = nav.locator("[aria-current=page]");
  const ticket = page.locator(".stub strong");
  const dialog = page.getByRole("dialog");
  const capture = async (name) => {
    if (process.env.PREVIEW)
      await page.screenshot({
        path: process.env.PREVIEW + "/" + name + ".png",
      });
  };
  await page.goto(guide + "#dashboard");
  await link("Open customer app").click();
  await page.waitForURL(customer);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await button("Switch to dark mode").click();
    await page.waitForSelector("html[data-theme=" + theme + "]");
    for (const route of ["home", "explore", "bookings", "history"]) {
      await page.goto(customer + "#" + route);
      await page.waitForSelector('a[aria-current][href="#' + route + '"]');
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await active.count(), 1);
      if (route === "explore") {
        const illustrations = await page
          .locator(".directory-card .org-mark svg")
          .evaluateAll((icons) =>
            icons.map((icon) => ({
              box: icon.getAttribute("viewBox"),
              size: getComputedStyle(icon).width,
              drawing: icon.innerHTML,
            })),
          );
        assert.equal(illustrations.length, 6);
        assert.equal(
          new Set(illustrations.map((icon) => icon.drawing)).size,
          6,
        );
        assert.deepEqual(
          [...new Set(illustrations.map((icon) => icon.box))],
          ["0 0 36 36"],
        );
        assert.deepEqual(
          [...new Set(illustrations.map((icon) => icon.size))],
          ["32px"],
        );
      }
      for (const width of [
        320, 375, 390, 640, 768, 800, 928, 929, 1024, 1280, 1920,
      ]) {
        await page.setViewportSize({ width, height: 850 });
        // The two notch circles extend beyond the stub. Check ticket content inside the cut edges.
        const issues = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "html,main,.org-card,nav,.customer-rail,.past-row,.booking-main,.recent-visit,.days,.visit-calendar,.directory,.directory-summary,.directory-toolbar,.explore-search,.categories",
            ),
          ]
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.tagName + "." + el.className),
        );
        assert(
          await page.locator(".stub>*").evaluateAll((nodes) =>
            nodes.every((node) => {
              const box = node.closest(".booking").getBoundingClientRect(),
                r = node.getBoundingClientRect();
              return !r.width || (r.left >= box.left && r.right <= box.right);
            }),
          ),
        );
        assert.deepEqual(issues, [], route + " at " + width + "px: " + issues);
        if ([390, 1280].includes(width))
          await capture("customer-" + route + "-" + theme + width);
      }
    }
  }
  console.log("Customer layout and active links passed in both themes");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(customer + "#home");
    await button("Help").click();
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert(
      await button("Help").evaluate((node) => node === document.activeElement),
    );
    const calendar = page.getByRole("region", { name: "Appointment calendar" });
    await calendar.getByText("December 2026").waitFor();
    await button("Previous month").click();
    await calendar.getByText("November 2026").waitFor();
    await calendar
      .getByRole("button", { name: /Campus Services, Done/ })
      .click();
    await dialog.getByText("B-016").waitFor();
    await page.keyboard.press("Escape");
    await button("Back to next appointment").click();
    await calendar
      .getByRole("button", { name: /Smile Studio, Booked/ })
      .click();
    await dialog.getByText("A-024").waitFor();
    await button("Close dialog").click();
    await button("Book again at Common Cuts, Pasig Branch").click();
    await dialog.getByRole("button", { name: /Pasig Branch/ }).waitFor();
    await dialog.getByLabel("Appointment date").fill("2027-01-03");
    await dialog.getByRole("radio", { name: "10:00 AM" }).check();
    await dialog.getByLabel("Service").selectOption("Styling");
    await button("Review booking").click();
    await dialog.getByText("Styling").waitFor();
    await dialog.getByText("Sunday, Jan 3, 2027").waitFor();
    await button("Edit").click();
    assert.equal(await dialog.getByLabel("Service").inputValue(), "Styling");
    assert(await dialog.getByRole("radio", { name: "10:00 AM" }).isChecked());
    await button("Review booking").click();
    await button("Confirm booking").click();
    await dialog.getByText("P-001").waitFor();
    await button("Done").click();
    assert.equal(await ticket.innerText(), "A-024");
    await button("Next month").click();
    await calendar.getByText("January 2027").waitFor();
    await calendar.getByRole("button", { name: /Common Cuts, Booked/ }).click();
    await dialog.getByText("P-001").waitFor();
    await button("Close dialog").click();
    await button("Reset").click();
    await button("Reset bookings").click();
    await button("Back to next appointment").click();
    await calendar.getByText("December 2026").waitFor();
    await page.getByRole("searchbox").fill("no match");
    await button("Clear filters").click();
    await page.getByRole("searchbox").fill("Kapitolyo");
    const cutMark = page.locator(".org-card .org-mark");
    assert.equal(await cutMark.getAttribute("data-org"), "cuts");
    const markColor = await cutMark.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    await link("New booking").click();
    await page.waitForSelector('[aria-current][href="#explore"]');
    const cards = page.locator(".directory-card");
    const city = page.getByRole("combobox", { name: "City" });
    const day = page.getByLabel("Availability date");
    const available = page.getByRole("checkbox", { name: "Available only" });
    const query = page.getByRole("searchbox");
    assert.equal(await cards.count(), 6);
    await button("Salon").click();
    await city.selectOption("Pasig");
    await query.fill("barber kapitolyo");
    assert.equal(await cards.count(), 1);
    await cards.click();
    const branches = dialog.locator(".branch-card");
    assert.equal(await branches.count(), 1);
    assert.match(await branches.innerText(), /Daily · 10:00 AM – 8:00 PM/);
    await branches.click();
    await dialog.getByText("Kapitolyo, Pasig").waitFor();
    assert.equal(
      await dialog.getByRole("radio", { disabled: false }).count(),
      5,
    );
    await page.keyboard.press("Escape");
    await city.selectOption("Quezon City");
    await page.getByText("No matching branches").waitFor();
    await button("Clear filters").click();
    assert.equal(await query.inputValue(), "");
    assert.equal(await city.inputValue(), "");
    assert.equal(await cards.count(), 6);
    await available.check();
    assert.equal(await cards.count(), 4);
    await cards.filter({ hasText: "Smile Studio" }).click();
    assert.equal(await branches.count(), 1);
    await branches.click();
    assert(await dialog.getByRole("radio", { name: "10:30 AM" }).isDisabled());
    await button("Close dialog").click();
    await available.uncheck();
    await cards.filter({ hasText: "Campus Services" }).click();
    await branches.click();
    await dialog
      .getByText("Fully booked. Select another date to see times.")
      .waitFor();
    assert(await button("Review booking").isDisabled());
    await dialog.getByLabel("Appointment date").fill("2026-12-22");
    await dialog.getByRole("radio").first().waitFor();
    await button("Close dialog").click();
    await button("Healthcare").click();
    await cards.getByText("Closed").waitFor();
    await day.fill("2026-12-22");
    await cards.click();
    await branches.click();
    assert.equal(
      await dialog.getByLabel("Appointment date").inputValue(),
      "2026-12-22",
    );
    await dialog.getByRole("radio", { disabled: false }).first().check();
    await dialog.getByLabel("Appointment date").fill("2026-12-21");
    await dialog
      .getByText("Closed. Select another date to see times.")
      .waitFor();
    assert(await button("Review booking").isDisabled());
    await page.keyboard.press("Escape");
    await day.fill("2026-12-20");
    await page.getByText("Choose an available date").waitFor();
    await button("Clear filters").click();
    console.log(
      "Discovery filters, hours and sample availability passed at",
      width,
    );
    await page.getByRole("searchbox").fill("QuickFix");
    await page.locator(".org-card").click();
    await page.locator(".branch-card").click();
    await page.getByRole("radio", { name: "9:00 AM" }).check();
    await button("Review booking").click();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("pila-demo-appointments-v1"),
      ),
      null,
    );
    await page.locator(".org-card").click();
    await page.locator(".branch-card").click();
    await page.getByRole("radio", { name: "9:00 AM" }).check();
    await button("Review booking").click();
    await button("Confirm booking").click();
    await button("View my bookings").click();
    await page.waitForURL(customer + "#bookings");
    await page.reload();
    assert.equal(await ticket.innerText(), "P-001");
    await page.locator(".more-bookings").getByText("A-024").waitFor();
    await link("Home").click();
    await link("View all").waitFor();
    assert.equal(await ticket.innerText(), "P-001");
    await calendar.getByRole("button", { name: /2 appointments/ }).click();
    assert.equal(await dialog.locator(".past-row").count(), 2);
    await dialog.getByText("P-001").click();
    await dialog.getByText("Device repair").waitFor();
    await button("Back to this day").click();
    await button("Close dialog").click();
    await link("History").click();
    await page.locator(".past-list").waitFor();
    const marks = page.locator(".past-row .org-mark");
    assert.deepEqual(
      await marks.evaluateAll((nodes) => nodes.map((el) => el.dataset.org)),
      ["cuts", "campus", "smile"],
    );
    assert.equal(
      await marks
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      markColor,
    );
    assert.equal(
      new Set(
        await marks.evaluateAll((nodes) => nodes.map((el) => el.innerHTML)),
      ).size,
      3,
    );
    for (const icon of await marks.all()) assert(await icon.isVisible());
    await page.locator(".past-row").first().click();
    await dialog.getByText("C-009").waitFor();
    await button("Close dialog").click();
    await page.goBack();
    await page.waitForSelector('[aria-current][href="#home"]');
    await button("Reset").click();
    await button("Keep bookings").click();
    assert.equal(await ticket.innerText(), "P-001");
    await button("Reset").click();
    await button("Reset bookings").click();
    assert.equal(await ticket.innerText(), "A-024");
    await link("My bookings").click();
    await page.waitForSelector('[aria-current][href="#bookings"]');
    await page.reload();
    assert.equal(await active.innerText(), "My bookings");
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await link("View history").click();
    await page.waitForSelector('[aria-current][href="#history"]');
    console.log("Customer navigation passed at", width);
  }
  // A second view can take a time while this customer is reading the review.
  async function openReview(target) {
    await target.goto(customer + "#explore");
    await target
      .locator(".directory-card")
      .filter({ hasText: "QuickFix" })
      .click();
    await target.locator(".branch-card").click();
    await target.getByRole("radio", { name: "9:00 AM", exact: true }).check();
    await target.getByRole("button", { name: "Review booking" }).click();
  }
  await openReview(page);
  const other = await context.newPage();
  other.setDefaultTimeout(7000);
  await openReview(other);
  await other.getByRole("button", { name: "Confirm booking" }).click();
  await other.getByText("P-001", { exact: true }).waitFor();
  await button("Confirm booking").click();
  await dialog.getByRole("alert").waitFor();
  assert(
    await dialog
      .getByRole("radio", { name: "9:00 AM", exact: true })
      .isDisabled(),
  );
  await dialog.getByRole("radio", { name: "11:00 AM", exact: true }).check();
  await button("Review booking").click();
  await button("Confirm booking").click();
  await dialog.getByText("P-002").waitFor();
  await button("Done").click();
  await page.reload();
  await page
    .locator(".directory-card")
    .filter({ hasText: "QuickFix" })
    .getByText("3 slots")
    .waitFor();
  await link("My bookings").click();
  await page.locator(".more-bookings").waitFor();
  assert.deepEqual(await page.locator(".row-ticket").allInnerTexts(), [
    "A-024",
    "P-002",
  ]);
  await other.close();
  console.log("Concurrent review, slot counts and ticket order passed");

  const blocked = await browser.newPage({
    viewport: { width: 320, height: 640 },
  });
  blocked.setDefaultTimeout(7000);
  await blocked.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Disabled for test");
      },
    }),
  );
  await openReview(blocked);
  await blocked.getByRole("button", { name: "Confirm booking" }).click();
  await blocked.getByText(/lasts until you reload/).waitFor();
  await blocked.getByRole("button", { name: "View my bookings" }).click();
  await blocked.getByText("P-001", { exact: true }).waitFor();
  await blocked.getByRole("button", { name: "View details" }).click();
  await blocked.getByRole("button", { name: "Cancel booking" }).click();
  await blocked.getByRole("button", { name: "Confirm cancellation" }).click();
  await blocked.getByText(/Cancelled for this session only/).waitFor();
  await blocked.getByRole("link", { name: "History", exact: true }).click();
  await blocked.locator(".past-row").filter({ hasText: "P-001" }).waitFor();
  await blocked.getByRole("link", { name: "My bookings" }).click();
  await blocked.reload();
  await blocked.getByText("A-024", { exact: true }).waitFor();
  assert.equal(await blocked.locator(".more-bookings").count(), 0);
  await blocked.close();
  await page.bringToFront();
  console.log("Storage-disabled booking passed");
  await page.goto(guide + "#foundations");
  const gallery = page.locator(".poses");
  await gallery.scrollIntoViewIfNeeded();
  await page.locator(".poses.playing").waitFor();
  const motions = () =>
    gallery.evaluate((node) =>
      node.getAnimations({ subtree: true }).map((anim) => anim.animationName),
    );
  assert.deepEqual(await motions(), []);
  assert.equal(await button("Replay").count(), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Replay").click();
  const names = await motions();
  for (const motion of ["stride", "hop", "tick", "breathe", "burst"])
    assert(names.includes(motion));
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await motions(), []);
  // Motion inside an SVG <img> isn't included in the page's getAnimations().
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto(customer);
  const mascot = page.locator(".booking-art img");
  await mascot.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const first = await mascot.screenshot();
  // Chrome can round individual edge pixels differently between paints.
  // Compare decoded frames, allowing a single level per color channel.
  const moved = async () =>
    page.evaluate(
      async ([before, after]) => {
        async function pixels(url) {
          const image = new Image();
          image.src = url;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, canvas.width, canvas.height);
        }
        const a = await pixels(before);
        const b = await pixels(after);
        return (
          a.width !== b.width ||
          a.height !== b.height ||
          a.data.some((channel, i) => Math.abs(channel - b.data[i]) > 1)
        );
      },
      [first, await mascot.screenshot()].map(
        (frame) => "data:image/png;base64," + frame.toString("base64"),
      ),
    );
  await page.waitForTimeout(520);
  assert(!(await moved()), "Reduced-motion ticket moved");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForSelector('.booking-art img[src$="#hello"]');
  // A waving hand passes through its resting pose during the greeting.
  const deadline = Date.now() + 2600;
  let waving = false;
  while (!waving && Date.now() < deadline) {
    await page.waitForTimeout(180);
    waving = await moved();
  }
  assert(waving, "Greeting was static");
  assert.deepEqual(errors, []);
  console.log("Mascot replay and reduced motion passed");
} finally {
  await browser.close();
}
