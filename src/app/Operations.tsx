import Layout from "./Layout";
import { floorPlans, groups, tableState, time } from "./serviceGroups";
import { navigation } from "./navigation";
import BranchTools from "./BranchTools";
import { Alerts } from "./Alerts";
import Manage from "./Manage";
import { Notices } from "./Notices";
import { useState, type ReactNode } from "react";
import {
  useData,
  request,
  update,
  Failure,
  type Body,
  type Session,
  type Result,
} from "./api";
import Team from "./Team";
type Table = Result<"/api/v2/tables">[number];
type Draft = Body<"/api/v2/orders">;
type Payment = Body<"/api/v2/payments">;
type Basket = {
  label: string;
  draft: Draft;
  names: string[];
  locked?: boolean;
};
type Props = { s: Session; run: (fn: () => Promise<void>) => void };
export function List({
  query,
  children,
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    refetch: () => unknown;
    data?: unknown[];
  };
  children: ReactNode;
}) {
  if (query.isPending)
    return <div className="skeleton" role="status" aria-label="Loading" />;
  if (query.isError)
    return <button onClick={() => query.refetch()}>Can’t load. Retry</button>;
  return query.data?.length && children ? (
    <div className="gridlist">{children}</div>
  ) : (
    <p className="empty-state">Nothing here yet</p>
  );
}
const icons: Record<string, string> = {
  Tables: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Orders: "M9 5H5v16h14V5h-4 M9 3h6v4H9z M9 12h6 M9 16h4",
  Kitchen:
    "M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 9h1a3 3 0 0 1 0 6h-1 M6 3v2 M10 3v2 M14 3v2",
  Checkout: "M3 5h18v14H3z M3 10h18 M7 15h3",
  Receipts: "M5 3h14v18l-4-2-3 2-3-2-4 2z M9 8h6 M9 13h6",
  Team: "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 4a3 3 0 0 1 0 6 M18 14q4 1 4 7",
  Manage: "M3 7h4m4 0h10 M3 17h10m4 0h4 M7 4h4v6H7z M13 14h4v6h-4z",
};

export default function Operations({
  s,
  refresh,
}: {
  s: Session;
  refresh: () => Promise<void>;
}) {
  const { tabs, tools } = navigation(s);
  const [tab, go] = useState(tabs[0]),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  const key = ["round", s.restaurantId, s.branchId, s.employee].join("/");
  const [drafts, setDrafts] = useState<Basket[]>(() => {
    const old = JSON.parse(localStorage.getItem(key) || "[]");
    return (Array.isArray(old) ? old : [old]).filter(
      (b) => b?.draft.items.length,
    );
  });
  const [basket, set] = useState<Basket | null>(null);
  function save(b: Basket | null) {
    const id = b?.draft.requestId ?? basket?.draft.requestId;
    const next = drafts.filter((item) => item.draft.requestId !== id);
    if (b?.draft.items.length) next.unshift(b);
    localStorage.setItem(key, JSON.stringify(next));
    setDrafts(next);
    set(b);
  }
  function start(
    kind: Draft["kind"],
    t?: Pick<Table, "id" | "label" | "floor" | "session">,
  ) {
    const existing = t && drafts.find((b) => b.draft.table === t.id);
    if (existing) return set(existing);
    save({
      label: t
        ? [t.label, t.floor].filter(Boolean).join(" · ")
        : kind === "takeaway"
          ? "Takeaway"
          : "Delivery",
      names: [],
      draft: {
        kind,
        table: t?.id,
        session: t?.session,
        requestId: crypto.randomUUID(),
        items: [],
      },
    });
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    show("");
    try {
      await fn();
    } catch (e) {
      show(e instanceof Failure ? e.message : "Can’t connect. Try again.");
    } finally {
      wait(false);
    }
  }
  function destination(t: string) {
    return (
      <button
        key={t}
        disabled={busy}
        aria-pressed={t === tab}
        onClick={() => {
          set(null);
          go(t);
          show("");
          window.scrollTo(0, 0);
        }}
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={icons[t]} />
        </svg>
        {t}
      </button>
    );
  }
  const props = { s, run };
  return (
    <>
      {s.role !== "admin" && <Notices s={s} />}
      {tabs.length > 1 && (
        <nav className="workspace-nav" aria-label="Workspace">
          {tabs.map(destination)}
        </nav>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy} className="workspace-content">
        <div className="row">
          <h1>{basket ? basket.label : tab}</h1>
          {!basket && tools.length > 0 && (
            <nav aria-label="Administration" className="admin-tools">
              {tools.map(destination)}
            </nav>
          )}
          {basket && (
            <button className="secondary" onClick={() => set(null)}>
              Back to tables
            </button>
          )}
        </div>
        {tab === "Tables" && !basket && drafts.length > 0 && (
          <section className="drafts">
            <h2>Drafts</h2>
            <div className="flex flex-wrap gap-2">
              {drafts.map((item) => (
                <button
                  className="secondary"
                  key={item.draft.requestId}
                  onClick={() => set(item)}
                >
                  {item.draft.customer || item.label} ·{" "}
                  {item.locked
                    ? "Check submission"
                    : item.draft.items.reduce((n, i) => n + i.quantity, 0) +
                      " items"}{" "}
                  · {item.names.slice(0, 2).join(", ")}
                </button>
              ))}
            </div>
          </section>
        )}
        {tab === "Manage" && !s.owner ? (
          <BranchTools {...props} refresh={refresh} />
        ) : tab === "Manage" ? (
          <Manage {...props} refresh={refresh} />
        ) : tab === "Team" ? (
          <Team {...props} refresh={refresh} />
        ) : tab === "Kitchen" ? (
          <Kitchen {...props} />
        ) : tab === "Tables" ? (
          basket ? (
            <Compose
              {...props}
              basket={basket}
              save={save}
              done={() => {
                save(null);
                go("Orders");
              }}
            />
          ) : (
            <Tables
              error={error}
              {...props}
              relocate={(t, target, session) => {
                const next = drafts.map((b) =>
                  b.draft.table === t.id
                    ? {
                        ...b,
                        label: target.label + " · " + target.floor,
                        draft: { ...b.draft, table: target.id, session },
                      }
                    : b,
                );
                localStorage.setItem(key, JSON.stringify(next));
                setDrafts(next);
              }}
              start={start}
              drafts={drafts}
            />
          )
        ) : tab === "Orders" ? (
          <Orders
            {...props}
            drafts={drafts}
            add={(o) => {
              if (!o.tableId || !o.session) return;
              go("Tables");
              start("dine_in", {
                id: o.tableId,
                label: o.destination,
                floor: "",
                session: o.session,
              });
            }}
          />
        ) : (
          <Billing key={tab} {...props} paid={tab === "Receipts"} />
        )}
      </fieldset>
    </>
  );
}
function Tables({
  error,
  s,
  run,
  relocate,
  drafts,
  start,
}: {
  s: Session;
  error: string;
  drafts: Basket[];
  run: Props["run"];
  relocate: (t: Table, target: Table, session: string | null) => void;
  start: (
    k: Draft["kind"],
    t?: Pick<Table, "id" | "label" | "floor" | "session">,
  ) => void;
}) {
  const q = useData(s, "/api/v2/tables");
  const [filter, search] = useState("");
  const [editing, edit] = useState(false);
  const [filters, showFilters] = useState(false);
  const [area, choose] = useState("");
  const [open, toggle] = useState("");
  function change(t: Table, body: Body<"/api/v2/tables">, target?: Table) {
    run(async () => {
      await request("tables", s.token, body);
      if (target) relocate(t, target, t.session);
      toggle("");
      update("orders");
      await q.refetch();
    });
  }
  const [state, setState] = useState("");
  const history = useData(s, "/api/v2/orders", "?table=" + open, !!open);
  const areas = Array.from(new Set(q.data?.map((t) => t.floor)));
  if (editing)
    return (
      <>
        <button className="secondary" onClick={() => edit(false)}>
          Back to tables
        </button>
        <Layout s={s} run={run} />
      </>
    );
  const matches = (t: Table) =>
    (!state || tableState(t) === state) &&
    (!area || t.floor === area) &&
    (t.label + " " + t.floor)
      .toLowerCase()
      .includes(filter.trim().toLowerCase());
  const plans = floorPlans(q.data ?? []);
  const tile = (t: Table) => {
    const status = tableState(t);
    return (
      <button
        key={t.id}
        className="table-tile"
        data-state={status}
        onClick={() => toggle(t.id)}
        title={t.label + " · " + t.floor + " · " + t.capacity + " seats"}
        aria-label={t.label + " · " + status + " · " + t.floor}
      >
        <b>{t.label}</b>
        <small>
          {drafts.some((d) => d.draft.table === t.id) ? "Draft" : status}
        </small>
      </button>
    );
  };
  return (
    <>
      <div className="floor-tools">
        <button aria-expanded={filters} onClick={() => showFilters(!filters)}>
          {state || area || filter || "Filter"}
        </button>
        <button onClick={() => start("takeaway")}>Takeaway</button>
        <button onClick={() => start("delivery")}>Delivery</button>
        {(s.role === "admin" || s.role === "manager") && (
          <button onClick={() => edit(true)}>Edit layout</button>
        )}
      </div>
      {filters && (
        <div className="floor-tools">
          <input
            type="search"
            aria-label="Find a table"
            placeholder="Find a table or room"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {areas.length > 1 && (
            <select
              aria-label="Floor or room"
              value={area}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All areas</option>
              {areas.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Table status"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">All statuses</option>
            {["Available", "Seated", "Reserved", "Checkout", "Unavailable"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          <button
            onClick={() => {
              setState("");
              search("");
              choose("");
              showFilters(false);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {q.isError ? (
        <button onClick={() => q.refetch()}>Retry loading tables</button>
      ) : q.isPending ? (
        <div className="skeleton" />
      ) : !q.data?.some(matches) ? (
        <p>No matching tables</p>
      ) : (
        plans.map((plan) => {
          const placed = plan.placed.filter(matches),
            loose = plan.loose.filter(matches);
          if (!placed.length && !loose.length) return null;
          return (
            <section key={plan.id} className="service-floor">
              <h2>{plan.name}</h2>
              {placed.length > 0 && (
                <div className="floor-scroll">
                  <div
                    className="floor-canvas"
                    style={{
                      minWidth: plan.width,
                      aspectRatio: "100 / " + plan.span,
                    }}
                  >
                    {placed.map((t) => (
                      <div
                        key={t.id}
                        style={{
                          position: "absolute",
                          left: t.x + "%",
                          top: (100 * (t.y - plan.top)) / plan.span + "%",
                          width: t.w + "%",
                          height: (100 * t.h) / plan.span + "%",
                          padding: 2,
                          borderRadius: ["circle", "round"].includes(t.shape)
                            ? "50%"
                            : "10px",
                        }}
                      >
                        {tile(t)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {!!loose.length && (
                <div className="seat-grid">{loose.map(tile)}</div>
              )}
            </section>
          );
        })
      )}
      {q.data
        ?.filter((t) => t.id === open)
        .map((t) => (
          <dialog
            className="table-sheet"
            key={t.id}
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={() => toggle("")}
          >
            <div className="row">
              <h2>
                {t.label} · {tableState(t)}
              </h2>
              <button onClick={() => toggle("")}>Close</button>
            </div>
            <small>
              {t.floor} · {t.capacity} seats
            </small>
            {!!error && <p role="alert">{error}</p>}
            {["Available", "Seated"].includes(tableState(t)) && (
              <button className="primary" onClick={() => start("dine_in", t)}>
                {drafts.some((d) => d.draft.table === t.id)
                  ? "Resume draft"
                  : t.session
                    ? "Add round"
                    : "Start order"}
              </button>
            )}
            {(t.bill ||
              (t.billable && !drafts.some((d) => d.draft.table === t.id))) && (
              <button
                className="secondary"
                onClick={() =>
                  run(async () => {
                    await request(
                      t.bill ? "checkout/undo" : "checkout",
                      s.token,
                      t.bill ? { bill: t.bill } : { order: t.billable },
                    );
                    await update("checkout");
                    toggle("");
                  })
                }
              >
                {t.bill ? "Undo checkout" : "Request checkout"}
              </button>
            )}
            {t.session && t.ordered && (
              <OrderHistory history={history} current={t.session} />
            )}
            <details>
              <summary>Previous orders</summary>
              <OrderHistory history={history} current={null} />
            </details>
            {t.bookings.map((r) => (
              <div key={r.id}>
                <strong>
                  {r.customer} · {r.guests}
                </strong>
                <small>
                  {new Date(r.starts).toLocaleString()} –{" "}
                  {new Date(r.ends).toLocaleTimeString()}
                </small>
                {r.active && !t.session && (
                  <button
                    onClick={() =>
                      change(t, { action: "seat", table: t.id, booking: r.id })
                    }
                  >
                    Seat party
                  </button>
                )}
                <button
                  onClick={() =>
                    confirm("Cancel booking for " + r.customer + "?") &&
                    change(t, { action: "cancel", table: t.id, booking: r.id })
                  }
                >
                  Cancel booking
                </button>
              </div>
            ))}
            <div className="grid gap-2">
              {tableState(t) === "Available" &&
                !drafts.some((d) => d.draft.table === t.id) && (
                  <button
                    className="secondary"
                    onClick={() => change(t, { action: "seat", table: t.id })}
                  >
                    Seat now
                  </button>
                )}
              {t.session &&
                !t.checkout &&
                !drafts.some((d) => d.draft.table === t.id && d.locked) && (
                  <>
                    {!t.ordered &&
                      !drafts.some((d) => d.draft.table === t.id) && (
                        <button
                          onClick={() =>
                            change(t, {
                              action: "release",
                              table: t.id,
                              session: t.session!,
                            })
                          }
                        >
                          Release table
                        </button>
                      )}
                    <label>
                      Move party to
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const target = q.data?.find(
                            (x) => x.id === e.target.value,
                          );
                          e.target.value = "";
                          if (
                            target &&
                            confirm(
                              "Move party and orders to " + target.label + "?",
                            )
                          )
                            change(
                              t,
                              {
                                action: "move",
                                table: t.id,
                                session: t.session!,
                                target: target.id,
                              },
                              target,
                            );
                        }}
                      >
                        <option value="">Choose table</option>
                        {q.data
                          ?.filter(
                            (x) =>
                              x.status === "free" &&
                              x.capacity >= (t.covers ?? 1) &&
                              !x.bookings.some((r) => r.active) &&
                              !drafts.some((d) => d.draft.table === x.id),
                          )
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.label} · {x.floor}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                )}
              <details>
                <summary>New reservation</summary>{" "}
                <form
                  className="grid gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    change(t, {
                      action: "reserve",
                      table: t.id,
                      customer: String(f.get("guest")),
                      guests: Number(f.get("guests")),
                      starts: new Date(
                        f.get("date") + "T" + f.get("time"),
                      ).toISOString(),
                      minutes: Number(f.get("duration")),
                    });
                  }}
                >
                  <label>
                    Guest name
                    <input required name="guest" maxLength={100} />
                  </label>
                  <label>
                    Guests
                    <input
                      required
                      type="number"
                      min="1"
                      max={t.capacity}
                      name="guests"
                      defaultValue={1}
                    />
                  </label>
                  <div className="reservation-time">
                    <label>
                      Date
                      <input
                        required
                        type="date"
                        name="date"
                        defaultValue={new Date(
                          Date.now() - new Date().getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 10)}
                      />
                    </label>
                    <label>
                      Arrival
                      <input
                        required
                        type="time"
                        name="time"
                        defaultValue={new Date().toTimeString().slice(0, 5)}
                      />
                    </label>
                  </div>
                  <label>
                    Minutes
                    <input
                      required
                      type="number"
                      min="15"
                      max="720"
                      name="duration"
                      defaultValue="90"
                    />
                  </label>
                  <button className="primary">Reserve table</button>
                </form>
              </details>
            </div>
          </dialog>
        ))}
    </>
  );
}
function OrderHistory({
  history,
  current,
}: {
  history: {
    isPending: boolean;
    isError: boolean;
    data?: Result<"/api/v2/orders">;
  };
  current: string | null;
}) {
  const rounds =
    history.data
      ?.filter((o) => (current ? o.session === current : o.status === "paid"))
      .sort((a, b) => Date.parse(b.placed) - Date.parse(a.placed)) ?? [];
  if (history.isPending || history.isError)
    return <p>{history.isError ? "History unavailable" : "Loading orders…"}</p>;
  return (
    <div>
      {current && <h3>Current visit</h3>}
      {!rounds.length && <p>No orders yet</p>}
      {rounds.map((o) => (
        <div key={o.id} className="order-round">
          <strong>{new Date(o.placed).toLocaleString()}</strong>
          {o.items.map((i) => (
            <p key={i.id}>
              {i.quantity} × {i.name} · {i.status} {i.notes}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}
function Compose({
  s,
  run,
  basket: b,
  save,
  done,
}: Props & {
  basket: Basket;
  save: (b: Basket | null) => void;
  done: () => void;
}) {
  const [search, find] = useState(""),
    [offset, page] = useState(0);
  const q = useData(
    s,
    "/api/v2/menu",
    "?search=" + encodeURIComponent(search) + "&offset=" + offset,
  );
  const d = b.draft;
  function patch(p: Partial<Draft>) {
    save({ ...b, draft: { ...d, ...p } });
  }
  return (
    <>
      <section className="current-round">
        <div className="row">
          <h2>
            {b.locked
              ? "Awaiting confirmation"
              : d.items.length
                ? "Current order"
                : "New round"}
          </h2>
          {!b.locked && (
            <button
              onClick={() => {
                if (!d.items.length || confirm("Discard this round?"))
                  save(null);
              }}
            >
              Discard
            </button>
          )}
        </div>
        {d.kind !== "dine_in" && !b.locked && (
          <label>
            Customer name
            <input
              value={d.customer ?? ""}
              maxLength={80}
              placeholder="Name for this order"
              onChange={(e) => patch({ customer: e.target.value })}
            />
          </label>
        )}
        {d.items.map((i, n) => (
          <article key={n}>
            <div className="row">
              <strong>
                {i.quantity} × {b.names[n]}
              </strong>
              {!b.locked && (
                <div className="flex gap-1">
                  {[-1, 1].map((delta) => (
                    <button
                      className="secondary"
                      key={delta}
                      disabled={
                        i.quantity + delta < 1 || i.quantity + delta > 99
                      }
                      onClick={() =>
                        patch({
                          items: d.items.map((item, k) =>
                            k === n
                              ? { ...item, quantity: item.quantity + delta }
                              : item,
                          ),
                        })
                      }
                    >
                      {delta === 1 ? "+" : "−"}
                    </button>
                  ))}
                </div>
              )}
              {!b.locked && (
                <button
                  onClick={() =>
                    save({
                      ...b,
                      names: b.names.filter((_, k) => k !== n),
                      draft: { ...d, items: d.items.filter((_, k) => k !== n) },
                    })
                  }
                >
                  Remove
                </button>
              )}
            </div>
            {b.locked ? (
              <small>{i.notes}</small>
            ) : (
              <details>
                <summary>{i.notes || "Add note"}</summary>
                <input
                  aria-label="Dish note"
                  maxLength={300}
                  value={i.notes || ""}
                  onChange={(e) =>
                    patch({
                      items: d.items.map((item, k) =>
                        k === n ? { ...item, notes: e.target.value } : item,
                      ),
                    })
                  }
                />
              </details>
            )}
          </article>
        ))}
        {!b.locked && (
          <label>
            <input
              type="checkbox"
              checked={!!d.priority}
              onChange={(e) => patch({ priority: e.target.checked })}
            />{" "}
            <span className="priority">Priority</span>
          </label>
        )}
        {!b.locked && (
          <details>
            <summary>{d.notes || "Add order note"}</summary>
            <textarea
              maxLength={400}
              aria-label="Order note"
              value={d.notes || ""}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </details>
        )}
        {!!d.items.length && (
          <button
            className="primary"
            disabled={!b.locked && d.kind !== "dine_in" && !d.customer?.trim()}
            onClick={() =>
              run(async () => {
                save({ ...b, locked: true });
                try {
                  await request("orders", s.token, d);
                  update("orders");
                  done();
                } catch (e) {
                  if (e instanceof Failure && [400, 409].includes(e.status))
                    save({ ...b, locked: false });
                  throw e;
                }
              })
            }
          >
            {b.locked ? "Check submission and retry" : "Send to kitchen"}
          </button>
        )}
      </section>
      {!b.locked && (
        <>
          <input
            placeholder="Search dishes"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              page(0);
            }}
          />
          <List query={q}>
            {q.data?.map((i) => (
              <article className="menu-dish" key={i.id}>
                <div className="row">
                  <small>{i.category}</small>
                  <h2>
                    {i.name} · {i.price}
                  </h2>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const options = form.getAll("option").map(String);
                    const names = i.groups.flatMap((g) =>
                      g.options
                        .filter((o) => options.includes(o.id))
                        .map((o) => o.name),
                    );
                    save({
                      ...b,
                      names: [...b.names, [i.name, ...names].join(" · ")],
                      draft: {
                        ...d,
                        items: [
                          ...d.items,
                          {
                            dish: i.id,
                            price: i.price,
                            notes: String(form.get("notes")),
                            quantity: Number(form.get("qty")),
                            options,
                          },
                        ],
                      },
                    });
                    e.currentTarget.reset();
                    e.currentTarget
                      .querySelector("details")
                      ?.removeAttribute("open");
                  }}
                >
                  {i.groups.map((g, k) => (
                    <fieldset key={k}>
                      <legend>
                        {g.name} · choose {g.min}–{g.max}
                      </legend>
                      {g.options.map((o) => (
                        <label className="block" key={o.id}>
                          <input type="checkbox" name="option" value={o.id} />{" "}
                          {o.name} · {o.price}
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <div className="dish-controls">
                    <details>
                      <summary>✎ Add note</summary>
                      <input
                        name="notes"
                        placeholder="Preparation notes"
                        maxLength={300}
                      />
                    </details>
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={(e) =>
                          (
                            e.currentTarget.form!.elements.namedItem(
                              "qty",
                            ) as HTMLInputElement
                          ).stepDown()
                        }
                      >
                        −
                      </button>
                      <input
                        aria-label="Quantity"
                        type="number"
                        required
                        min={1}
                        max={99}
                        name="qty"
                        defaultValue={1}
                      />
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={(e) =>
                          (
                            e.currentTarget.form!.elements.namedItem(
                              "qty",
                            ) as HTMLInputElement
                          ).stepUp()
                        }
                      >
                        +
                      </button>
                      <button className="primary">Add item</button>
                    </div>
                  </div>
                </form>
              </article>
            ))}
          </List>
          <div className="row">
            {offset > 0 && (
              <button onClick={() => page(offset - 40)}>Previous</button>
            )}
            {q.data?.length === 40 && (
              <button onClick={() => page(offset + 40)}>Next</button>
            )}
          </div>
        </>
      )}
    </>
  );
}
function Kitchen({ s, run }: Props) {
  const q = useData(s, "/api/v2/kitchen"),
    [station, filter] = useState("");
  const lines = q.data?.filter((i) => !station || i.station === station) ?? [];
  const tickets = groups(lines, (i) => i.ticket);
  return (
    <>
      {s.role === "admin" && <Alerts ids={q.data?.map((i) => i.ticket)} />}
      <select
        className="kitchen-filter"
        aria-label="Station"
        value={station}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">All stations</option>
        {Array.from(new Set([station, ...(q.data ?? []).map((t) => t.station)]))
          .filter(Boolean)
          .map((x) => (
            <option key={x}>{x}</option>
          ))}
      </select>
      <div className="service-list">
        <List query={{ ...q, data: lines }}>
          {tickets.map(([i, ...rest]) => (
            <article className="kitchen-ticket" key={i.ticket}>
              <div className="row">
                <h2>{i.destination}</h2>
                {i.priority && <strong className="priority">Priority</strong>}
                <small>{i.minutes} min</small>
              </div>
              {rest.length > 0 && (
                <div className="batch-actions">
                  {(["pending", "preparing"] as const).map((status) => {
                    const ids = [i, ...rest]
                      .filter((line) => line.status === status)
                      .map((line) => line.id);
                    return (
                      ids.length > 0 && (
                        <button
                          className="secondary"
                          key={status}
                          onClick={() =>
                            run(async () => {
                              await request("kitchen", s.token, {
                                ids,
                                status:
                                  status === "pending" ? "preparing" : "ready",
                              });
                              await update("kitchen");
                            })
                          }
                        >
                          {status === "pending"
                            ? "Start all"
                            : "Mark all ready"}{" "}
                          ({ids.length})
                        </button>
                      )
                    );
                  })}
                </div>
              )}
              {[i, ...rest].map((i) => (
                <div key={i.id} className="ticket-line">
                  <div>
                    <strong>
                      {i.quantity} × {i.dish}
                    </strong>
                    <small>
                      {[
                        i.station,
                        i.status,
                        rest.length ? i.minutes + " min" : "",
                        ...i.modifiers,
                        i.notes,
                        i.orderNote,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <button
                    className="primary"
                    onClick={() =>
                      run(async () => {
                        await request("kitchen/" + i.id, s.token, {
                          status:
                            i.status === "pending" ? "preparing" : "ready",
                        });
                        await update("kitchen");
                      })
                    }
                  >
                    {i.status === "pending" ? "Start preparing" : "Mark ready"}
                  </button>
                </div>
              ))}{" "}
            </article>
          ))}
        </List>
      </div>
    </>
  );
}
function Orders({
  s,
  run,
  drafts,
  add,
}: Props & {
  drafts: Basket[];
  add: (o: Result<"/api/v2/orders">[number]) => void;
}) {
  const q = useData(s, "/api/v2/orders");
  const [expanded, expand] = useState<string[]>([]);
  return (
    <div className="service-list">
      <List query={q}>
        {groups(q.data ?? [], (o) => o.id).map((rounds) => {
          const first = rounds[0];
          const key = first.session ?? "pickup" + first.id;
          const items = rounds.flatMap((o) => o.items);
          const ready = items
            .filter((i) => i.status === "ready")
            .map((i) => i.id);
          const serveLabel = items.every(
            (i) => i.status === "ready" || i.status === "served",
          )
            ? "Mark all served"
            : "Mark ready items served";
          const served = items.reduce(
            (n, i) => n + (i.status === "served" ? i.quantity : 0),
            0,
          );
          const details = expanded.includes(key);
          return (
            <article key={key} className="order-summary">
              <div className="row">
                <h2>{first.destination}</h2>
                {first.tableId && first.status !== "bill_requested" && (
                  <button className="secondary" onClick={() => add(first)}>
                    + Add round
                  </button>
                )}
              </div>
              {served > 0 && (
                <button
                  className="served-toggle"
                  aria-expanded={details}
                  onClick={() =>
                    expand(
                      details
                        ? expanded.filter((x) => x !== key)
                        : [...expanded, key],
                    )
                  }
                >
                  {served} served {details ? "▴" : "▾"}
                </button>
              )}
              {rounds
                .filter(
                  (o) => details || o.items.some((i) => i.status !== "served"),
                )
                .map((o) => (
                  <section className="order-round" key={o.id}>
                    <small>
                      {time(o.placed)}{" "}
                      {o.priority && (
                        <strong className="priority">Priority</strong>
                      )}
                    </small>
                    {o.notes && <p>{o.notes}</p>}
                    {o.items
                      .filter((i) => details || i.status !== "served")
                      .map((i) => (
                        <div key={i.id} className="order-line">
                          <span>
                            {i.quantity} × {i.name}{" "}
                            {i.notes && <small>· {i.notes}</small>}
                          </span>
                          <small>{i.status}</small>
                        </div>
                      ))}
                  </section>
                ))}
              {ready.length > 0 && (
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      await request("items/serve", s.token, { ids: ready });
                      await update("service");
                    })
                  }
                >
                  {serveLabel}
                </button>
              )}
              {first.status === "bill_requested" && !first.bill && (
                <small>Payment started</small>
              )}
              {(first.bill ||
                (rounds.every((o) => o.status === "served") &&
                  !drafts.some(
                    (d) => first.session && d.draft.session === first.session,
                  ))) && (
                <button
                  className={first.bill ? "secondary" : "primary"}
                  onClick={() =>
                    run(async () => {
                      await request(
                        first.bill ? "checkout/undo" : "checkout",
                        s.token,
                        first.bill ? { bill: first.bill } : { order: first.id },
                      );
                      await update("checkout");
                    })
                  }
                >
                  {first.bill ? "Undo checkout" : "Request checkout"}
                </button>
              )}
            </article>
          );
        })}
      </List>
    </div>
  );
}
function Billing({ s, run, paid }: Props & { paid: boolean }) {
  const [copyStatus, setCopyStatus] = useState({ id: "", message: "" });
  const [offset, page] = useState(0);
  const q = useData(s, "/api/v2/bills", "?paid=" + paid + "&offset=" + offset);
  const key = ["payment", s.restaurantId, s.branchId, s.employee].join("/");
  const [pending, set] = useState<Payment | null>(() =>
    JSON.parse(localStorage.getItem(key) || "null"),
  );
  function pay(p: Payment, retry = false) {
    run(async () => {
      localStorage.setItem(key, JSON.stringify(p));
      set(p);
      let recorded = false;
      if (retry)
        try {
          await request("payments/" + p.requestId, s.token);
          recorded = true;
        } catch (e) {
          if (!(e instanceof Failure && e.status === 404)) throw e;
        }
      try {
        if (!recorded) await request("payments", s.token, p);
      } catch (e) {
        if (e instanceof Failure && [400, 409].includes(e.status)) {
          localStorage.removeItem(key);
          set(null);
          update("payments");
          throw new Failure(
            e.status,
            "Can’t record payment. Check the balance.",
          );
        }
        throw new Failure(
          e instanceof Failure ? e.status : 0,
          "Payment unconfirmed. Check before retrying.",
        );
      }
      localStorage.removeItem(key);
      set(null);
      update("payments");
    });
  }
  return (
    <>
      {pending && (
        <button className="primary" onClick={() => pay(pending, true)}>
          Reconcile {pending.amount} · {pending.method} and retry if missing
        </button>
      )}
      <List query={q}>
        {q.data?.map((b) => (
          <article key={b.id} className={paid ? "paid-receipt" : undefined}>
            {paid && (
              <>
                <h2>{b.receipt.restaurant}</h2>
                <small>
                  {b.receipt.branch} ·{" "}
                  {b.paid_at && new Date(b.paid_at).toLocaleString()}
                </small>
              </>
            )}
            <h2>
              {b.destination} · {b.number} {!paid && b.receipt.restaurant}
            </h2>
            <small>
              {b.receipt.address} {b.receipt.pan && " · PAN " + b.receipt.pan}
            </small>
            {b.receipt.lines.map((l, k) => (
              <div className="row" key={k}>
                <span>
                  {l.quantity} × {l.name}{" "}
                  {l.options.map((o) => o.name).join(", ")}
                </span>
                {l.total}
              </div>
            ))}
            <small>
              Subtotal {b.subtotal} · Tax {b.tax} · Discount {b.discount}
            </small>
            <strong>Total NPR {b.total}</strong>
            {paid ? (
              <>
                {b.receipt.payments?.map((p, k) => (
                  <p key={k}>
                    {p.method} · {p.amount} {p.reference}
                  </p>
                ))}
                <button
                  onClick={(e) => {
                    const el = e.currentTarget.closest("article")!;
                    document
                      .querySelector(".printing")
                      ?.classList.remove("printing");
                    el.classList.add("printing");
                    window.addEventListener(
                      "afterprint",
                      () => el.classList.remove("printing"),
                      { once: true },
                    );
                    window.print();
                  }}
                >
                  Print receipt
                </button>
                <button
                  className="secondary"
                  onClick={async () => {
                    const r = b.receipt;
                    const text = [
                      r.restaurant,
                      r.branch,
                      r.address,
                      r.pan && "PAN " + r.pan,
                      "Receipt " + b.number,
                      b.paid_at && new Date(b.paid_at).toLocaleString(),
                      b.destination,
                      "────────────",
                      ...r.lines.map(
                        (l) =>
                          l.quantity +
                          " × " +
                          l.name +
                          (l.options.length
                            ? " (" +
                              l.options.map((o) => o.name).join(", ") +
                              ")"
                            : "") +
                          "   " +
                          l.total,
                      ),
                      "Subtotal " + b.subtotal,
                      "Discount " + b.discount,
                      "Tax " + b.tax,
                      "Total NPR " + b.total,
                      ...(r.payments ?? []).map(
                        (p) => "Paid by " + p.method + "   " + p.amount,
                      ),
                    ]
                      .filter(Boolean)
                      .join("\n");
                    try {
                      if (navigator.share) await navigator.share({ text });
                      else if (navigator.clipboard) {
                        await navigator.clipboard.writeText(text);
                        setCopyStatus({ id: b.id, message: "Receipt copied" });
                      } else window.prompt("Copy receipt", text);
                    } catch (error) {
                      if (
                        error instanceof DOMException &&
                        error.name === "AbortError"
                      )
                        return;
                      window.prompt("Copy receipt", text);
                    }
                  }}
                >
                  {typeof navigator.share === "function"
                    ? "Share text"
                    : "Copy receipt"}
                </button>
                {copyStatus.id === b.id && (
                  <small className="print:hidden" role="status">
                    {copyStatus.message}
                  </small>
                )}
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  pay({
                    bill: b.id,
                    requestId: crypto.randomUUID(),
                    expectedBalance: b.balance,
                    amount: String(f.get("amount")),
                    method: f.get("method") as Payment["method"],
                    reference: String(f.get("reference")),
                    confirmed: f.has("confirmed"),
                  });
                }}
                key={b.balance}
              >
                <label>
                  Balance {b.balance}
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    pattern="[0-9]+[.][0-9]{2}"
                    defaultValue={b.balance}
                  />
                </label>
                <select name="method" aria-label="Payment method">
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="online">QR transfer</option>
                </select>
                <input
                  name="reference"
                  placeholder="Reference (required for QR)"
                />
                <label>
                  <input type="checkbox" name="confirmed" /> I verified the QR
                  transfer
                </label>
                <button className="primary" disabled={!!pending}>
                  Record payment
                </button>
              </form>
            )}
          </article>
        ))}
      </List>
      <div className="row">
        {offset > 0 && (
          <button onClick={() => page(offset - 40)}>Previous</button>
        )}
        {q.data?.length === 40 && (
          <button onClick={() => page(offset + 40)}>Next</button>
        )}
      </div>
    </>
  );
}
