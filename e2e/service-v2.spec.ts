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
    await p.getByLabel("Restaurant identifier").fill("restaurant-manager");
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
  await click(w, "Add item");
  await click(w, "Send to kitchen");
  await click(k, "Start preparing");
  await k
    .locator("article")
    .filter({ hasText: "T11" })
    .getByText("Mark ready")
    .click({ timeout: 7000 });
  await click(w, "Mark served");
  await click(w, "Request checkout");
  await click(c, "Record payment");
  await expect(c.getByText("Nothing here yet")).toBeVisible();
  await click(c, "Receipts");
  await expect(c.getByText("Print receipt")).toBeVisible();
  await click(w, "Tables");
  await expect(w.getByText("Start order")).toBeVisible();
  await click(w, "Switch restaurant");
  await expect(w.getByLabel("Restaurant identifier")).toHaveValue("");
  for (const page of [w, k, c]) await page.close();
});
