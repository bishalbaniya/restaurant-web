import { useState } from "react";
import { useData, request, update, type Session, type Body } from "./api";
type Command = Body<"/api/v2/team">;
export default function Team({
  s,
  run,
}: {
  s: Session;
  run: (fn: () => Promise<void>) => void;
}) {
  const [q, find] = useState(""),
    [offset, page] = useState(0),
    [editor, edit] = useState("");
  const query = useData(
    s,
    "/api/v2/team",
    "?q=" + encodeURIComponent(q) + "&offset=" + offset,
  );
  if (!query.data)
    return (
      <button onClick={() => query.refetch()}>
        {query.isError ? "Retry" : "Loading…"}
      </button>
    );
  const { staff, branches, more } = query.data;
  const member = staff.find((m) => editor === "staff" + m.id),
    site = branches.find((b) => editor === "branch" + b.id);
  function save(c: Command) {
    if (
      c.action !== "branch" &&
      c.action !== "create" &&
      !confirm("Update this account and sign it out on all devices?")
    )
      return;
    run(async () => {
      await request("team", s.token, c);
      update("team");
      edit("");
    });
  }
  if (editor.startsWith("branch"))
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save({
            action: "branch",
            id: site?.id,
            revision: site?.revision,
            name: String(f.get("name")),
            address: String(f.get("address")),
            phone: String(f.get("phone")),
          });
        }}
      >
        <label>
          Branch name
          <input required name="name" defaultValue={site?.name} />
        </label>
        <label>
          Address
          <input name="address" defaultValue={site?.address} />
        </label>
        <label>
          Phone
          <input name="phone" defaultValue={site?.phone} />
        </label>
        <button className="primary">Save branch</button>
        <button type="button" onClick={() => edit("")}>
          Cancel
        </button>
      </form>
    );
  if (editor)
    return (
      <section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const fields = {
              username: String(f.get("username")),
              role: f.get("role") as Session["role"],
              branch: String(f.get("branch")) || null,
            };
            save(
              member
                ? {
                    ...fields,
                    action: "edit",
                    id: member.id,
                    version: member.version,
                    active: f.has("active"),
                  }
                : {
                    ...fields,
                    action: "create",
                    password: String(f.get("password")),
                  },
            );
          }}
        >
          <label>
            Username
            <input name="username" required defaultValue={member?.username} />
          </label>
          <label>
            Role
            <select name="role" defaultValue={member?.role}>
              {["waiter", "kitchen", "cashier", "manager", "admin"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Branch
            <select
              name="branch"
              defaultValue={member ? (member.branch ?? "") : (s.branchId ?? "")}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              <option value="">All branches · full administrator only</option>
            </select>
          </label>
          {member ? (
            <label>
              <input
                type="checkbox"
                name="active"
                defaultChecked={member.active}
              />{" "}
              Active
            </label>
          ) : (
            <label>
              Temporary password
              <input name="password" type="password" minLength={12} required />
            </label>
          )}
          <button className="primary">Save employee</button>
        </form>
        {member && (
          <>
            <button
              onClick={() =>
                save({
                  action: "revoke",
                  id: member.id,
                  version: member.version,
                })
              }
            >
              Revoke sessions
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save({
                  action: "reset",
                  id: member.id,
                  version: member.version,
                  password: String(
                    new FormData(e.currentTarget).get("password"),
                  ),
                });
              }}
            >
              <input
                placeholder="Temporary password"
                name="password"
                type="password"
                required
                minLength={12}
              />
              <button>Reset password</button>
            </form>
          </>
        )}
        <button onClick={() => edit("")}>Cancel</button>
      </section>
    );
  return (
    <>
      <div className="row">
        <button className="primary" onClick={() => edit("staff")}>
          Add employee
        </button>
        <button onClick={() => edit("branch")}>Add branch</button>
      </div>
      <details>
        <summary>Branches · {branches.length}</summary>
        {branches.map((b) => (
          <button key={b.id} onClick={() => edit("branch" + b.id)}>
            {b.name}
          </button>
        ))}
      </details>
      <input
        placeholder="Search usernames"
        maxLength={80}
        value={q}
        onChange={(e) => {
          find(e.target.value);
          page(0);
        }}
      />
      {staff.map((m) => (
        <article key={m.id} className="row">
          <strong>
            {m.username} · {m.role}
          </strong>
          {branches.find((b) => b.id === m.branch)?.name ??
            (m.branch ? "Inactive branch" : "All branches")}{" "}
          {!m.active ? "Disabled" : m.temporary ? "Password change due" : ""}
          {m.id === s.employee ? (
            "You"
          ) : (
            <button onClick={() => edit("staff" + m.id)}>Edit</button>
          )}
        </article>
      ))}
      {!staff.length && <p>No matching employees</p>}
      <div className="row">
        {offset > 0 && (
          <button onClick={() => page(offset - 25)}>Previous</button>
        )}
        {more && <button onClick={() => page(offset + 25)}>Next</button>}
      </div>
    </>
  );
}
