import { test, expect } from "@playwright/test";
test.skip(
  !process.env.TEST_RESTAURANT_URL,
  "Disposable seeded deployment required",
);
test.use({
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  },
  viewport: { width: 320, height: 640 },
});
test("owner settings, branch, table and text menu", async ({ page: p }) => {
  test.setTimeout(60000);
  p.setDefaultTimeout(6000);
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const fill = (label: string, value: string) =>
    p.getByLabel(label, { exact: true }).fill(value);
  await p.goto(process.env.TEST_RESTAURANT_URL!);
  await fill("Restaurant name", "Restaurant Manager");
  await fill("Username", "admin");
  await fill("Password", "kitchen1234");
  await click("Sign in");
  await click("Manage");
  await click("Restaurant");
  await click("Branch tools");
  await click("Restaurant settings");
  await fill("PAN", "123");
  await fill("Phone", "456");
  await fill("Email", "a@example.test");
  await fill("Address", "Kathmandu");
  await fill("Branch tax (%)", "5.00");
  await click("Set weekly hours");
  await p.getByRole("checkbox").first().check();
  await click("Save settings");
  await expect(p.getByText("Settings saved")).toBeVisible();
  await click("Riverside");
  await expect(p.locator("header")).toContainText("Riverside");
  await click("Manage");
  await click("Restaurant");
  await click("Branch tools");
  await click("Floors and tables");
  await click("Add floor");
  await fill("Floor name", "Patio");
  await click("Save floor");
  await expect(
    p.locator('select[aria-label="Floor"] option:checked'),
  ).toHaveText("Patio");
  await click("Add table");
  await fill("Label", "Patio booth");
  await click("Save table");
  await expect(p.getByText(/Patio booth/)).toBeVisible();
  await click("Back to management");
  await click("Menu and availability");
  await click("New category");
  await fill("Name", "Desserts");
  await click("Save changes");
  await expect(p.locator("select[aria-label=Category] option")).toHaveCount(3);
  await p.getByLabel("Category").selectOption({ label: "Desserts" });
  await click("New dish");
  await fill("Name", "Pudding");
  await fill("Price", "85.00");
  await click("Save changes");
  await expect(p.getByText(/Pudding/)).toBeVisible();
  await click("Tables");
  await expect(p.getByText("Patio booth")).toBeVisible();
  await p
    .locator("article")
    .filter({ hasText: "Patio booth" })
    .getByRole("button", { name: "Start order" })
    .click();
  await expect(p.getByText(/Pudding/)).toBeVisible();
});
