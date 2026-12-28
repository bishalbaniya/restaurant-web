import { test, expect, type Page } from "@playwright/test";
test.skip(!process.env.TEST_RESTAURANT_URL, "Disposable seeded API required");
test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  },
  viewport: { width: 320, height: 640 },
});
test("service through payment, receipt and table release", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const login = async (username: string) => {
    const p = await browser.newPage({ viewport: { width: 320, height: 640 } });
    p.on("pageerror", (e) => console.error(e.message));
    await p.goto(process.env.TEST_RESTAURANT_URL!);
    await p.getByLabel("Restaurant name").fill("Restaurant Manager");
    await p.getByLabel("Username").fill(username);
    await p.getByLabel("Password").fill("kitchen1234");
    if (username === "admin") {
      await p.getByTitle("Show password").click();
      await expect(p.locator("input[name=password]")).toHaveAttribute(
        "type",
        "text",
      );
      await p.getByTitle("Hide password").click();
      await expect(p.locator("input[name=password]")).toHaveAttribute(
        "type",
        "password",
      );
    }
    await p.getByRole("button", { name: "Sign in" }).click();
    await expect(p.getByText("Sign out")).toBeVisible();
    return p;
  };
  const click = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true }).click({ timeout: 7000 });
  const w = await login("waiter"),
    k = await login("kitchen"),
    c = await login("cashier");
  await w.reload();
  const admin = await login("admin");
  for (const width of [280, 320, 360, 390, 430, 600, 768]) {
    await admin.setViewportSize({ width, height: 740 });
    const tabs = await admin
      .locator(".workspace-nav button")
      .evaluateAll((buttons) =>
        buttons.map((b) => ({
          width: b.getBoundingClientRect().width,
          top: b.getBoundingClientRect().top,
          overflow: b.scrollWidth - b.clientWidth,
          icon: b.querySelector("svg")!.getBoundingClientRect().top,
        })),
      );
    expect(tabs).toHaveLength(5);
    for (const tab of tabs) {
      expect(Math.abs(tab.width - tabs[0].width)).toBeLessThan(1);
      expect(tab.top).toBe(tabs[0].top);
      expect(tab.icon).toBe(tabs[0].icon);
      expect(tab.overflow).toBeLessThanOrEqual(1);
    }
  }
  await admin.setViewportSize({ width: 320, height: 640 });
  await click(admin, "Edit layout");
  await admin.getByRole("button", { name: /T11 ·/ }).click();
  const active = admin.locator("[data-table-drag]");
  await active.scrollIntoViewIfNeeded();
  const board = (await active.locator("..").boundingBox())!;
  const unit = (board.width - 2) / 100;
  const initial = (await active.boundingBox())!;
  await admin.mouse.move(initial.x + 4, initial.y + 4);
  await admin.mouse.down();
  await admin.mouse.move(board.x + 5 + 32 * unit, board.y + 5 + 20 * unit, {
    steps: 6,
  });
  await admin.mouse.up();
  const handle = active.locator("span");
  await handle.hover();
  await admin.mouse.down();
  await admin.mouse.move(
    board.x + 1 + 32 * unit + initial.width + 10,
    board.y + 1 + 20 * unit + initial.height + 10,
    { steps: 5 },
  );
  await admin.mouse.up();
  expect((await active.boundingBox())!.width).toBeGreaterThan(initial.width);
  await click(admin, "Save table");
  await expect(admin.getByRole("button", { name: /T11 ·/ })).toBeVisible();
  await expect(w.locator(".floor-canvas .table-tile")).toContainText("T11");
  expect(
    await w
      .locator(".floor-canvas > div")
      .first()
      .evaluate((el) => (el as HTMLElement).style.left),
  ).toBe("32%");
  await expect(w.getByRole("button", { name: "Edit layout" })).toHaveCount(0);
  expect(
    await w.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await admin.close();
  const tile = w
    .locator(".table-tile")
    .filter({ hasText: "Available" })
    .first();
  await expect(tile).toBeVisible();
  const before = await tile.evaluate((el) => el.getBoundingClientRect().height);
  await tile.click();
  await w.getByText("New reservation", { exact: true }).click();
  await expect(w.getByLabel("Date", { exact: true })).toHaveAttribute(
    "type",
    "date",
  );
  await expect(w.getByLabel("Arrival", { exact: true })).toHaveAttribute(
    "type",
    "time",
  );
  await click(w, "Start order");
  const tea = w
    .locator("article")
    .filter({ has: w.getByRole("heading", { name: /House tea/ }) });
  await tea.getByLabel("Increase quantity").click();
  await tea.getByRole("button", { name: "Add item" }).click();
  await w.getByText("Add order note").click();
  await w.getByLabel("Order note").fill("Together please");
  await tea.getByText("✎ Add note").click();
  await tea.getByPlaceholder("Preparation notes").fill("No salt");
  await tea.getByRole("button", { name: "Add item" }).click();
  await click(w, "Send to kitchen");
  const ticket = k.locator("article").filter({ hasText: "Together please" });
  await expect(ticket).toHaveCount(1);
  await expect(ticket.locator(".ticket-line")).toHaveCount(2);
  await expect(ticket).toContainText("No salt");
  await ticket.getByRole("button", { name: "Start all (2)" }).click();
  await ticket.getByRole("button", { name: "Mark all ready (2)" }).click();
  const tableOrder = w.locator(".order-summary").filter({ hasText: "T11" });
  await tableOrder.getByRole("button", { name: "Mark all served" }).click();
  await expect(tableOrder.getByText(/3 served/)).toBeVisible();
  await expect(
    w.getByRole("button", { name: "Request checkout" }),
  ).toBeVisible();
  await click(w, "+ Add round");
  await tea.getByRole("button", { name: "Add item" }).click();
  await click(w, "Send to kitchen");
  const next = k.locator("article").filter({ hasText: "T11" });
  await next.getByRole("button", { name: "Start preparing" }).click();
  await next.getByRole("button", { name: "Mark ready" }).click();
  await w
    .locator(".order-summary")
    .filter({ hasText: "T11" })
    .getByRole("button", { name: "Mark all served" })
    .click();
  await expect(
    w
      .locator(".order-summary")
      .filter({ hasText: "T11" })
      .getByRole("button", { name: "Request checkout" }),
  ).toHaveCount(1);
  await click(w, "Tables");
  const seated = w.locator(".table-tile").filter({ hasText: "Seated" }).first();
  await expect(seated).toBeVisible();
  expect(
    await seated.evaluate((el) => el.getBoundingClientRect().height),
  ).toBeCloseTo(before);
  await seated.click();
  await expect(w.getByRole("dialog")).toContainText("Current visit");
  await click(w, "Request checkout");
  await w.locator('.table-tile[data-state="Checkout"]').click();
  await click(w, "Undo checkout");
  await expect(c.getByText("Nothing here yet")).toBeVisible();
  await seated.click();
  await click(w, "Request checkout");
  await click(c, "Record payment");
  await expect(c.getByText("Nothing here yet")).toBeVisible();
  await c.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: async ({ text }: ShareData) => {
        document.body.dataset.shared = text;
      },
    });
  });
  await click(c, "Receipts");
  await c.getByRole("button", { name: "Share text" }).first().click();
  await expect(c.locator("body")).toHaveAttribute(
    "data-shared",
    /House tea[\s\S]*Total NPR/,
  );
  await c.setViewportSize({ width: 1280, height: 800 });
  await c.evaluate(() => {
    window.print = () => {};
  });
  await c.getByText("Print receipt").first().click();
  await c.emulateMedia({ media: "print" });
  await expect(c.locator(".printing")).toContainText("House tea");
  await expect(c.locator(".printing")).toBeVisible();
  await expect(c.locator(".workspace-nav")).toBeHidden();
  await expect(c.getByText("Print receipt").first()).toBeHidden();
  await c.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await c.emulateMedia({ media: "screen" });
  await click(w, "Tables");
  await tile.click();
  await w.getByText("Previous orders", { exact: true }).click();
  await expect(w.getByRole("dialog")).toContainText("House tea");
  await click(w, "Close");
  await expect(
    w.getByRole("button", { name: "Switch restaurant" }),
  ).toHaveCount(0);
  await click(w, "Sign out");
  await expect(w.getByLabel("Username")).toBeVisible();
  for (const page of [w, k, c]) await page.close();
});

test("a waiter can resume independent drafts after a reload", async ({
  page,
}) => {
  await page.goto(process.env.TEST_RESTAURANT_URL!);
  await page.getByLabel("Restaurant name").fill("Lakeside Grill");
  await page.getByLabel("Username").fill("waiter");
  await page.getByLabel("Password").fill("kitchen1234");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Sign in");
  await expect(page.getByText("Lakeside Grill")).toBeVisible();
  await page.locator(".table-tile").first().click();
  await click("Start order");
  const dish = (await page.locator("article h2").first().innerText()).split(
    " · ",
  )[0];
  await click("Add item");
  await click("Back to tables");
  await click("Takeaway");
  await click("Add item");
  await click("Back to tables");
  await page.reload();
  await expect(page.locator(".drafts button")).toHaveCount(2);
  await page.locator(".table-tile").first().click();
  await click("Resume draft");
  await expect(page.getByText("1 × " + dish)).toBeVisible();
  await click("+");
  await click("Back to tables");
  await expect(page.locator(".drafts")).toContainText("2 items");
});

test("owner manages a named room and table on a narrow screen", async ({
  page,
}) => {
  await page.goto(process.env.TEST_RESTAURANT_URL!);
  await page.getByLabel("Restaurant name").fill("Himal Bakery");
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill("kitchen1234");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
  await click("Sign in");
  await click("Manage");
  await click("Restaurant");
  await click("Add room");
  await page.getByLabel("Name", { exact: true }).fill("Sunroom");
  await click("Save changes");
  const room = page.locator(".manage-group").filter({ hasText: "Sunroom" });
  await room.getByRole("button", { name: "Add table" }).click();
  await expect(
    page.getByRole("combobox", { name: "Room" }).locator("option:checked"),
  ).toHaveText("Sunroom");
  await page.getByLabel("Name", { exact: true }).fill("Window seat");
  await click("Save changes");
  await expect(room).toContainText("Window seat");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Tables" })
    .click();
  await expect(page.getByText("Window seat")).toBeVisible();
  await expect(
    page.locator(".table-tile").filter({ hasText: "Window seat" }),
  ).toHaveAttribute("aria-label", /Sunroom/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await click("Manage");
  await click("Restaurant");
  page.on("dialog", (dialog) => dialog.accept());
  await room.getByText("Window seat").click();
  await click("Remove");
  await expect(room).toBeVisible();
  await expect(room).not.toContainText("Window seat");
  await click("Edit Sunroom");
  await click("Remove");
  await expect(page.getByText("Add room", { exact: true })).toBeVisible();
  await expect(room).toHaveCount(0);
});

test("manage dishes in their category from a shared login", async ({
  page,
}) => {
  await page.goto(process.env.TEST_RESTAURANT_URL!);
  await page.getByLabel("Restaurant name").fill("lakeside   GRILL");
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill("kitchen1234");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 5000 });
  await click("Sign in");
  await click("Manage");
  const category = page.locator(".manage-group").first();
  await category.getByRole("button", { name: "Add dish" }).click();
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Test espresso");
  await page.getByLabel("Price (NPR)").fill("120");
  await click("Save changes");
  await category.getByText("Test espresso").click();
  await name.fill("Test double espresso");
  await click("Save changes");
  await expect(category).toContainText("Test double espresso");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await category.getByText("Test double espresso").click();
  page.on("dialog", (dialog) => dialog.accept());
  await click("Remove");
  await expect(category).toBeVisible();
  await expect(category).not.toContainText("Test double espresso");
});
