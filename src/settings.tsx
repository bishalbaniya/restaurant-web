import { Field, Save, Load } from "./components/ui";
import type {
  Branch,
  Employee,
  Models,
  Session,
  BusinessProfile,
} from "./types/api";
import { useResource, useRows } from "./data";
const branchPath = "settings/branches/";
export function Business({ user }: { user: Session }) {
  const query = useResource<BusinessProfile>("business/");
  return (
    <section className="card stack">
      {user.status === "PENDING" && (
        <p className="notice">
          {user.setup
            ? "Setup complete. Waiting for platform activation."
            : "Complete setup before opening for service."}
        </p>
      )}
      <Load query={query}>
        {(info) => (
          <>
            <Save path="business/" label="Save restaurant">
              <div className="grid-cards">
                {Object.entries(info)
                  .filter(
                    ([key]) =>
                      !["logo", "cover", "payment_qr", "gallery"].includes(key),
                  )
                  .map(([key, value]) => (
                    <Field
                      key={key}
                      title={key.replace("_", " ").toUpperCase()}
                      name={key}
                      defaultValue={String(value || "")}
                      required={key !== "vat" && key !== "description"}
                      type={key === "email" ? "email" : "text"}
                    />
                  ))}
              </div>
              <div className="grid-cards">
                {["logo", "cover", "payment_qr"].map((name) => (
                  <div key={name}>
                    {info[name] && (
                      <img className="preview" src={info[name]} alt={name} />
                    )}
                    <Field
                      name={name}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      required={!info[name]}
                    />
                  </div>
                ))}
              </div>
            </Save>
          </>
        )}
      </Load>
    </section>
  );
}
function BranchEditor({ branch: b }: { branch?: Branch }) {
  return (
    <Save
      path={branchPath}
      values={b ? { id: b.id } : {}}
      label={b ? "Save branch" : "Add branch"}
    >
      <Field name="name" defaultValue={b?.name} />
      <Field name="address" defaultValue={b?.address} />
      <Field name="phone" defaultValue={b?.phone} />
      <Field name="timezone" defaultValue={b?.timezone || "Asia/Kathmandu"} />
      <Field
        name="tax_percent"
        type="number"
        min={0}
        max={100}
        step=".01"
        defaultValue={b?.tax_percent || 0}
      />
      {b?.payment_qr && (
        <img className="preview" src={b.payment_qr} alt="Payment QR" />
      )}
      <Field name="payment_qr" type="file" accept="image/*" required={false} />
    </Save>
  );
}
export function Branches({ user }: { user: Session }) {
  return (
    <Load query={useResource<Branch[]>(branchPath)}>
      {(branches) => (
        <div className="grid-cards">
          {branches.map((b) => (
            <section key={b.id} className="stack card">
              <h2>{b.name}</h2>
              {user.branch === b.id ? (
                <strong>Current branch</strong>
              ) : (
                <Save
                  path={branchPath}
                  label="Switch branch"
                  values={{ id: b.id, switch: true }}
                  done={() => location.replace("/")}
                />
              )}
              <details>
                <summary>Edit branch</summary>
                <BranchEditor branch={b} />
              </details>
            </section>
          ))}
          <details className="card">
            <summary>New branch</summary>
            <BranchEditor />
          </details>
        </div>
      )}
    </Load>
  );
}
function EmployeeEditor({
  member: m,
  branches,
  user,
}: {
  member?: Employee;
  branches: Branch[];
  user: Session;
}) {
  return (
    <Save
      path="settings/staff/"
      values={m ? { id: m.id } : {}}
      label={m ? "Update employee" : "Create employee"}
    >
      <Field name="username" defaultValue={m?.user__username} />
      <div className="row">
        <Field
          name="first_name"
          required={false}
          defaultValue={m?.user__first_name}
        />
        <Field
          name="last_name"
          required={false}
          defaultValue={m?.user__last_name}
        />
      </div>
      <label>
        Role
        <select name="role" defaultValue={m?.role}>
          {["waiter", "kitchen", "cashier", "manager", "admin"].map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>
      </label>
      <label>
        Branch
        <select
          name="branch"
          defaultValue={m ? (m.branch_id ?? "") : user.branch}
        >
          {user.globalAdmin && <option value="">Restaurant default</option>}
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <Field
        name={m ? "new_password" : "password"}
        type="password"
        autoComplete="new-password"
        required={!m}
      />
      {m && (
        <>
          <Field
            name="is_active"
            type="checkbox"
            defaultChecked={m.user__is_active}
            required={false}
          />
        </>
      )}
    </Save>
  );
}
export function Staff({ user }: { user: Session }) {
  const staff = useResource<Employee[]>("settings/staff/");
  const branches = useResource<Branch[]>(branchPath);
  return (
    <Load query={staff}>
      {(people) => (
        <Load query={branches}>
          {(locations) => (
            <div className="grid-cards">
              <details className="card">
                <summary>New employee</summary>
                <EmployeeEditor branches={locations} user={user} />
              </details>
              {people.map((m) => (
                <details key={m.id} className="card">
                  <summary>
                    {m.user__username} • {m.role}{" "}
                    {m.is_active_shift ? " • On shift" : ""}{" "}
                    {!m.user__is_active ? " • Disabled" : ""}
                  </summary>
                  <EmployeeEditor member={m} branches={locations} user={user} />
                </details>
              ))}
            </div>
          )}
        </Load>
      )}
    </Load>
  );
}
export function Menu({ global }: { global: boolean }) {
  const query = useRows<Models["Menu"]>("menus");
  return (
    <>
      {global && (
        <details className="card">
          <summary>Add menu</summary>
          <Save path="settings/menus/" label="Create menu">
            <Field name="name" />
          </Save>
        </details>
      )}
      <Load query={query}>
        {(menus) =>
          menus.map((menu) => (
            <section key={menu.id} className="stack">
              <h2>{menu.name}</h2>
              {global && (
                <details className="card">
                  <summary>Edit menu</summary>
                  <Save
                    path="settings/menus/"
                    label="Rename menu"
                    values={{ id: menu.id }}
                  >
                    <Field name="name" defaultValue={menu.name} />
                  </Save>
                  {!menu.categories.length && (
                    <Save
                      path="settings/menus/"
                      label="Archive menu"
                      values={{ id: menu.id, archive: true }}
                      confirmText="Archive this empty menu?"
                    />
                  )}
                </details>
              )}
              <details className="card">
                <summary>Add category</summary>
                <Save
                  label="Create category"
                  path="settings/categories/"
                  values={{ menu: menu.id, sort_order: 0, is_active: true }}
                >
                  <Field title="Category name" name="name_en" />
                </Save>
              </details>
              {menu.categories.map((c) => (
                <div className="stack card" key={c.id}>
                  <h2>{c.name}</h2>
                  <details>
                    <summary>Edit category</summary>
                    <Save
                      path="settings/categories/"
                      label="Save category"
                      values={{ id: c.id, is_active: true }}
                    >
                      <label>
                        Menu
                        <select name="menu" defaultValue={menu.id}>
                          {menus.map((m) => (
                            <option value={m.id} key={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        name="name_en"
                        title="Name"
                        defaultValue={c.name}
                      />
                      <Field
                        name="description_en"
                        title="Description"
                        defaultValue={c.description}
                        required={false}
                      />
                      <Field
                        name="sort_order"
                        type="number"
                        min={0}
                        defaultValue={c.sort_order}
                      />
                    </Save>
                    {!c.items.length && (
                      <Save
                        path="settings/categories/"
                        label="Archive category"
                        values={{ id: c.id, archive: true }}
                        confirmText="Archive this empty category?"
                      />
                    )}
                  </details>
                  <details>
                    <summary>Add menu item</summary>
                    <Save
                      label="Add item"
                      path="settings/items/"
                      values={{
                        category: c.id,
                        sort_order: 0,
                        is_available: true,
                      }}
                    >
                      <div className="grid-cards">
                        <Field title="Item name" name="name_en" />
                        <Field name="price" type="number" min={0} step=".01" />
                        <Field
                          title="Description"
                          name="description_en"
                          required={false}
                        />
                        <Field
                          name="preparation_time"
                          type="number"
                          defaultValue={15}
                        />
                        <label>
                          Station
                          <select name="station">
                            <option>kitchen</option>
                            <option>grill</option>
                            <option>bar</option>
                          </select>
                        </label>
                      </div>
                    </Save>
                  </details>
                  {c.items.map((item) => (
                    <div className="row" key={item.id}>
                      <strong>{item.name}</strong>
                      <Save
                        path="settings/items/"
                        values={{ id: item.id, archive: true }}
                        label="Archive item"
                        confirmText="Remove this item from the menu?"
                      />
                      <details>
                        <summary>Branch price and station</summary>
                        <Save
                          path="settings/overrides/"
                          values={{ item: item.id }}
                          label="Save branch settings"
                        >
                          <Field
                            name="price"
                            type="number"
                            step=".01"
                            min={0}
                            required={false}
                            title="Branch price (blank inherits menu)"
                            defaultValue={item.branch_price ?? ""}
                          />
                          <Field
                            name="available"
                            type="checkbox"
                            required={false}
                            defaultChecked={item.branch_available}
                          />
                          <Field
                            name="station"
                            maxLength={20}
                            required={false}
                            title="Branch station (blank inherits menu)"
                            defaultValue={item.branch_station}
                          />
                        </Save>
                      </details>
                      <details>
                        <summary>Edit item</summary>
                        <Save
                          path="settings/items/"
                          label="Save changes"
                          values={{
                            id: item.id,
                            edit_details: true,
                            category: c.id,
                          }}
                        >
                          <Field
                            name="name_en"
                            title="Item name"
                            defaultValue={item.name}
                          />
                          <Field
                            name="description_en"
                            title="Description"
                            required={false}
                            defaultValue={item.description || ""}
                          />
                          <Field
                            name="price"
                            type="number"
                            step=".01"
                            min={0}
                            defaultValue={item.base_price ?? item.price}
                          />
                          <Field
                            name="preparation_time"
                            type="number"
                            min={0}
                            defaultValue={item.preparation_time ?? 15}
                          />
                          <label>
                            Station
                            <select
                              name="station"
                              defaultValue={item.base_station ?? item.station}
                            >
                              <option>kitchen</option>
                              <option>bar</option>
                              <option>grill</option>
                            </select>
                          </label>
                        </Save>
                      </details>
                      <details>
                        <summary>Modifiers</summary>
                        <Save
                          label="Create option group"
                          path="settings/groups/"
                          values={{ item: item.id }}
                        >
                          <Field name="name" />
                          <Field
                            name="max_select"
                            type="number"
                            min={1}
                            defaultValue={1}
                          />
                        </Save>
                        {item.modifier_groups.map((g) => (
                          <section className="card" key={g.id}>
                            <h3>{g.name}</h3>
                            {g.options.map((o) => (
                              <p key={o.id}>
                                {o.name} • {o.price_delta}
                              </p>
                            ))}
                            <Save
                              label="Add option"
                              path="settings/options/"
                              values={{ group: g.id }}
                            >
                              <Field name="name" />
                              <Field
                                name="price_delta"
                                type="number"
                                step=".01"
                                defaultValue={0}
                              />
                            </Save>
                          </section>
                        ))}
                      </details>{" "}
                      NPR {item.price} • {item.station}
                      <Save
                        path={"menu-items/" + item.id + "/toggle_availability/"}
                        label={
                          item.base_available
                            ? "Mark sold out across branches"
                            : "Restore menu availability"
                        }
                      />
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ))
        }
      </Load>
    </>
  );
}
type Hours = {
  weekday: number;
  opens_at: string;
  closes_at: string;
  is_closed: boolean;
};
export function Schedule() {
  return (
    <Load query={useResource<Hours[]>("settings/hours/")}>
      {(rows) => (
        <div className="grid-cards">
          {[
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
          ].map((day, weekday) => {
            const hours = rows.find((h) => h.weekday === weekday);
            return (
              <article key={weekday} className="card stack">
                <h2>{day}</h2>
                <Save
                  path="settings/hours/"
                  label="Save hours"
                  values={{ weekday }}
                >
                  <Field
                    name="opens_at"
                    type="time"
                    defaultValue={hours?.opens_at || "09:00"}
                  />
                  <Field
                    name="closes_at"
                    type="time"
                    defaultValue={hours?.closes_at || "21:00"}
                  />
                  <Field
                    name="is_closed"
                    type="checkbox"
                    required={false}
                    defaultChecked={hours?.is_closed}
                  />
                </Save>
              </article>
            );
          })}
        </div>
      )}
    </Load>
  );
}
