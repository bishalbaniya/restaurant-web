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
  const [selected, pick] = useState(""),
    [draft, edit] = useState<Table | Floor>();
  if (!q.data)
    return (
      <button onClick={() => q.refetch()}>
        {q.isError ? "Retry" : "Loading…"}
      </button>
    );
  const { floors, tables, waiters } = q.data;
  const floor = floors.find((f) => f.id === selected) ?? floors[0];
  const rows = tables.filter((t) => t.floor === floor?.id);
  function save(b: Command) {
    run(async () => {
      const r = await request<{ id: string }>("layout", s.token, b);
      if (b.action === "floor") pick(r.id);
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
          save(t);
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
              Label
              <input
                value={t.label}
                onChange={(e) => edit({ ...t, label: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["number", "capacity"] as const).map((k) => (
                <label key={k}>
                  {k}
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
                onChange={(e) => edit({ ...t, waiter: e.target.value || null })}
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
            <small>Drag to move. Drag the corner to resize.</small>
            <div className="relative aspect-square bg-white border rounded-lg overflow-hidden">
              {tables
                .filter((r) => r.floor === t.floor && r.id !== t.id)
                .map((r) => (
                  <div
                    key={r.id}
                    className="absolute bg-gray-100 text-center"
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
                className="absolute select-none touch-none bg-emerald-800 text-white text-center"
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
                <span className="absolute bottom-0 right-0 cursor-se-resize p-1">
                  ↘
                </span>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(["x", "y", "w", "h"] as const).map((k) => (
                <label key={k}>
                  {k} %
                  <input
                    type="number"
                    step="any"
                    value={t[k]}
                    onChange={(e) => edit({ ...t, [k]: +e.target.value })}
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <button className="primary">Save {t.action}</button>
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
                  x: 10,
                  y: 10,
                  w: 24,
                  h: 18,
                })
              }
            >
              Add table
            </button>
          </div>
          {rows.map((t) => (
            <article key={t.id}>
              <button onClick={() => edit({ action: "table", ...t })}>
                {t.label || "Table " + t.number} · {t.capacity} seats ·{" "}
                {t.status}
              </button>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
