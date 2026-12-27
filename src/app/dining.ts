export type Kind =
  | "branch"
  | "floor"
  | "room"
  | "table"
  | "menu"
  | "category"
  | "dish"
  | "profile";
export type Tab = "Menu" | "Restaurant";
export type Section = Exclude<Kind, "branch">;
export type Entry = {
  id?: string;
  name: string;
  parent?: string;
  room?: string | null;
  capacity?: number;
  price?: string;
  station?: string;
  available?: boolean;
  pan?: string;
  logo?: string;
  qr?: string;
  color?: string;
};
export type Inventory = Record<Kind, Entry[]>;
export const parents: Partial<Record<Kind, Kind>> = {
  floor: "branch",
  room: "floor",
  table: "floor",
  category: "menu",
  dish: "category",
};
export const colors = {
  "#17634e": "Forest",
  "#963f27": "Terracotta",
  "#754325": "Coffee",
  "#384e70": "Slate",
};
export function describe(data: Inventory, kind: Kind, row: Entry): string {
  const parent = parents[kind];
  const ancestor = parent && data[parent].find((p) => p.id === row.parent);
  return [
    parent && ancestor && describe(data, parent, ancestor),
    row.room && data.room.find((r) => r.id === row.room)?.name,
    row.name,
  ]
    .filter(Boolean)
    .join(" / ");
}
export function formFields(data: Inventory, kind: Section, row: Entry) {
  const parent = parents[kind];
  const fields: {
    key: keyof Entry;
    label: string;
    options?: [string, string][];
    optional?: boolean;
  }[] = [];
  if (
    parent &&
    data[parent].length > 1 &&
    !(row.id && (kind === "floor" || kind === "room"))
  )
    fields.push({
      key: "parent",
      label: parent,
      options: data[parent]
        .filter(
          (p) =>
            !row.id || !["floor", "room"].includes(kind) || p.id === row.parent,
        )
        .map((p) => [p.id!, describe(data, parent, p)]),
    });
  if (kind === "table" && data.room.some((room) => room.parent === row.parent))
    fields.push({
      key: "room",
      label: "Room",
      optional: true,
      options: [
        ["", "Open seating"],
        ...data.room
          .filter((r) => r.parent === row.parent)
          .map((r): [string, string] => [r.id!, r.name]),
      ],
    });
  fields.push({
    key: "name",
    label: kind === "profile" ? "Restaurant name" : "Name",
  });
  if (kind === "table") fields.push({ key: "capacity", label: "Seats" });
  if (kind === "dish")
    fields.push(
      { key: "price", label: "Price (NPR)" },
      { key: "station", label: "Kitchen station" },
      {
        key: "available",
        label: "Availability",
        options: [
          ["true", "Available"],
          ["false", "Sold out"],
        ],
      },
    );
  if (kind === "profile")
    fields.push(
      { key: "pan", label: "PAN", optional: true },
      { key: "logo", label: "Logo image (HTTPS URL)", optional: true },
      { key: "qr", label: "Payment QR image (HTTPS URL)", optional: true },
      { key: "color", label: "Accent", options: Object.entries(colors) },
    );
  return fields;
}
export function editValue(row: Entry, key: keyof Entry, value: string) {
  return {
    ...row,
    [key]: key === "available" ? value === "true" : value,
    ...(key === "parent" && "room" in row ? { room: null } : {}),
  };
}
export function initial(kind: Section, parent?: string, room?: string): Entry {
  return {
    name: "",
    ...(parent ? { parent } : {}),
    ...(kind === "table" ? { capacity: 4, room: room ?? null } : {}),
    ...(kind === "dish"
      ? { price: "", station: "kitchen", available: true }
      : {}),
  };
}
export function command(kind: Section, row: Entry) {
  if (kind === "profile") {
    const { id, ...profile } = row;
    return { kind, ...profile };
  }
  return {
    kind,
    ...row,
    ...(kind === "table" ? { room: row.room || null } : {}),
  };
}

export type Group = {
  entry?: Entry;
  name: string;
  items: Entry[];
  create: Entry;
};
export function organize(
  data: Inventory,
  tab: Tab,
  branch: string,
  search: string,
) {
  const menu = tab === "Menu";
  const term = search.trim().toLowerCase();
  const roots = menu
    ? data.menu
    : data.floor.filter((f) => f.parent === branch);
  const blocks = roots
    .map((root) => {
      const groups: Group[] = menu
        ? data.category
            .filter((c) => c.parent === root.id)
            .map((entry) => ({
              entry,
              name: entry.name,
              items: data.dish.filter((item) => item.parent === entry.id),
              create: initial("dish", entry.id),
            }))
        : [
            undefined,
            ...data.room.filter((room) => room.parent === root.id),
          ].map((entry) => ({
            entry,
            name: entry?.name ?? "Open seating",
            items: data.table.filter(
              (item) =>
                item.parent === root.id &&
                (item.room ?? undefined) === entry?.id,
            ),
            create: initial("table", root.id, entry?.id),
          }));
      if (!term) return { root, groups };
      const matches = groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) =>
            [root.name, group.name, item.name].some((value) =>
              value.toLowerCase().includes(term),
            ),
          ),
        }))
        .filter(
          (group) =>
            group.items.length || group.name.toLowerCase().includes(term),
        );
      return { root, groups: matches };
    })
    .filter(
      (block) =>
        !term ||
        block.groups.length ||
        block.root.name.toLowerCase().includes(term),
    );
  return {
    blocks,
    rootKind: menu ? ("menu" as const) : ("floor" as const),
    groupKind: menu ? ("category" as const) : ("room" as const),
    itemKind: menu ? ("dish" as const) : ("table" as const),
  };
}
export function detail(item: Entry) {
  if (item.capacity !== undefined) return item.capacity + " seats";
  return item.available ? "NPR " + item.price : "Sold out";
}
