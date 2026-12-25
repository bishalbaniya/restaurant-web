import Catalog from "./Catalog";
import Layout from "./Layout";
import { useState } from "react";
import { useData, request, cache, type Session, type Result } from "./api";
import Team from "./Team";
type Props = {
  s: Session;
  run: (fn: () => Promise<void>) => void;
  refresh: () => Promise<void>;
};
type Settings = Result<"/api/v2/settings">;
const labels = {
  name: "Restaurant name",
  legalName: "Legal name",
  pan: "PAN",
  vat: "VAT (optional)",
  phone: "Phone",
  email: "Email",
  address: "Address",
  tax: "Branch tax (%)",
};
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export default function Manage(props: Props) {
  const { s, run, refresh } = props;
  const [page, go] = useState(""),
    [saved, show] = useState(false);
  const team = useData(s, "/api/v2/team", "", s.owner);
  if (page)
    return (
      <section>
        <button onClick={() => go("")}>Back to management</button>
        {page === "catalog" ? (
          <Catalog {...props} />
        ) : page === "layout" ? (
          <Layout {...props} />
        ) : page === "team" ? (
          <Team {...props} />
        ) : (
          <SettingsForm
            {...props}
            done={() => {
              go("");
              show(true);
            }}
          />
        )}
      </section>
    );
  return (
    <section>
      {saved && <p role="status">Settings saved</p>}
      <button onClick={() => go("catalog")}>Menu and availability</button>
      <button onClick={() => go("layout")}>Floors and tables</button>
      {s.owner && (
        <>
          <article>
            <h2>Working branch</h2>
            {team.isError ? (
              <button onClick={() => team.refetch()}>Retry</button>
            ) : (
              team.data?.branches.map((b) => (
                <button
                  key={b.id}
                  aria-pressed={s.branchId === b.id}
                  disabled={s.branchId === b.id}
                  onClick={() =>
                    run(async () => {
                      await request("account/branch", s.token, {
                        branch: b.id,
                      });
                      cache.clear();
                      await refresh();
                    })
                  }
                >
                  {b.name}
                  {b.id === s.branchId ? " · Current" : ""}
                </button>
              ))
            )}
          </article>
          <button className="primary" onClick={() => go("settings")}>
            Restaurant settings
          </button>
          <button onClick={() => go("team")}>Employees and branches</button>
        </>
      )}
    </section>
  );
}
function SettingsForm(props: Props & { done: () => void }) {
  const q = useData(props.s, "/api/v2/settings");
  if (!q.data)
    return (
      <button onClick={() => q.refetch()}>
        {q.isError ? "Retry loading settings" : "Loading…"}
      </button>
    );
  return <Fields {...props} initial={q.data} />;
}
function Fields({
  s,
  run,
  initial,
  refresh,
  done,
}: Props & { initial: Settings; done: () => void }) {
  const [data, set] = useState(initial);
  const [hours, enable] = useState(!!data.hours.length);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await request("settings", s.token, data);
          await cache.invalidateQueries({ queryKey: ["/api/v2/settings"] });
          await refresh();
          done();
        });
      }}
    >
      <h2>Restaurant settings</h2>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <label key={k}>
          {labels[k]}
          <input
            type={k === "email" ? "email" : "text"}
            value={data[k] ?? ""}
            required={k !== "vat"}
            onChange={(e) => set({ ...data, [k]: e.target.value })}
          />
        </label>
      ))}
      <h2>{s.branch} · Opening hours</h2>
      {!hours ? (
        <button
          type="button"
          onClick={() => {
            enable(true);
            set({
              ...data,
              hours: days.map((_, day) => ({
                day,
                open: "09:00",
                close: "18:00",
                closed: true,
              })),
            });
          }}
        >
          Set weekly hours
        </button>
      ) : (
        days.map((label, day) => {
          const h = data.hours.find((v) => v.day === day);
          function change(p: Partial<Settings["hours"][number]>) {
            set({
              ...data,
              hours: [
                ...data.hours.filter((v) => v.day !== day),
                {
                  day,
                  open: "09:00",
                  close: "18:00",
                  closed: false,
                  ...h,
                  ...p,
                },
              ],
            });
          }
          return (
            <article key={day}>
              <div className="row">
                <strong>{label}</strong>
                <label>
                  <input
                    type="checkbox"
                    checked={!!h && !h.closed}
                    onChange={(e) => change({ closed: !e.target.checked })}
                  />{" "}
                  Open
                </label>
              </div>
              {h && !h.closed && (
                <div className="grid grid-cols-2 gap-2">
                  {(["open", "close"] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type="time"
                        required
                        value={h[k]}
                        onChange={(e) => change({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              )}
            </article>
          );
        })
      )}
      <button className="primary">Save settings</button>
    </form>
  );
}
