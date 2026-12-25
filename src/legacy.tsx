import { useResource } from "./data";
import { mount, Password, Save, Field, Load } from "./components/ui";
import { Branches, Business, Menu, Staff, Schedule } from "./settings";
import { Tables, Orders, Receipts } from "./service";
import { Inventory, Reports, Reservations } from "./operations";
function Shifts({ active }: { active: boolean }) {
  const query = useResource<Record<string, string>[]>("settings/shifts/");
  return (
    <>
      <Save
        path="settings/shift/"
        label={active ? "End shift" : "Start shift"}
        values={{ active: !active }}
      >
        <Field
          name={active ? "counted" : "opening"}
          title={active ? "Cash counted" : "Opening cash"}
          type="number"
          min={0}
          step=".01"
        />
      </Save>
      <Load query={query}>
        {(rows) => (
          <>
            {rows.map((row) => (
              <details key={row.id}>
                <summary>
                  {row.employee} · {new Date(row.opened).toLocaleString()}
                </summary>
                {[
                  "opening",
                  "cash",
                  "card",
                  "online",
                  "expected",
                  "counted",
                  "variance",
                ].map((key) => (
                  <p key={key}>
                    {key} · {row[key] ?? "—"}
                  </p>
                ))}
              </details>
            ))}
          </>
        )}
      </Load>
    </>
  );
}
mount({
  pages: (user) => {
    const admin = user.role === "admin";
    const manage = admin || user.role === "manager";
    if (!user.branch)
      return user.globalAdmin
        ? { Setup: <Business user={user} /> }
        : { Access: <p>Waiting for restaurant setup and activation.</p> };
    return {
      ...(user.role !== "kitchen" && { Tables: <Tables manage={admin} /> }),
      Orders: <Orders manage={manage} user={user} />,
      ...(user.role !== "kitchen" && { Reservations: <Reservations /> }),
      ...((manage || user.role === "cashier") && {
        Receipts: <Receipts manage={manage} />,
      }),
      ...(manage && {
        Menu: <Menu global={!!user.globalAdmin} />,
        ...(admin && { Hours: <Schedule /> }),
        Inventory: <Inventory />,
        Reports: <Reports wide={!!user.globalAdmin} />,
      }),
      ...(admin && {
        Staff: <Staff user={user} />,
        ...(user.globalAdmin && { Business: <Business user={user} /> }),
      }),
      ...(user.globalAdmin && { Branches: <Branches user={user} /> }),
      Account: (
        <section className="card stack">
          <Shifts active={!!user.shift} />
          <Password />
        </section>
      ),
    };
  },
});
