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
import Manage from "./Manage";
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
  if (query.isPending) return <p>Loading…</p>;
  if (query.isError)
    return (
      <button onClick={() => query.refetch()}>Unable to load. Retry</button>
    );
  return query.data?.length ? (
    <div className="gridlist">{children}</div>
  ) : (
    <small>Nothing here yet</small>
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
              ...(s.role === "admin" || s.role === "manager" ? ["Manage"] : []),
            ];
  const [tab, go] = useState(tabs[0]),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  const key = ["round", s.restaurantId, s.branchId, s.employee].join("/");
  const [basket, set] = useState<Basket | null>(() =>
    JSON.parse(localStorage.getItem(key) || "null"),
  );
  function save(b: Basket | null) {
    if (b) localStorage.setItem(key, JSON.stringify(b));
    else localStorage.removeItem(key);
    set(b);
  }
  function start(kind: Draft["kind"], t?: Table) {
    save({
      label: t?.label ?? kind,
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
      <nav aria-label="Workspace">
        {tabs
          .filter((t) => t !== "Kitchen" || tabs.length === 1)
          .map((t) => (
            <button
              key={t}
              aria-pressed={t === tab}
              onClick={() => {
                go(t);
                show("");
              }}
            >
              {t}
            </button>
          ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy} className="min-w-0 grid gap-4">
        <div className="row">
          <h1>{tab}</h1>
          {tabs.length > 1 && tabs.includes("Kitchen") && tab !== "Kitchen" && (
            <button onClick={() => go("Kitchen")}>Kitchen</button>
          )}
        </div>
        {tab === "Manage" ? (
          <Manage {...props} refresh={refresh} />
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
            <Tables s={s} start={start} />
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
  start,
}: {
  s: Session;
  start: (k: Draft["kind"], t?: Table) => void;
}) {
  const q = useData(s, "/api/v2/tables");
  return (
    <>
      <div className="row service-actions">
        <button className="primary" onClick={() => start("takeaway")}>
          Takeaway
        </button>
        <button className="primary" onClick={() => start("delivery")}>
          Delivery
        </button>
      </div>
      <List query={q}>
        {q.data?.map((t) => (
          <article className="table-tile" key={t.id}>
            <small>
              {t.floor} · {t.capacity} seats
            </small>
            <h2>{t.label}</h2>
            <button
              disabled={t.checkout || !["free", "occupied"].includes(t.status)}
              onClick={() => start("dine_in", t)}
            >
              {t.checkout
                ? "At checkout"
                : t.session
                  ? "Add round"
                  : t.status === "free"
                    ? "Start order"
                    : t.status}
            </button>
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
          <h2>{b.label} · Unsent round</h2>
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
            <small>{i.notes}</small>
          </article>
        ))}
        {!b.locked && (
          <label>
            <input
              type="checkbox"
              checked={!!d.priority}
              onChange={(e) => patch({ priority: e.target.checked })}
            />{" "}
            Priority
          </label>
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
                  <input
                    name="notes"
                    placeholder="Preparation notes"
                    maxLength={300}
                  />
                  <div className="row">
                    <input
                      className="max-w-24"
                      aria-label="Quantity"
                      type="number"
                      required
                      min={1}
                      max={99}
                      name="qty"
                      defaultValue={1}
                    />
                    <button>Add item</button>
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
  return (
    <>
      <select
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
        {q.data
          ?.filter((i) => !station || i.station === station)
          .map((i) => (
            <article key={i.id}>
              <small>
                {i.priority ? "PRIORITY · " : ""}
                {i.destination} · #{i.ticket} · {i.minutes} min · {i.station}
              </small>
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
          {o.items.map((i) => (
            <div key={i.id}>
              {i.quantity} × {i.name} · {i.status}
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
