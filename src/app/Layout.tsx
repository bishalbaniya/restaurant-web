import { useState } from "react";
import {
  request,
  update,
  useData,
  type Session,
  type Result,
  type Body,
} from "./api";
type Data = Result<"/api/v2/layout">;
type Command = Body<"/api/v2/layout">;
type Table = Extract<Command, { action: "table" }>;
type Floor = Extract<Command, { action: "floor" }>;
type Box = Pick<Table, "x" | "y" | "w" | "h">;
function overlaps(t: Box, rows: Box[]) {
  return rows.some(
    (r) =>
      t.x < r.x + r.w && r.x < t.x + t.w && t.y < r.y + r.h && r.y < t.y + t.h,
  );
}
function freeSpot(rows: Box[]) {
  for (const [w, h] of [
    [24, 18],
    [18, 14],
    [12, 10],
    [6, 6],
  ])
    for (let y = 0; y + h <= 100; y++)
      for (let x = 0; x + w <= 100; x++)
        if (!overlaps({ x, y, w, h }, rows)) return { x, y, w, h };
  return { x: 0, y: 0, w: 24, h: 18 };
}
const clamp = (n: number, max: number, min = 0) =>
  Math.min(max, Math.max(min, Math.round(n)));
export default function Layout({
  s,
  run,
}: {
  s: Session;
  run: (f: () => Promise<void>) => void;
}) {
  const q = useData(s, "/api/v2/layout");
  const [more, expand] = useState(false);
  const [selected, pick] = useState(""),
    [draft, edit] = useState<Table | Floor>();
  if (!q.data)
    return (
      <button onClick={() => q.refetch()}>
        {q.isError ? "Retry" : "Loading…"}
      </button>
    );
  const { floors, tables, waiters } = q.data;
  const collision =
    draft?.action === "table" &&
    overlaps(
      draft,
      tables.filter((r) => r.floor === draft.floor && r.id !== draft.id),
    );
  const floor = floors.find((f) => f.id === selected) ?? floors[0];
  const rows = tables.filter((t) => t.floor === floor?.id);
  function save(b: Command) {
    run(async () => {
      const r = await request<{ id: string }>("layout", s.token, b);
      if (b.action === "floor") pick(r.id);
      if (b.action === "table") pick(b.floor);
      expand(false);
      edit(undefined);
      update("layout");
    });
  }
  if (draft) {
    const t = draft;
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!collision) save(t);
        }}
      >
        <div className="row">
          <h2>{t.action === "table" ? "Table" : "Floor"}</h2>
          <button type="button" onClick={() => edit(undefined)}>
            Cancel
          </button>
        </div>
        {t.action === "floor" ? (
          <>
            <label>
              Floor name
              <input
                required
                value={t.name}
                onChange={(e) => edit({ ...t, name: e.target.value })}
              />
            </label>
            <label>
              Display order
              <input
                type="number"
                min="0"
                required
                value={t.position}
                onChange={(e) => edit({ ...t, position: +e.target.value })}
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Table name (optional)
              <input
                value={t.label}
                onChange={(e) => edit({ ...t, label: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["number", "capacity"] as const).map((k) => (
                <label key={k}>
                  {k === "number" ? "Number" : "Seats"}
                  <input
                    type="number"
                    min="1"
                    required
                    value={t[k] || ""}
                    onChange={(e) => edit({ ...t, [k]: +e.target.value })}
                  />
                </label>
              ))}
            </div>
            <small>Drag the table to move it. Drag ↘ to resize.</small>
            <div className="relative aspect-square border rounded-lg mx-auto w-full max-w-[480px] bg-[#edf3ef]">
              {tables
                .filter((r) => r.floor === t.floor && r.id !== t.id)
                .map((r) => (
                  <div
                    key={r.id}
                    className="absolute bg-[#d3e1db] grid place-items-center border border-white rounded-md overflow-hidden"
                    style={{
                      left: r.x + "%",
                      top: r.y + "%",
                      width: r.w + "%",
                      height: r.h + "%",
                    }}
                  >
                    {r.number}
                  </div>
                ))}
              <div
                data-table-drag
                className="absolute select-none touch-none bg-emerald-800 text-white grid place-items-center cursor-move"
                style={{
                  borderRadius: ["round", "circle"].includes(t.shape)
                    ? "50%"
                    : "8px",
                  left: t.x + "%",
                  top: t.y + "%",
                  width: t.w + "%",
                  height: t.h + "%",
                }}
                onPointerDown={(e) => {
                  const el = e.currentTarget,
                    rect = el.parentElement!.getBoundingClientRect(),
                    resize = e.target !== el,
                    startX = e.clientX,
                    startY = e.clientY;
                  el.setPointerCapture(e.pointerId);
                  el.onpointermove = (move) => {
                    if (!el.hasPointerCapture(move.pointerId)) return;
                    const dx = ((move.clientX - startX) * 100) / rect.width,
                      dy = ((move.clientY - startY) * 100) / rect.height;
                    edit(
                      resize
                        ? {
                            ...t,
                            w: clamp(t.w + dx, 100 - t.x, 5),
                            h: clamp(t.h + dy, 100 - t.y, 5),
                          }
                        : {
                            ...t,
                            x: clamp(t.x + dx, 100 - t.w),
                            y: clamp(t.y + dy, 100 - t.h),
                          },
                    );
                  };
                }}
              >
                {t.number}
                <span className="absolute -bottom-3 -right-3 cursor-se-resize w-7 h-7 bg-white text-emerald-800 border-2 rounded-full grid place-items-center">
                  ↘
                </span>
              </div>
            </div>
            {collision && <p role="alert">Move to an empty space.</p>}
            <button
              type="button"
              aria-expanded={more}
              onClick={() => expand(!more)}
            >
              Table settings {more ? "▴" : "▾"}
            </button>
            {more && (
              <>
                {" "}
                <label>
                  Floor
                  <select
                    value={t.floor}
                    onChange={(e) => edit({ ...t, floor: e.target.value })}
                  >
                    {floors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Waiter
                  <select
                    value={t.waiter ?? ""}
                    onChange={(e) =>
                      edit({ ...t, waiter: e.target.value || null })
                    }
                  >
                    <option value="">Unassigned</option>
                    {waiters.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Status
                  <select
                    disabled={t.status === "occupied"}
                    value={t.status}
                    onChange={(e) =>
                      edit({ ...t, status: e.target.value as Table["status"] })
                    }
                  >
                    {(t.status === "occupied"
                      ? ["occupied"]
                      : ["free", "reserved", "cleaning"]
                    ).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Shape
                  <select
                    value={t.shape}
                    onChange={(e) =>
                      edit({ ...t, shape: e.target.value as Table["shape"] })
                    }
                  >
                    {["rectangle", "square", "circle", "round"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </>
        )}
        <button disabled={!!collision} className="primary">
          Save {t.action}
        </button>
        {t.id && t.revision && (
          <button
            type="button"
            onClick={() => {
              if (confirm("Archive this " + t.action + "?"))
                save({
                  action:
                    t.action === "floor" ? "archiveFloor" : "archiveTable",
                  id: t.id!,
                  revision: t.revision!,
                });
            }}
          >
            Archive {t.action}
          </button>
        )}
      </form>
    );
  }
  return (
    <section>
      <button
        className="primary"
        onClick={() =>
          edit({ action: "floor", name: "", position: floors.length })
        }
      >
        Add floor
      </button>
      {floor && (
        <>
          <select
            aria-label="Floor"
            value={floor.id}
            onChange={(e) => pick(e.target.value)}
          >
            {floors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <p>
            {rows.filter((t) => t.status === "occupied").length} of{" "}
            {rows.length} tables occupied ·{" "}
            {rows.reduce((sum, t) => sum + t.capacity, 0)} seats
          </p>
          <div className="row">
            <button onClick={() => edit({ action: "floor", ...floor })}>
              Edit floor
            </button>
            <button
              onClick={() =>
                edit({
                  action: "table",
                  floor: floor.id,
                  number: Math.max(0, ...rows.map((t) => t.number)) + 1,
                  label: "",
                  capacity: 4,
                  shape: "rectangle",
                  status: "free",
                  waiter: null,
                  ...freeSpot(rows),
                })
              }
            >
              Add table
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {rows.map((t) => (
              <button
                key={t.id}
                className="secondary"
                onClick={() => edit({ action: "table", ...t })}
              >
                {t.label || "Table " + t.number} · {t.capacity} seats ·{" "}
                {t.status}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
