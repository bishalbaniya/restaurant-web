import { test, expect } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
test("restaurant order through kitchen and payment", async ({ page }) => {
  const user = process.env.TEST_OWNER;
  const password = process.env.TEST_PASSWORD;
  if (!user || !password)
    throw Error(
      "Use a disposable restaurant with TEST_OWNER and TEST_PASSWORD",
    );
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto("http://localhost:5173/");
  await page.getByLabel("Username").fill(user);
  await page.getByLabel("Password").fill(password);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await button("Sign in");
  await button("Takeaway");
  await page
    .locator("details")
    .filter({ hasText: "NPR" })
    .first()
    .locator("summary")
    .click();
  await button("Add to order");
  await button("Send to kitchen");
  await expect(
    page.getByRole("button", { name: "Takeaway", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Orders" }).click();
  await button("Mark ready");
  await button("Mark all served");
  await page
    .getByRole("button", { name: /Checkout/ })
    .first()
    .click();
  await page.getByLabel("I verified receipt of these funds").check();
  await button("Record payment");
  await expect(page.locator(".receipt")).toBeVisible();
  await button("Sign out");
  await expect(page.getByLabel("Username")).toBeVisible();
});
test("JWT order arrives on a browser dashboard over Channels", async ({
  page,
  request,
}) => {
  const username = process.env.TEST_OWNER!,
    password = process.env.TEST_PASSWORD!;
  await page.goto("http://localhost:5173/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByText(/• Live/)).toBeVisible();
  const url = "http://127.0.0.1:8765/api/v1/";
  const pair = await (
    await request.post(url + "auth/token/", { data: { username, password } })
  ).json();
  const headers = { Authorization: "Bearer " + pair.access };
  const menu = await (await request.get(url + "menus/", { headers })).json();
  const item = menu.results[0].categories[0].items[0];
  const data = {
    kind: "delivery",
    request_id: crypto.randomUUID(),
    lines: [{ menu_item_id: item.id, quantity: 1 }],
    submit: true,
  };
  const submit = async () =>
    await (await request.post(url + "orders/", { headers, data })).json();
  const order = await submit();
  expect(order.id).toBeTruthy();
  expect((await submit()).id).toBe(order.id);
  await expect(
    page.getByRole("heading", { name: new RegExp("#" + order.id + "$") }),
  ).toBeVisible({ timeout: 5000 });
  await request.post(url + "auth/logout/", { data: { refresh: pair.refresh } });
});

test.describe("mobile floor administration", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("mobile floor edits persist after touch gestures and reload", async ({
    page,
  }) => {
    const name = "Terrace " + crypto.randomUUID().slice(0, 8);
    await page.goto("http://localhost:5173/");
    await page.getByLabel("Username").fill(process.env.TEST_OWNER!);
    await page.getByLabel("Password").fill(process.env.TEST_PASSWORD!);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const summary = (label: string) =>
      page.locator("summary").filter({ hasText: label });
    await button("Sign in").click();
    await expect(page.locator(".notice")).toHaveCount(0);
    await summary("Add floor").click();
    await page.locator('input[name="name"]').first().fill(name);
    await button("Add floor").click();
    await button(name).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await summary("Add table").click();
    await page.locator('input[name="number"]').fill("21");
    await page.locator('input[name="label"]').fill("Window seat");
    await page.locator('select[name="shape"]').selectOption("round");
    await button("Save table").click();
    await summary("Add table").click();
    await summary("Floor plan").click();
    const table = page.locator(".plan button");
    const cdp = await page.context().newCDPSession(page);
    for (const resize of [false, true]) {
      const target = resize ? table.locator("span") : table;
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      const write = page.waitForResponse(
        (r) =>
          r.url().endsWith("/settings/tables/") &&
          r.request().method() === "POST",
      );
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      for (let i = 1; i <= 4; i++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + 6 * i, y: y + 4 * i }],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      expect((await write).status()).toBe(200);
    }
    await page.reload();
    await button(name).click();
    await summary("Floor plan").click();
    await expect(table).toBeVisible();
    const geometry = await table.evaluate((t) =>
      [t.style.left, t.style.width].map(parseFloat),
    );
    expect(geometry[0]).toBeGreaterThan(50);
    expect(geometry[1]).toBeGreaterThan(12);
    await summary("Edit table").click();
    const qr = page.getByAltText("QR for Window seat");
    await qr.scrollIntoViewIfNeeded();
    await expect
      .poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    page.on("dialog", (dialog) => dialog.accept());
    await button("Archive table").click();
    await expect(table).toHaveCount(0);
    await summary("Edit floor").click();
    await button("Archive floor").click();
    await expect(button(name)).toHaveCount(0);
  });
});
