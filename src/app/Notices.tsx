import { Alerts } from "./Alerts";
import { useState } from "react";
import { useData, request, type Session } from "./api";
export function Notices({ s }: { s: Session }) {
  const q = useData(s, "/api/v2/notices");
  const [collapsed, fold] = useState(false),
    [failed, error] = useState(false);
  const first = q.data?.[0];
  const alerts = <Alerts key={s.branchId} ids={q.data?.map((n) => n.id)} />;
  if (!first) return alerts;
  return (
    <>
      {alerts}
      <aside className="row bg-amber-50 rounded-xl" aria-live="polite">
        <button aria-expanded={!collapsed} onClick={() => fold(!collapsed)}>
          {collapsed
            ? q.data?.length + " alerts · Show"
            : first.message + " · Hide"}
        </button>
        {!collapsed && (
          <button
            onClick={async () => {
              try {
                await request("notices/" + first.id + "/dismiss", s.token, {});
                error(false);
                await q.refetch();
              } catch {
                error(true);
              }
            }}
          >
            Dismiss
          </button>
        )}
        {failed && <span role="alert">Couldn’t dismiss. Retry.</span>}
      </aside>
    </>
  );
}
