import { test, expect } from "bun:test";
import { navigation } from "../src/app/navigation";

test("service dock and administration actions stay separate", () => {
  for (const role of ["admin", "manager"] as const) {
    const { tabs, tools } = navigation({ role, owner: false });
    expect(tabs).toEqual([
      "Tables",
      "Orders",
      "Kitchen",
      "Checkout",
      "Receipts",
    ]);
    expect(tools).toEqual(["Manage"]);
  }
  expect(navigation({ role: "admin", owner: true }).tools).toEqual([
    "Team",
    "Manage",
  ]);
});
test("staff see only their service destinations", () => {
  for (const [role, tabs] of [
    ["waiter", ["Tables", "Orders"]],
    ["cashier", ["Checkout", "Receipts", "Orders"]],
    ["kitchen", ["Kitchen"]],
  ] as const)
    expect(navigation({ role, owner: false })).toEqual({ tabs, tools: [] });
});
