import { useState } from "react";
import {
  request,
  update,
  useData,
  type Session,
  type Result,
  type Body,
} from "./api";
type Data = Result<"/api/v2/catalog">;
type Command = Body<"/api/v2/catalog">;
type Item = Data["items"][number];
type Edit = Exclude<Command, { action: "archive" | "removeGroup" }>;
export default function Catalog({
  s,
  run,
}: {
  s: Session;
  run: (f: () => Promise<void>) => void;
}) {
  const [q, search] = useState(""),
    [offset, page] = useState(0),
    [category, select] = useState(""),
    [draft, edit] = useState<Edit>();
  const query = useData(
    s,
    "/api/v2/catalog",
    "?q=" +
      encodeURIComponent(q) +
      "&offset=" +
      offset +
      (category ? "&category=" + category : ""),
  );
  const categories = query.data?.categories ?? [];
  function save(body: Command) {
    run(async () => {
      await request("catalog", s.token, body);
      edit(undefined);
      update("menu");
    });
  }
  function local(i: Item) {
    return {
      action: "local" as const,
      id: i.id,
      revision: i.revision,
      ...i.local,
    };
  }
  const d = draft;
  if (d)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(d);
        }}
      >
        <div className="row">
          <h2>
            {d.action === "local"
              ? s.branch
              : d.action === "group"
                ? "Variants and add-ons"
                : d.action === "category"
                  ? "Category"
                  : "Dish · all branches"}
          </h2>
          <button type="button" onClick={() => edit(undefined)}>
            Cancel
          </button>
        </div>
        {d.action !== "local" && (
          <label>
            Name
            <input
              required
              value={d.name}
              onChange={(e) => edit({ ...d, name: e.target.value })}
            />
          </label>
        )}
        {d.action === "category" ? (
          <label>
            Display order
            <input
              required
              type="number"
              min={0}
              value={d.position}
              onChange={(e) => edit({ ...d, position: +e.target.value })}
            />
          </label>
        ) : d.action === "group" ? (
          <>
            <label>
              <input
                type="checkbox"
                checked={d.required}
                onChange={(e) => edit({ ...d, required: e.target.checked })}
              />{" "}
              Require a choice
            </label>
            <label>
              Maximum selections
              <input
                type="number"
                required
                min={1}
                max={d.options.length}
                value={d.max}
                onChange={(e) => edit({ ...d, max: +e.target.value })}
              />
            </label>
            {d.options.map((o, n) => (
              <article key={n}>
                {(["name", "price"] as const).map((k) => (
                  <label key={k}>
                    {k === "name" ? "Option" : "Extra price"}
                    <input
                      required
                      value={o[k]}
                      onChange={(e) =>
                        edit({
                          ...d,
                          options: d.options.map((v, index) =>
                            index === n ? { ...v, [k]: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
                {n > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      edit({
                        ...d,
                        options: d.options.filter((_, index) => index !== n),
                      })
                    }
                  >
                    Remove
                  </button>
                )}
              </article>
            ))}
            <button
              type="button"
              onClick={() =>
                edit({
                  ...d,
                  options: [...d.options, { name: "", price: "0.00" }],
                })
              }
            >
              Add option
            </button>
          </>
        ) : (
          <>
            {d.action === "dish" ? (
              <>
                <label>
                  Category
                  <select
                    value={d.category}
                    onChange={(e) => edit({ ...d, category: e.target.value })}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Description
                  <textarea
                    value={d.description}
                    onChange={(e) =>
                      edit({ ...d, description: e.target.value })
                    }
                  />
                </label>
              </>
            ) : (
              <small>Blank price or station inherits the shared value.</small>
            )}
            <label>
              Price
              <input
                required={d.action === "dish"}
                inputMode="decimal"
                value={d.price ?? ""}
                onChange={(e) =>
                  edit(
                    d.action === "local"
                      ? { ...d, price: e.target.value || null }
                      : { ...d, price: e.target.value },
                  )
                }
              />
            </label>
            <label>
              Station
              <input
                required={d.action === "dish"}
                maxLength={20}
                value={d.station}
                onChange={(e) => edit({ ...d, station: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={d.available}
                onChange={(e) => edit({ ...d, available: e.target.checked })}
              />{" "}
              Available
            </label>
          </>
        )}
        <button className="primary">Save changes</button>
      </form>
    );
  return (
    <section>
      {s.owner && (
        <div className="row">
          <button
            onClick={() =>
              edit({
                action: "category",
                name: "",
                position: categories.length,
              })
            }
          >
            New category
          </button>
          {!!categories.length && (
            <button
              className="primary"
              onClick={() =>
                edit({
                  action: "dish",
                  name: "",
                  description: "",
                  category: category || categories[0].id,
                  price: "",
                  station: "kitchen",
                  available: true,
                })
              }
            >
              New dish
            </button>
          )}
        </div>
      )}
      <input
        placeholder="Search dishes"
        maxLength={100}
        value={q}
        onChange={(e) => {
          search(e.target.value);
          page(0);
        }}
      />
      <select
        aria-label="Category"
        value={category}
        onChange={(e) => {
          select(e.target.value);
          page(0);
        }}
      >
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {s.owner &&
        categories
          .filter((c) => c.id === category)
          .map((c) => (
            <button
              key={c.id}
              onClick={() => edit({ action: "category", ...c })}
            >
              Edit category
            </button>
          ))}
      {query.isError ? (
        <button onClick={() => query.refetch()}>Retry</button>
      ) : query.isPending ? (
        <p>Loading…</p>
      ) : !query.data?.items.length ? (
        <p>No dishes found</p>
      ) : null}
      {query.data?.items.map((i) => (
        <article key={i.id}>
          <h2>
            {i.name} · {i.local.price ?? i.price}
          </h2>
          <small>
            {i.local.station || i.station} ·{" "}
            {!i.available
              ? "Unavailable across branches"
              : i.local.available
                ? "Available"
                : "Sold out"}
          </small>
          <div className="row">
            <button onClick={() => edit(local(i))}>Branch settings</button>
            <button
              disabled={!i.available}
              onClick={() =>
                save({ ...local(i), available: !i.local.available })
              }
            >
              {i.local.available ? "Mark sold out" : "Restore"}
            </button>
          </div>
          {s.owner && (
            <details>
              <summary>Shared menu</summary>
              <button
                onClick={() => {
                  const { local, groups, ...dish } = i;
                  edit({ action: "dish", ...dish });
                }}
              >
                Edit dish
              </button>
              {i.groups.map((g) => (
                <p key={g.id}>
                  {g.name} · {g.options.map((o) => o.name).join(", ")}
                  <button
                    onClick={() =>
                      confirm("Archive this option group?") &&
                      save({
                        action: "removeGroup",
                        id: i.id,
                        revision: i.revision,
                        group: g.id,
                      })
                    }
                  >
                    Archive group
                  </button>
                </p>
              ))}
              <button
                onClick={() =>
                  edit({
                    action: "group",
                    id: i.id,
                    revision: i.revision,
                    name: "",
                    required: false,
                    max: 1,
                    options: [{ name: "", price: "0.00" }],
                  })
                }
              >
                Add variants or extras
              </button>
              <button
                onClick={() =>
                  confirm("Archive this dish across all branches?") &&
                  save({ action: "archive", id: i.id, revision: i.revision })
                }
              >
                Archive dish
              </button>
            </details>
          )}
        </article>
      ))}
      <div className="row">
        {offset > 0 && (
          <button onClick={() => page(offset - 30)}>Previous</button>
        )}
        {query.data?.more && (
          <button onClick={() => page(offset + 30)}>Next</button>
        )}
      </div>
    </section>
  );
}
