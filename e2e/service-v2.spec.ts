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
  for (let i = 0; i < 2; i++) {
    await ticket.getByText("Start preparing").first().click();
    await ticket.getByText("Mark ready").first().click();
    await w.getByRole("button", { name: "Mark served" }).first().click();
  }
  await click(w, "Tables");
  await click(w, "Request checkout");
  await click(c, "Record payment");
  await expect(c.getByText("Nothing here yet")).toBeVisible();
  await click(c, "Receipts");
  await expect(c.getByText("Print receipt").first()).toBeVisible();
  await click(w, "Tables");
  await expect(w.getByText("Start order")).toBeVisible();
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
  ).toContainText("Sunroom");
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
