import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, origin } from "./api/core/client";
import { Field, Save, Button, Load, Notice } from "./components/ui";
import type { Named, Models, Session } from "./types/api";
import { useRows, useResource } from "./data";
type Table = Models["Table"];
type Line = Models["OrderItemCreate"] & { name: string };
type Destination = {
  kind: "dine_in" | "takeaway" | "delivery";
  session_id?: number;
  title: string;
};
function Composer({
  target,
  close,
}: {
  target: Destination;
  close: () => void;
}) {
  const menu = useRows<Models["Menu"]>("menus");
  const [priority, flag] = useState(false);
  const [lines, set] = useState<Line[]>([]);
  const [key, renew] = useState(() => crypto.randomUUID());
  const client = useQueryClient();
  const submit = useMutation({
    mutationFn: () =>
      api("orders/", {
        session_id: target.session_id,
        kind: target.kind,
        is_priority: priority,
        lines: lines.map(({ name, ...l }) => l),
        request_id: key,
        submit: true,
      }),
    onSuccess: () => {
      void client.invalidateQueries();
      close();
    },
  });
  function change(next: Line[]) {
    set(next);
    renew(crypto.randomUUID());
    submit.reset();
  }
  return (
    <section className="stack">
      <div className="row">
        <h2>{target.title}</h2>
        <Button
          className="btn-secondary"
          disabled={submit.isPending}
          onClick={close}
        >
          Back
        </Button>
      </div>
      <div className="card stack">
        {lines.map((l, i) => (
          <div key={i} className="row">
            <strong>
              {l.quantity} × {l.name}
            </strong>{" "}
            {l.notes}
            <Button
              disabled={submit.isPending}
              className="btn-secondary"
              onClick={() => change(lines.filter((_, j) => j !== i))}
            >
              Remove
            </Button>
          </div>
        ))}
        <Field
          title="Priority order"
          type="checkbox"
          checked={priority}
          disabled={submit.isPending}
          onChange={(e) => {
            flag(e.target.checked);
            change(lines);
          }}
          required={false}
        />
        <Notice error={submit.error} />
        <Button
          disabled={!lines.length || submit.isPending}
          onClick={() => submit.mutate()}
        >
          Send to kitchen
        </Button>
      </div>
      <Load query={menu}>
        {(menus) =>
          menus.flatMap((m) =>
            m.categories.map((c) => (
              <section className="stack" key={c.id}>
                <h2>{c.name}</h2>
                <div className="grid-cards">
                  {c.items
                    .filter((i) => i.is_available)
                    .map((i) => (
                      <details key={i.id} className="card">
                        <summary>
                          {i.name} • NPR {i.price}
                        </summary>
                        <form
                          className="stack"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            change([
                              ...lines,
                              {
                                name: i.name,
                                menu_item_id: i.id,
                                quantity: Number(f.get("qty")),
                                notes: String(f.get("notes")),
                                modifier_ids: f.getAll("option").map(Number),
                              },
                            ]);
                            e.currentTarget.reset();
                            e.currentTarget.closest("details")!.open = false;
                          }}
                        >
                          {i.description}
                          {i.modifier_groups.map((g) => (
                            <fieldset key={g.id}>
                              <legend>
                                {g.name} {g.is_required ? "(required)" : ""}
                              </legend>
                              {g.options.map((o) => (
                                <label className="row" key={o.id}>
                                  <input
                                    type="checkbox"
                                    value={o.id}
                                    name="option"
                                  />
                                  {o.name} +{o.price_delta}
                                </label>
                              ))}
                            </fieldset>
                          ))}
                          <Field
                            title="Quantity"
                            type="number"
                            name="qty"
                            min={1}
                            defaultValue={1}
                          />
                          <Field
                            title="Instructions"
                            name="notes"
                            required={false}
                          />
                          <Button disabled={submit.isPending}>
                            Add to order
                          </Button>
                        </form>
                      </details>
                    ))}
                </div>
              </section>
            )),
          )
        }
      </Load>
    </section>
  );
}
function Plan({
  tables,
  manage,
  select,
}: {
  tables: Table[];
  manage: boolean;
  select: (id: number) => void;
}) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: object) => api("settings/tables/", data),
    onSettled: () => client.invalidateQueries({ queryKey: ["tables"] }),
  });
  const [drag, setDrag] = useState<{
    id: number;
    x: number;
    y: number;
    resize: boolean;
    w: number;
    h: number;
    left: number;
    top: number;
  }>();
  const [preview, show] = useState<Partial<Table>>();
  const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x));
  return (
    <>
      <Notice error={mutation.error} />
      <div className="plan">
        {tables.map((original, i) => {
          const t =
            preview?.id === original.id
              ? { ...original, ...preview }
              : original;
          const w = t.plan_w ?? 12,
            h = t.plan_h ?? 14,
            left = clamp(t.plan_x ?? (i % 5) * 19, 100 - w),
            top = clamp(t.plan_y ?? Math.floor(i / 5) * 18, 100 - h);
          return (
            <button
              key={t.id}
              className={t.status === "free" ? "" : "busy"}
              style={{
                left: left + "%",
                top: top + "%",
                width: w + "%",
                height: h + "%",
                borderRadius: t.shape === "round" ? "50%" : undefined,
              }}
              onPointerDown={(e) => {
                if (!manage) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({
                  id: t.id,
                  x: e.clientX,
                  y: e.clientY,
                  resize: e.target !== e.currentTarget,
                  w,
                  h,
                  left,
                  top,
                });
              }}
              onPointerMove={(e) => {
                if (drag?.id !== t.id) return;
                const rect =
                  e.currentTarget.parentElement!.getBoundingClientRect();
                const dx = ((e.clientX - drag.x) * 100) / rect.width,
                  dy = ((e.clientY - drag.y) * 100) / rect.height;
                show({
                  id: t.id,
                  plan_x: drag.resize
                    ? drag.left
                    : clamp(drag.left + dx, 100 - drag.w),
                  plan_y: drag.resize
                    ? drag.top
                    : clamp(drag.top + dy, 100 - drag.h),
                  plan_w: drag.resize
                    ? Math.max(5, clamp(drag.w + dx, 100 - drag.left))
                    : drag.w,
                  plan_h: drag.resize
                    ? Math.max(5, clamp(drag.h + dy, 100 - drag.top))
                    : drag.h,
                });
              }}
              onPointerCancel={() => {
                setDrag(undefined);
                show(undefined);
              }}
              onPointerUp={() => {
                if (preview?.id === t.id)
                  mutation.mutate(
                    { ...preview, layout: true },
                    { onSettled: () => show(undefined) },
                  );
                else select(t.id);
                setDrag(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") select(t.id);
              }}
            >
              {t.number}
              {manage && <span aria-hidden>↘</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
function TableForm({ floor, t }: { floor: number; t?: Table }) {
  const floors = useResource<Named[]>("settings/floors/");
  const staff = useResource<Named[]>("settings/waiters/");
  return (
    <Save
      path="settings/tables/"
      label="Save table"
      values={t ? { id: t.id } : {}}
    >
      <label>
        Floor
        <select name="floor" defaultValue={floor}>
          {floors.data?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Shape
        <select name="shape" defaultValue={t?.shape}>
          {["rectangle", "round", "square"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <Load query={staff}>
        {(people) => (
          <label>
            Waiter
            <select name="assigned_to" defaultValue={t?.assigned_to ?? ""}>
              <option value="">Unassigned</option>
              {people.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </Load>
      <Field name="number" type="number" min={1} defaultValue={t?.number} />
      <Field
        name="capacity"
        type="number"
        min={1}
        defaultValue={t?.capacity || 4}
      />
      <Field name="label" required={false} defaultValue={t?.label || ""} />
      {(["plan_x", "plan_y", "plan_w", "plan_h"] as const).map((k) => (
        <Field
          key={k}
          type="number"
          name={k}
          step="any"
          min={0}
          max={100}
          title={k + " (%)"}
          defaultValue={
            t?.[k] ?? (k === "plan_w" ? 12 : k === "plan_h" ? 14 : 50)
          }
        />
      ))}
    </Save>
  );
}
export function Tables({ manage }: { manage: boolean }) {
  const floors = useResource<Named[]>("settings/floors/");
  const [floor, setFloor] = useState<number>();
  const visible = floors.data?.some((f) => f.id === floor) ? floor : undefined;
  const tables = useRows<Table>("tables");
  const sessions = useRows<Models["TableSession"]>("sessions");
  const [target, choose] = useState<Destination>();
  const [selected, select] = useState<number>();
  if (target)
    return <Composer target={target} close={() => choose(undefined)} />;
  return (
    <>
      <div className="row">
        <Button onClick={() => choose({ kind: "takeaway", title: "Takeaway" })}>
          Takeaway
        </Button>
        <Button onClick={() => choose({ kind: "delivery", title: "Delivery" })}>
          Delivery
        </Button>
      </div>
      {manage && (
        <details className="card">
          <summary>Add floor</summary>
          <Save path="settings/floors/" label="Add floor">
            <Field name="name" />
          </Save>
        </details>
      )}
      {(floors.data?.length ?? 0) > 1 && (
        <div className="floor-tabs" role="group" aria-label="Choose floor">
          <button
            aria-pressed={visible === undefined}
            onClick={() => setFloor(undefined)}
          >
            All floors
          </button>
          {floors.data?.map((f) => (
            <button
              key={f.id}
              aria-pressed={visible === f.id}
              onClick={() => setFloor(f.id)}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <Load query={floors}>
        {(fs) => (
          <Load query={tables}>
            {(rows) => (
              <Load query={sessions}>
                {(active) =>
                  fs.map((f, index) => {
                    if (visible !== undefined && visible !== f.id) return null;
                    const places = rows.filter((t) => t.floor === f.id);
                    return (
                      <section key={f.id} className="stack">
                        <h2 id={"floor" + f.id}>{f.name}</h2>
                        <small>
                          {places.length} tables ·{" "}
                          {places.reduce((a, b) => a + (b.capacity ?? 0), 0)}{" "}
                          seats ·{" "}
                          {places.filter((t) => t.status === "occupied").length}{" "}
                          occupied
                        </small>
                        {manage && (
                          <details className="card">
                            <summary>Edit floor</summary>
                            <Save
                              path="settings/floors/"
                              values={{ id: f.id }}
                              label="Rename"
                            >
                              <Field name="name" defaultValue={f.name} />
                            </Save>
                            <div className="row">
                              {index > 0 && (
                                <Save
                                  path="settings/floors/"
                                  values={{ id: f.id, position: index - 1 }}
                                  label="Move up"
                                />
                              )}
                              {index < fs.length - 1 && (
                                <Save
                                  path="settings/floors/"
                                  values={{ id: f.id, position: index + 1 }}
                                  label="Move down"
                                />
                              )}
                              <Save
                                path="settings/floors/"
                                values={{ id: f.id, archive: true }}
                                label="Archive floor"
                                confirmText="Archive empty floor?"
                              />
                            </div>
                          </details>
                        )}
                        {manage && (
                          <details className="card">
                            <summary>Add table</summary>
                            <TableForm floor={f.id} />
                          </details>
                        )}
                        {!!places.length && (
                          <details>
                            <summary>Floor plan</summary>
                            <Plan
                              tables={places}
                              manage={manage}
                              select={(id) => {
                                select(id);
                                document
                                  .getElementById("table" + id)
                                  ?.scrollIntoView({ block: "center" });
                              }}
                            />
                          </details>
                        )}
                        <div className="grid-cards">
                          {places.map((t) => {
                            const session = active.find(
                              (s) => s.table.id === t.id,
                            );
                            const title = t.label || "Table " + t.number;
                            const order = (id: number) =>
                              choose({
                                kind: "dine_in",
                                title,
                                session_id: id,
                              });
                            return (
                              <article
                                className="card stack"
                                key={t.id}
                                id={"table" + t.id}
                                style={{
                                  borderColor:
                                    selected === t.id
                                      ? "var(--green)"
                                      : undefined,
                                }}
                              >
                                <div className="row">
                                  <h2>{title}</h2>
                                  <span className="badge">{t.status}</span>
                                </div>
                                <small>{t.capacity} seats</small>
                                {session ? (
                                  <>
                                    <Button onClick={() => order(session.id)}>
                                      New round
                                    </Button>
                                    <details>
                                      <summary>Transfer or merge</summary>
                                      <Save
                                        path={
                                          "sessions/" + session.id + "/move/"
                                        }
                                        label="Move"
                                        confirmText="Move this table session?"
                                      >
                                        <label>
                                          Destination
                                          <select name="target_id" required>
                                            {rows
                                              .filter((r) => r.id !== t.id)
                                              .map((r) => (
                                                <option key={r.id} value={r.id}>
                                                  {
                                                    fs.find(
                                                      (x) => x.id === r.floor,
                                                    )?.name
                                                  }{" "}
                                                  • {r.label || r.number} (
                                                  {r.status})
                                                </option>
                                              ))}
                                          </select>
                                        </label>
                                        <Field
                                          type="checkbox"
                                          name="merge"
                                          required={false}
                                        />
                                      </Save>
                                    </details>
                                  </>
                                ) : (
                                  <Save
                                    path={"tables/" + t.id + "/open/"}
                                    label="Open table"
                                    done={(result) =>
                                      order(
                                        (result as Models["TableSession"]).id,
                                      )
                                    }
                                  >
                                    <Field
                                      title="Guests"
                                      name="cover_count"
                                      type="number"
                                      min={1}
                                      defaultValue={2}
                                    />
                                  </Save>
                                )}
                                {manage && (
                                  <details>
                                    <summary>Edit table</summary>
                                    <TableForm floor={f.id} t={t} />
                                    <img
                                      src={
                                        origin +
                                        "/api/v1/tables/" +
                                        t.id +
                                        "/qr/?v=" +
                                        t.qr_token
                                      }
                                      alt={"QR for " + title}
                                      width="180"
                                      loading="lazy"
                                    />
                                    <Save
                                      path="settings/tables/"
                                      values={{ id: t.id, rotate: true }}
                                      label="Replace QR"
                                      confirmText="Invalidate the old QR?"
                                    />
                                    <Save
                                      path="settings/tables/"
                                      values={{ id: t.id, archive: true }}
                                      label="Archive table"
                                      confirmText="Archive this table?"
                                    />
                                  </details>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })
                }
              </Load>
            )}
          </Load>
        )}
      </Load>
    </>
  );
}
function Receipt({ bill }: { bill: Models["Bill"] }) {
  return (
    <section className="card stack">
      {bill.is_paid ? (
        <>
          <pre className="receipt whitespace-pre-wrap">{bill.receipt_text}</pre>
          <a href={origin + "/api/v1/receipts/" + bill.id + "/pdf/"}>
            Download PDF
          </a>
          <Button onClick={() => window.print()}>Print</Button>
        </>
      ) : (
        <strong>Partial payment recorded. Review the remaining balance.</strong>
      )}
    </section>
  );
}
function Checkout({
  order,
  close,
}: {
  order: Models["Order"];
  close: () => void;
}) {
  const [discount, set] = useState("0");
  const [method, select] = useState("cash");
  const [bill, show] = useState<Models["Bill"]>();
  const [key, renew] = useState(() => crypto.randomUUID());
  const quote = useResource<Models["Quote"]>(
    (order.session ? "sessions/" + order.session : "orders/" + order.id) +
      "/checkout/?discount=" +
      encodeURIComponent(discount),
  );
  return (
    <>
      <div className="row">
        <Button className="btn-secondary" onClick={close}>
          Back to orders
        </Button>
        <h2>{order.table_label}</h2>
      </div>
      {bill && <Receipt bill={bill} />}
      {!bill?.is_paid && (
        <section className="card stack">
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              set(String(new FormData(e.currentTarget).get("discount")));
            }}
          >
            <Field
              title="Discount (NPR)"
              name="discount"
              type="number"
              min={0}
              step=".01"
              defaultValue={0}
            />
            <Button>Review totals</Button>
          </form>
          <Load query={quote}>
            {(q) => (
              <div key={q.balance + ":" + q.discount} className="stack">
                <h2>NPR {q.balance} due</h2> Total {q.total} • Discount{" "}
                {q.discount}
                <Save
                  label="Record payment"
                  path={"orders/" + q.order + "/bill/"}
                  values={{
                    request_id: key,
                    discount: q.discount,
                    expected_total: q.total,
                  }}
                  done={(v) => {
                    show(v as Models["Bill"]);
                    renew(crypto.randomUUID());
                  }}
                >
                  <label>
                    Method
                    <select
                      value={method}
                      onChange={(e) => select(e.target.value)}
                      name="payment_method"
                    >
                      <option>cash</option>
                      <option>card</option>
                      <option value="online">QR</option>
                    </select>
                  </label>
                  <Field
                    title="Amount received"
                    name="amount"
                    type="number"
                    step=".01"
                    min=".01"
                    max={q.balance}
                    defaultValue={q.balance}
                  />
                  {method === "online" && q.qr && (
                    <img src={q.qr} width="250" alt="Payment QR" />
                  )}
                  <Field
                    name="reference"
                    title="Transaction reference"
                    required={method !== "cash"}
                  />
                  <Field
                    title="I verified receipt of these funds"
                    type="checkbox"
                    name="confirmed"
                  />
                </Save>
              </div>
            )}
          </Load>
        </section>
      )}
    </>
  );
}
export function Receipts({ manage }: { manage: boolean }) {
  const [id, set] = useState("");
  const [page, change] = useState(1);
  const history = useResource<Models["PaginatedBillList"]>(
    "receipts/?page=" + page,
  );
  const [key, renew] = useState(() => crypto.randomUUID());
  return (
    <section className="stack">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          set(String(new FormData(e.currentTarget).get("order")));
          renew(crypto.randomUUID());
        }}
      >
        <Field type="number" name="order" min={1} title="Paid order number" />
        <Button>Find receipt</Button>
      </form>
      <Load query={history}>
        {(data) => (
          <details className="card">
            <summary>Receipt history</summary>
            {data.results.map((b) => (
              <p key={b.id}>
                <button
                  onClick={() => {
                    set(String(b.order));
                    renew(crypto.randomUUID());
                  }}
                >
                  #{b.id} · {b.paid_at && new Date(b.paid_at).toLocaleString()}{" "}
                  · {b.currency} {b.total}
                </button>
              </p>
            ))}
            <div className="row">
              <Button
                disabled={!data.previous}
                onClick={() => change(page - 1)}
              >
                Previous
              </Button>
              <Button disabled={!data.next} onClick={() => change(page + 1)}>
                Next
              </Button>
            </div>
          </details>
        )}
      </Load>
      {id && (
        <>
          <Lookup id={id} />
          {manage && (
            <details className="card">
              <summary>Refund</summary>
              <Save
                path={"orders/" + id + "/refund/"}
                label="Record refund"
                values={{ request_id: key }}
                done={() => renew(crypto.randomUUID())}
              >
                <Field name="amount" type="number" step=".01" min=".01" />
                <label>
                  Method
                  <select name="method">
                    <option>cash</option>
                    <option>card</option>
                    <option>online</option>
                  </select>
                </label>
                <Field name="reference" />
                <Field
                  name="confirmed"
                  type="checkbox"
                  title="I have returned the funds"
                />
              </Save>
            </details>
          )}
        </>
      )}
    </section>
  );
}
function Lookup({ id }: { id: string }) {
  return (
    <Load query={useResource<Models["Bill"]>("orders/" + id + "/receipt/")}>
      {(bill) => <Receipt bill={bill} />}
    </Load>
  );
}
export function Orders({ user, manage }: { user: Session; manage: boolean }) {
  const [order, pick] = useState<Models["Order"]>();
  const [station, filter] = useState("");
  const orders = useRows<Models["Order"]>("orders");
  if (order) return <Checkout order={order} close={() => pick(undefined)} />;
  const kitchen = user.role === "kitchen";
  return (
    <>
      <div className="row">
        {[
          ...new Set([
            "",
            "kitchen",
            "grill",
            "bar",
            ...(orders.data ?? []).flatMap((o) =>
              o.items.map((i) => i.station || ""),
            ),
          ]),
        ].map((s) => (
          <Button
            key={s}
            className={s === station ? "btn-primary" : "btn-secondary"}
            onClick={() => filter(s)}
          >
            {s || "All stations"}
          </Button>
        ))}
      </div>
      <Load query={orders}>
        {(rows) => (
          <div className="grid-cards">
            {!rows.length && <p>No open orders.</p>}
            {rows.map((o) => {
              const items = o.items.filter(
                (i) => !station || i.station === station,
              );
              if (station && !items.length) return null;
              return (
                <article key={o.id} className="stack card">
                  <div className="row">
                    <h2>
                      {o.table_label} • #{o.id}
                    </h2>
                    <span className="badge">{o.status}</span>
                    {o.is_priority && <strong>Priority</strong>}
                  </div>
                  <small>
                    {Math.floor(
                      (Date.now() - Date.parse(o.created_at)) / 60000,
                    )}{" "}
                    min • {new Date(o.created_at).toLocaleTimeString()} •{" "}
                    {o.kind}
                  </small>
                  {o.notes}
                  {items.map((i) => {
                    const next =
                      i.status === "pending"
                        ? "preparing"
                        : i.status === "preparing"
                          ? "ready"
                          : i.status === "ready"
                            ? "served"
                            : null;
                    return (
                      <div key={i.id} className="stack card">
                        <strong>
                          {i.quantity} × {i.menu_item_name}
                        </strong>
                        {i.notes}
                        {Array.isArray(i.option_snapshot) &&
                          i.option_snapshot
                            .map((o) => String(o.name))
                            .join(", ")}
                        <small>
                          {i.station} • {i.status}
                        </small>
                        {next &&
                          o.status !== "open" &&
                          (next === "served"
                            ? !kitchen
                            : kitchen || manage) && (
                            <Save
                              label={
                                next === "preparing"
                                  ? "Start preparation"
                                  : "Mark " + next
                              }
                              path={"order-items/" + i.id + "/status/"}
                              values={{ status: next }}
                            />
                          )}
                      </div>
                    );
                  })}
                  {!kitchen && o.status === "open" && (
                    <Save
                      label="Submit to kitchen"
                      path={"orders/" + o.id + "/confirm/"}
                    />
                  )}
                  {(manage || user.role === "cashier") && (
                    <Button onClick={() => pick(o)}>
                      Checkout • NPR {o.subtotal}
                    </Button>
                  )}
                  {manage && (
                    <details>
                      <summary>Void order</summary>
                      <Save
                        label="Void"
                        path={"orders/" + o.id + "/void/"}
                        confirmText="Void this order?"
                      >
                        <Field name="reason" />
                      </Save>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Load>
    </>
  );
}
