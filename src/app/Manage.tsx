import BranchTools from "./BranchTools";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request, cache, type Session } from "./api";
import {
  organize,
  detail,
  type Tab,
  initial,
  formFields,
  editValue,
  command,
  type Entry,
  type Inventory,
  type Section,
} from "./dining";
export default function Manage({
  s,
  run,
  refresh,
}: {
  s: Session;
  run: (fn: () => Promise<void>) => void;
  refresh: () => Promise<void>;
}) {
  const [tab, switchTab] = useState<Tab>("Menu");
  const [branchId, selectBranch] = useState(s.branchId);
  const [kind, choose] = useState<Section>("menu");
  const [row, edit] = useState<Entry>();
  const [search, find] = useState("");
  const q = useQuery({
    queryKey: ["dining", s.restaurantId],
    queryFn: () => request<Inventory>("dining", s.token),
  });
  const [tools, setTools] = useState(false);
  const data = q.data;
  if (tools)
    return (
      <section>
        <button
          onClick={() => {
            setTools(false);
            void q.refetch();
          }}
        >
          Back to Manage
        </button>
        <BranchTools s={s} refresh={refresh} run={run} />
      </section>
    );
  if (!data)
    return q.isError ? (
      <button onClick={() => q.refetch()}>Retry loading settings</button>
    ) : (
      <div className="skeleton" />
    );
  function save(body: object) {
    run(async () => {
      await request("dining", s.token, body);
      await cache.invalidateQueries();
      edit(undefined);
      if (kind === "profile") await refresh();
    });
  }
  const branch = data.branch.find((b) => b.id === branchId) ?? data.branch[0];
  const { blocks, rootKind, groupKind, itemKind } = organize(
    data,
    tab,
    branch?.id ?? "",
    search,
  );
  function open(section: Section, entry: Entry) {
    choose(section);
    edit(entry);
    window.scrollTo(0, 0);
  }
  const current = row;
  if (current)
    return (
      <form
        className="editor"
        onKeyDown={(e) => {
          if (e.key === "Escape") edit(undefined);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          save(command(kind, current));
        }}
      >
        <h2>
          {kind === "profile"
            ? "Restaurant details"
            : (current.id ? "Edit " : "New ") + kind}
        </h2>
        {formFields(data, kind, current).map(
          ({ key, label, optional, options }) => (
            <label key={key}>
              {label[0].toUpperCase() + label.slice(1)}
              {options ? (
                <select
                  required={!optional}
                  value={String(current[key] ?? "")}
                  onChange={(e) =>
                    edit(editValue(current, key, e.target.value))
                  }
                >
                  {!options.length && (
                    <option value="">Create a {label} first</option>
                  )}
                  {options.map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  autoFocus={key === "name"}
                  required={!optional}
                  type={
                    key === "capacity"
                      ? "number"
                      : key === "logo" || key === "qr"
                        ? "url"
                        : "text"
                  }
                  value={String(current[key] ?? "")}
                  onChange={(e) =>
                    edit(editValue(current, key, e.target.value))
                  }
                />
              )}
            </label>
          ),
        )}
        <div className="row">
          <button className="primary">Save changes</button>
          <button type="button" onClick={() => edit(undefined)}>
            Cancel
          </button>
          {current.id && kind !== "profile" && (
            <button
              type="button"
              className="danger"
              onClick={() =>
                confirm("Remove " + current.name + "?") &&
                save({ kind: "remove", target: kind, id: current.id })
              }
            >
              Remove
            </button>
          )}
        </div>
      </form>
    );
  return (
    <section className="management">
      <div className="manage-tabs">
        {(["Menu", "Restaurant"] as const).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              switchTab(t);
              find("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Restaurant" && (
        <>
          <button
            className="business-summary row"
            onClick={() => open("profile", data.profile[0])}
          >
            <span>
              {data.profile[0].name}
              <small>
                {data.profile[0].pan
                  ? "PAN " + data.profile[0].pan
                  : "Logo, PAN, payment QR and color"}
              </small>
            </span>
            <span>Edit details</span>
          </button>
          <button className="secondary" onClick={() => setTools(true)}>
            Branch tools
          </button>
          {data.branch.length > 1 && (
            <label>
              Branch
              <select
                value={branch?.id}
                onChange={(e) => {
                  selectBranch(e.target.value);
                  find("");
                }}
              >
                {data.branch.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <div className="manage-tools">
        <input
          type="search"
          aria-label={tab === "Menu" ? "Search menu" : "Search seating"}
          placeholder={
            tab === "Menu"
              ? "Find a dish or category"
              : "Find a floor, room or table"
          }
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <button
          className="secondary"
          onClick={() =>
            open(
              rootKind,
              initial(rootKind, tab === "Restaurant" ? branch?.id : undefined),
            )
          }
        >
          Add {rootKind}
        </button>
      </div>
      {blocks.map(({ root, groups }) => (
        <section className="manage-block" key={rootKind + root.id}>
          <div className="row">
            <h2>{root.name}</h2>
            <div className="flex flex-wrap">
              <button
                aria-label={"Edit " + root.name}
                onClick={() => open(rootKind, root)}
              >
                Edit
              </button>
              <button
                className="secondary"
                onClick={() => open(groupKind, initial(groupKind, root.id))}
              >
                Add {groupKind}
              </button>
            </div>
          </div>
          {groups.map(({ entry, name, items, create }) => (
            <div className="manage-group" key={entry?.id ?? "open"}>
              <div className="row">
                <div className="flex min-w-0 items-center gap-2">
                  <h3>{name}</h3>
                  {entry && (
                    <button
                      aria-label={"Edit " + name}
                      onClick={() => open(groupKind, entry)}
                    >
                      Edit
                    </button>
                  )}
                </div>
                <button
                  className="primary"
                  onClick={() => open(itemKind, create)}
                >
                  Add {itemKind}
                </button>
              </div>
              {items.map((item) => (
                <button
                  className="row manage-item"
                  key={item.id}
                  onClick={() => open(itemKind, item)}
                >
                  <span>{item.name}</span>
                  <small>{detail(item)}</small>
                </button>
              ))}
            </div>
          ))}
          {!groups.length && !search && (
            <small>Add a category to start listing dishes.</small>
          )}
        </section>
      ))}
      {!blocks.length && (
        <p className="empty-state">
          {search
            ? "No matches"
            : tab === "Menu"
              ? "Add your first menu to get started."
              : "Add a floor to start arranging tables."}
        </p>
      )}
    </section>
  );
}
