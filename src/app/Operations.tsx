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
    return (
      <button onClick={() => query.refetch()}>Unable to load. Retry</button>
    );
  return query.data?.length && children ? (
    <div className="gridlist">{children}</div>
  ) : (
    <p className="empty-state">Nothing here yet</p>
  );
}
export default function Operations({
  s,
  refresh,
}: {
  s: Session;
  refresh: () => Promise<void>;
}) {
  const tabs =
    s.role === "kitchen"
      ? ["Kitchen"]
      : s.role === "cashier"
        ? ["Checkout", "Receipts", "Orders"]
        : s.role === "waiter"
          ? ["Tables", "Orders"]
          : [
              "Tables",
              "Orders",
              "Kitchen",
              "Checkout",
              "Receipts",
              ...(s.owner ? ["Team", "Manage"] : ["Manage"]),
            ];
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
  function start(kind: Draft["kind"], t?: Table) {
    const existing = t && drafts.find((b) => b.draft.table === t.id);
    if (existing) return set(existing);
    save({
      label: t
        ? t.label + " · " + t.floor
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
      show(
        e instanceof Failure
          ? e.message
          : "Connection interrupted. Check the current state before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  const props = { s, run };
  return (
    <>
      {s.role !== "admin" && <Notices s={s} />}
      {tabs.length > 1 && (
        <nav className="workspace-nav" aria-label="Workspace">
          {tabs.map((t) => (
            <button
              key={t}
              disabled={busy}
              aria-pressed={t === tab}
              onClick={() => {
                set(null);
                go(t);
                show("");
              }}
            >
              {t}
            </button>
          ))}
        </nav>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy} className="workspace-content">
        <div className="row">
          <h1>{basket ? basket.label : tab}</h1>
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
                  {item.label} ·{" "}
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
          <Orders {...props} />
        ) : (
          <Billing key={tab} {...props} paid={tab === "Receipts"} />
        )}
      </fieldset>
    </>
  );
}
function Tables({
  s,
  run,
  relocate,
  drafts,
  start,
}: {
  s: Session;
  drafts: Basket[];
  run: Props["run"];
  relocate: (t: Table, target: Table, session: string | null) => void;
  start: (k: Draft["kind"], t?: Table) => void;
}) {
  const q = useData(s, "/api/v2/tables");
  const [filter, search] = useState("");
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
  const areas = Array.from(new Set(q.data?.map((t) => t.floor)));
  const visible = q.data?.filter(
    (t) =>
      (!area || t.floor === area) &&
      (t.label + " " + t.floor)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <div className="row service-actions">
        <input
          className="flex-1 min-w-40"
          type="search"
          aria-label="Find a table"
          placeholder="Find a table or room"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        {(areas.length > 1 || area) && (
          <select
            className="area"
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
        <button className="secondary" onClick={() => start("takeaway")}>
          Takeaway
        </button>
        <button className="secondary" onClick={() => start("delivery")}>
          Delivery
        </button>
      </div>
      <List query={{ ...q, data: visible }}>
        {visible?.map((t) => (
          <article
            className="table-tile"
            data-open={open === t.id}
            data-state={t.checkout ? "checkout" : t.status}
            key={t.id}
          >
            <h2>{t.label}</h2>
            <small>
              {t.floor} · {t.capacity} seats
            </small>
            <button
              disabled={
                (!t.session && t.bookings.some((r) => r.active)) ||
                t.checkout ||
                !["free", "occupied"].includes(t.status)
              }
              onClick={() => start("dine_in", t)}
            >
              {t.checkout
                ? "At checkout"
                : drafts.some((item) => item.draft.table === t.id)
                  ? "Resume draft"
                  : t.session
                    ? "Add round"
                    : t.bookings.some((r) => r.active)
                      ? "Reserved"
                      : t.status === "free"
                        ? "Start order"
                        : t.status}
            </button>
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
            {t.billable && !drafts.some((d) => d.draft.table === t.id) && (
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    await request("checkout", s.token, { order: t.billable });
                    update("checkout");
                  })
                }
              >
                Request checkout
              </button>
            )}
            <button
              aria-expanded={open === t.id}
              onClick={() => toggle(open === t.id ? "" : t.id)}
            >
              {open === t.id
                ? "Close"
                : t.session
                  ? "Table options"
                  : "Reserve or seat"}
            </button>
            {open === t.id && (
              <div className="grid gap-2">
                {!t.session &&
                  !t.bookings.some((r) => r.active) &&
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
                                "Move party and orders to " +
                                  target.label +
                                  "?",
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
                      starts: new Date(String(f.get("time"))).toISOString(),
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
                  <label>
                    Arrival
                    <input required type="datetime-local" name="time" />
                  </label>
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
              </div>
            )}
          </article>
        ))}
      </List>
    </>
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
      <section>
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
              <article key={i.id}>
                <small>{i.category}</small>
                <h2>
                  {i.name} · {i.price}
                </h2>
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
function groupTickets<T extends { ticket: string }>(lines: T[]) {
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    if (!groups.has(line.ticket)) groups.set(line.ticket, []);
    groups.get(line.ticket)!.push(line);
  }
  return [...groups.values()];
}
function Kitchen({ s, run }: Props) {
  const q = useData(s, "/api/v2/kitchen"),
    [station, filter] = useState("");
  const lines = q.data?.filter((i) => !station || i.station === station) ?? [];
  const tickets = groupTickets(lines);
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
      <List query={q}>
        {tickets.map(([i, ...rest]) => (
          <article key={i.ticket}>
            <div className="row">
              <h2>
                {i.destination} · #{i.ticket}
              </h2>
              <small>{i.minutes} min</small>
            </div>
            {i.priority && <strong className="priority">Priority</strong>}
            {i.orderNote && <p>{i.orderNote}</p>}
            {[i, ...rest].map((i) => (
              <div key={i.id} className="ticket-line">
                <small>{i.station}</small>
                <h2>
                  {i.quantity} × {i.dish}
                </h2>
                {i.modifiers.join(", ")} {i.notes}
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      await request("kitchen/" + i.id, s.token, {
                        status: i.status === "pending" ? "preparing" : "ready",
                      });
                      update("kitchen");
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
    </>
  );
}
function Orders({ s, run }: Props) {
  const q = useData(s, "/api/v2/orders");
  return (
    <List query={q}>
      {q.data?.map((o) => (
        <article key={o.id}>
          <h2>
            {o.destination} · #{o.id}
          </h2>
          {o.priority && <strong className="priority">Priority</strong>}
          {o.notes && <p>{o.notes}</p>}
          {o.items.map((i) => (
            <div key={i.id}>
              {i.quantity} × {i.name} · {i.status}
              {i.notes && <small> · {i.notes}</small>}
              {i.status === "ready" && (
                <button
                  onClick={() =>
                    run(async () => {
                      await request("items/" + i.id + "/serve", s.token, {});
                      update("service");
                    })
                  }
                >
                  Mark served
                </button>
              )}
            </div>
          ))}
          {o.status === "served" && (
            <button
              onClick={() =>
                run(async () => {
                  await request("checkout", s.token, { order: o.id });
                  update("checkout");
                })
              }
            >
              Request checkout
            </button>
          )}
          {o.status === "bill_requested" && <small>At checkout</small>}
        </article>
      ))}
    </List>
  );
}
function Billing({ s, run, paid }: Props & { paid: boolean }) {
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
        }
        throw e;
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
          <article key={b.id}>
            <h2>
              {b.number} · {b.receipt.restaurant}
            </h2>
            <small>
              {b.receipt.address} · PAN {b.receipt.pan}
            </small>
            {b.receipt.lines.map((l, k) => (
              <div className="row" key={k}>
                <span>
                  {l.quantity} × {l.name}
                </span>
                {l.total}
              </div>
            ))}
            <small>
              Tax {b.tax} · Discount {b.discount}
            </small>
            <strong>Total {b.total}</strong>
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
                    el.classList.add("printing");
                    window.print();
                    el.classList.remove("printing");
                  }}
                >
                  Print receipt
                </button>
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
