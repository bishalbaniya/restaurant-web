import { useState } from "react";
import { Field, Button, Save, Load } from "./components/ui";
import { origin } from "./api/core/client";
import type { Models } from "./types/api";
import { useRows, useResource } from "./data";
export function Reservations() {
  const tables = useRows<Models["Table"]>("tables");
  const bookings = useRows<Models["BookingData"]>("reservations");
  return (
    <Load query={tables}>
      {(rows) => (
        <>
          <section className="card">
            <Save label="Reserve table" path="reservations/">
              <div className="grid-cards">
                <label>
                  Table
                  <select required name="table">
                    {rows.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label || t.number} • {t.capacity} seats
                      </option>
                    ))}
                  </select>
                </label>
                <Field name="customer" />
                <Field name="phone" />
                <Field name="guests" min={1} type="number" />
                <Field name="starts" type="datetime-local" />
                <Field name="ends" type="datetime-local" />
              </div>
            </Save>
          </section>
          <Load query={bookings}>
            {(all) =>
              all.map((b) => (
                <div key={b.id} className="card row">
                  <strong>
                    {b.customer} • {b.guests} guests
                  </strong>
                  {b.phone} • Table {rows.find((t) => t.id === b.table)?.number}{" "}
                  • {new Date(b.starts).toLocaleString()} –{" "}
                  {new Date(b.ends).toLocaleTimeString()}
                  {b.cancelled ? (
                    "Cancelled"
                  ) : (
                    <Save
                      label="Cancel"
                      confirmText="Cancel reservation?"
                      path={"reservations/" + b.id + "/cancel/"}
                    />
                  )}
                </div>
              ))
            }
          </Load>
        </>
      )}
    </Load>
  );
}
export function Inventory() {
  const ingredients = useRows<Models["IngredientData"]>("ingredients");
  const menus = useRows<Models["Menu"]>("menus");
  const [page, setPage] = useState(1);
  const movements = useResource<Models["PaginatedMovementDataList"]>(
    "movements/?page=" + page,
  );
  const recipes = useRows<Models["RecipeData"]>("recipes");
  const [key, renew] = useState(() => crypto.randomUUID());
  return (
    <Load query={ingredients}>
      {(rows) => {
        const select = (
          <label>
            Ingredient
            <select name="ingredient" required>
              {rows.map((i) => (
                <option value={i.id} key={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
            </select>
          </label>
        );
        const items =
          menus.data?.flatMap((m) => m.categories.flatMap((c) => c.items)) ||
          [];
        return (
          <>
            <div className="grid-cards">
              <details className="card">
                <summary>New ingredient</summary>
                <Save label="Add ingredient" path="ingredients/">
                  <Field name="name" />
                  <Field name="unit" />
                  <Field name="minimum" type="number" step=".001" min={0} />
                </Save>
              </details>
              <details className="card">
                <summary>Stock movement</summary>
                <Save
                  label="Record movement"
                  path="movements/"
                  values={{ request_id: key }}
                  done={() => renew(crypto.randomUUID())}
                >
                  {select}
                  <label>
                    Reason
                    <select name="reason">
                      <option>purchase</option>
                      <option>adjust</option>
                      <option>waste</option>
                    </select>
                  </label>
                  <Field
                    title="Quantity (negative for waste)"
                    name="quantity"
                    type="number"
                    step=".001"
                  />
                </Save>
              </details>
              <details className="card">
                <summary>Recipe consumption</summary>
                <Load query={menus}>
                  {() => (
                    <Save label="Add recipe line" path="recipes/">
                      {select}
                      <label>
                        Menu item
                        <select required name="item">
                          {items.map((i) => (
                            <option value={i.id} key={i.id}>
                              {i.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        name="quantity"
                        type="number"
                        min=".001"
                        step=".001"
                      />
                    </Save>
                  )}
                </Load>
                <Load query={recipes}>
                  {(rs) =>
                    rs.map((r) => (
                      <div key={r.id}>
                        {items.find((i) => i.id === r.item)?.name} •{" "}
                        {r.quantity}{" "}
                        {rows.find((i) => i.id === r.ingredient)?.name}
                        <Save
                          label="Update recipe"
                          path="settings/recipes/"
                          values={{ id: r.id }}
                        >
                          <Field
                            name="quantity"
                            type="number"
                            step=".001"
                            min=".001"
                            defaultValue={r.quantity}
                          />
                        </Save>
                        <Save
                          label="Remove recipe line"
                          path="settings/recipes/"
                          values={{ id: r.id, remove: true }}
                          confirmText="Remove this recipe line?"
                        />
                      </div>
                    ))
                  }
                </Load>
              </details>
            </div>
            <div className="grid-cards">
              {rows.map((i) => (
                <article className="card" key={i.id}>
                  <h2>{i.name}</h2>
                  <details>
                    <summary>Edit ingredient</summary>
                    <Save
                      label="Save ingredient"
                      path="settings/ingredients/"
                      values={{ id: i.id }}
                    >
                      <Field name="name" defaultValue={i.name} />
                      <Field
                        name="minimum"
                        type="number"
                        min="0"
                        step=".001"
                        defaultValue={i.minimum}
                      />
                    </Save>
                  </details>
                  {i.stock} {i.unit}{" "}
                  {Number(i.stock) <= Number(i.minimum) && (
                    <span className="badge">Low stock</span>
                  )}
                </article>
              ))}
            </div>
            <h2>Movement history</h2>
            <div className="row">
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                disabled={!movements.data?.next}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
            <Load query={movements}>
              {(ms) =>
                ms.results.map((m) => (
                  <div className="row card" key={m.id}>
                    {new Date(m.created_at).toLocaleString()} •{" "}
                    {rows.find((i) => i.id === m.ingredient)?.name} • {m.reason}{" "}
                    {m.quantity}
                  </div>
                ))
              }
            </Load>
          </>
        );
      }}
    </Load>
  );
}
export function Reports({ wide }: { wide: boolean }) {
  const [range, set] = useState("");
  const query = useResource<Models["Report"]>("reports/?" + range);
  return (
    <>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          set(
            new URLSearchParams({
              from: String(f.get("from")),
              to: String(f.get("to")),
              scope: String(f.get("scope") || "branch"),
            }).toString(),
          );
        }}
      >
        <Field name="from" type="date" />
        <Field name="to" type="date" />
        {wide && (
          <label>
            Coverage
            <select name="scope">
              <option>branch</option>
              <option>restaurant</option>
            </select>
          </label>
        )}
        <Button>Apply dates</Button>
        <a
          className="btn-secondary"
          href={origin + "/api/v1/reports/?export=csv&" + range}
        >
          Download CSV
        </a>
      </form>
      <Load query={query}>
        {(r) => (
          <>
            <div className="grid-cards">
              {Object.entries(r)
                .filter(([, v]) => typeof v !== "object")
                .map(([k, v]) => (
                  <article key={k} className="card">
                    <small>{k.replaceAll("_", " ")}</small>
                    <h2>{String(v)}</h2>
                  </article>
                ))}
            </div>
            <section className="card overflow-auto">
              <h2>Stock movements</h2>
              <table>
                <thead>
                  <tr>
                    {[
                      "Branch",
                      "Ingredient",
                      "Unit",
                      "Opening",
                      "Purchases",
                      "Used",
                      "Waste",
                      "Adjustments",
                      "Closing",
                    ].map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {r.inventory.map((row, i) => (
                    <tr key={i}>
                      <td>{row.branch}</td>
                      <td>{row.ingredient}</td>
                      <td>{row.unit}</td>
                      <td>{row.opening}</td>
                      <td>{row.purchases}</td>
                      <td>{row.used}</td>
                      <td>{row.waste}</td>
                      <td>{row.adjustments}</td>
                      <td>{row.closing}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="card overflow-auto">
              <h2>Daily sales</h2>
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>NPR</th>
                    <th>Bills</th>
                    <th>Sessions</th>
                  </tr>
                </thead>
                <tbody>
                  {r.daily.labels.map((day, i) => (
                    <tr key={day}>
                      <td>{day}</td>
                      <td>{r.daily.revenue[i]}</td>
                      <td>{r.daily.orders[i]}</td>
                      <td>{r.daily.sessions[i]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <div className="grid-cards">
              <section className="card">
                <h2>Orders by hour</h2>
                {r.hours.map((h) => (
                  <p key={String(h.hour)}>
                    {String(h.hour)}:00 • {String(h.count)}
                  </p>
                ))}
              </section>
              <section className="card">
                <h2>Orders by employee</h2>
                {r.staff.map((s) => (
                  <p key={String(s.waiter__user__username)}>
                    {String(s.waiter__user__username)} • {String(s.count)}
                  </p>
                ))}
              </section>
              <section className="card">
                <h2>Cashier totals</h2>
                {r.methods.map((m, i) => (
                  <p key={i}>
                    {String(m.cashier__user__username)} • {String(m.method)} •
                    NPR {String(m.total)}
                  </p>
                ))}
              </section>
              <section className="card">
                <h2>Popular dishes</h2>
                {r.top_items.map((t, i) => (
                  <p key={i}>
                    {String(t.menu_item__name)} • {String(t.qty)}
                  </p>
                ))}
              </section>
            </div>
          </>
        )}
      </Load>
    </>
  );
}
