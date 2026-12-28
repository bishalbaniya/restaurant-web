import { expect, test } from "bun:test";
import { floorPlans, groups, tableState } from "../src/app/serviceGroups";

test("table moves keep rounds together while matching customer names stay independent", () => {
  const rows = [
    { id: "1", session: "7", destination: "T21" },
    { id: "2", session: "7", destination: "Patio" },
    { id: "3", session: null, destination: "Sam" },
    { id: "4", session: null, destination: "Sam" },
  ];
  expect(groups(rows, (r) => r.id).map((g) => g.length)).toEqual([2, 1, 1]);
});
test("future bookings do not hide today's open seats or current service", () => {
  const table = {
    status: "free",
    session: null,
    bookings: [{ active: false }],
    checkout: false,
  };
  expect(tableState(table)).toBe("Available");
  table.bookings[0].active = true;
  expect(tableState(table)).toBe("Reserved");
  expect(tableState({ ...table, session: "1" })).toBe("Seated");
  expect(tableState({ ...table, session: "1", checkout: true })).toBe(
    "Checkout",
  );
});

test("saved floor coordinates survive status changes and unplaced tables remain accessible", () => {
  const t = { floorId: "1", floorName: "Hall", x: 25, y: 40, w: 20, h: 12 };
  const [first, second] = floorPlans([
    t,
    { ...t, x: 60 },
    { ...t, x: null },
    t,
    { ...t, floorId: "2" },
  ]);
  expect(first.placed.map((r) => r.x)).toEqual([25, 60]);
  expect(first.loose.length).toBe(2);
  expect(first.span).toBe(12);
  expect(second.placed.length).toBe(1);
});
