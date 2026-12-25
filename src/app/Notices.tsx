import { useState } from "react";
import { useData, request, type Session } from "./api";
export function Notices({ s }: { s: Session }) {
  const q = useData(s, "/api/v2/notices");
  const [collapsed, fold] = useState(false),
    [failed, error] = useState(false);
  const first = q.data?.[0];
  if (!first) return null;
  return (
    <aside className="row bg-emerald-100 rounded-xl" aria-live="polite">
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
  );
}
