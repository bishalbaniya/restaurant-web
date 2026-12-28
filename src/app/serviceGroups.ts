export function groups<T extends { session: string | null }>(
  rows: T[],
  fallback: (row: T) => string,
) {
  const byParty = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.session
      ? "visit:" + row.session
      : "pickup:" + fallback(row);
    if (!byParty.has(key)) byParty.set(key, []);
    byParty.get(key)!.push(row);
  }
  return [...byParty.values()];
}
export function tableState(t: {
  status: string;
  session: string | null;
  checkout: boolean;
  bookings: { active: boolean }[];
}) {
  if (t.checkout) return "Checkout";
  if (t.session) return "Seated";
  if (t.status === "reserved" || t.bookings.some((b) => b.active))
    return "Reserved";
  return t.status === "free" ? "Available" : "Unavailable";
}
export function time(placed: string) {
  return new Date(placed).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

type Seat = {
  floorId: string;
  floorName: string;
  x: number | null;
  y: number | null;
  w: number;
  h: number;
};
type Placed<T> = T & { x: number; y: number };
export function floorPlans<T extends Seat>(tables: T[]) {
  const floors = new Map<
    string,
    { id: string; name: string; placed: Placed<T>[]; loose: T[] }
  >();
  for (const t of tables) {
    if (!floors.has(t.floorId))
      floors.set(t.floorId, {
        id: t.floorId,
        name: t.floorName,
        placed: [],
        loose: [],
      });
    const floor = floors.get(t.floorId)!;
    const { x, y, w, h } = t;
    // Older tables have no coordinates. Never cover another seat with an overlapping tile.
    if (
      x == null ||
      y == null ||
      x < 0 ||
      y < 0 ||
      w < 5 ||
      h < 5 ||
      x + w > 100.001 ||
      y + h > 100.001 ||
      floor.placed.some(
        (r) => x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h,
      )
    ) {
      floor.loose.push(t);
    } else floor.placed.push({ ...t, x, y });
  }
  return [...floors.values()].map((floor) => {
    const top = Math.min(100, ...floor.placed.map((t) => t.y));
    const bottom = Math.max(top, ...floor.placed.map((t) => t.y + t.h));
    // Trim unused vertical space while preserving the editor's square coordinate system.
    const width = Math.ceil(
      Math.max(0, ...floor.placed.map((t) => Math.max(6400 / t.w, 5000 / t.h))),
    );
    return { ...floor, top, span: bottom - top, width };
  });
}
