import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { cache, Failure, request, update, type Session } from "./api";
import Operations from "./Operations";
import "./style.css";
function Portal() {
  const [s, set] = useState<Session | null>(null),
    [busy, wait] = useState(true),
    [error, show] = useState("");
  const [slug, remember] = useState(localStorage.getItem("workspace") || "");
  function replace(next: Session | null) {
    cache.clear();
    set(next);
  }
  async function refresh() {
    try {
      const next = await request<Session>("browser/refresh", undefined, {});
      if (
        s &&
        (next.restaurantId !== s.restaurantId || next.employee !== s.employee)
      ) {
        replace(null);
        show("Account changed in another tab. Reload to continue.");
        return;
      }
      set(next);
      show("");
    } catch (e) {
      if (e instanceof Failure && e.status === 401) replace(null);
      else show("Unable to refresh. Check your connection and reload.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!s) return;
    let closed = false,
      ws: WebSocket | undefined,
      retry: number | undefined,
      delay = 1000;
    const seen = new Set<string>();
    const timer = window.setTimeout(
      refresh,
      Math.max(0, s.expires - Date.now() - 60000),
    );
    const expiry = window.setTimeout(
      () => replace(null),
      Math.max(0, s.expires - Date.now()),
    );
    function connect() {
      if (
        closed ||
        !s ||
        s.temporary ||
        !s.setup ||
        s.status !== "ACTIVE" ||
        !s.branchId
      )
        return;
      const socket = new WebSocket(
        location.origin.replace(/^http/, "ws") + "/api/v2/events",
      );
      ws = socket;
      socket.onopen = () => socket.send(JSON.stringify({ token: s.token }));
      socket.onmessage = (e) => {
        const { id, topic } = JSON.parse(e.data);
        if (seen.has(id)) return;
        seen.add(id);
        if (seen.size > 256) seen.delete(seen.values().next().value!);
        delay = 1000;
        update(topic);
      };
      socket.onclose = (e) => {
        if (closed) return;
        if (e.code === 4401) {
          void request("account", s.token).catch(() => {
            if (!closed) replace(null);
          });
          return;
        }
        retry = window.setTimeout(connect, delay);
        delay = Math.min(30000, delay * 2);
      };
    }
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(expiry);
      clearTimeout(retry);
      ws?.close();
    };
  }, [s]);
  async function exit(change = false) {
    wait(true);
    try {
      await request("browser/session", undefined, undefined, "DELETE");
      replace(null);
      if (change) {
        localStorage.removeItem("workspace");
        remember("");
      }
      show("");
    } catch {
      show("Sign out failed. Reconnect and retry.");
    } finally {
      wait(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    wait(true);
    show("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (!s) {
        const next = await request<Session>("browser/session", undefined, body);
        localStorage.setItem("workspace", slug);
        replace(next);
      } else if (s.temporary) {
        await request("account/password", s.token, body);
        await exit();
        show("Password updated. Sign in again.");
      } else {
        await request("setup", s.token, body);
        await refresh();
      }
    } catch (e) {
      show(e instanceof Error ? e.message : "Try again.");
    } finally {
      wait(false);
    }
  }
  const fields = !s
    ? ["username", "password"]
    : s.temporary
      ? ["current", "password"]
      : [
          "name",
          "legalName",
          "pan",
          "vat",
          "branch",
          "address",
          "phone",
          "email",
        ];
  const labels: Record<string, string> = {
    username: "Username",
    password: s ? "New password" : "Password",
    current: "Temporary password",
    name: "Restaurant name",
    legalName: "Legal name",
    pan: "PAN",
    vat: "VAT (optional)",
    branch: "Primary branch",
    address: "Address",
    phone: "Phone",
    email: "Email",
  };
  return (
    <main className={s ? "shell" : "login"}>
      {s && (
        <header>
          <span>
            {s.restaurant} · {s.branch || s.username}
          </span>
          <button disabled={busy} onClick={() => exit(true)}>
            Switch restaurant
          </button>
          <button disabled={busy} onClick={() => exit()}>
            Sign out
          </button>
        </header>
      )}
      {error && <p role="alert">{error}</p>}
      {!s || s.temporary || !s.setup ? (
        <form onSubmit={submit} className="identity">
          <strong>BARESTO</strong>
          <h1>
            {!s
              ? "Start your shift"
              : s.temporary
                ? "Change password"
                : "Set up your restaurant"}
          </h1>
          {!s && (
            <label>
              Restaurant identifier
              <input
                name="restaurant"
                value={slug}
                onChange={(e) => remember(e.target.value)}
                required
                autoCapitalize="none"
              />
            </label>
          )}
          {fields.map((name) => (
            <label key={name}>
              {labels[name]}
              <input
                name={name}
                type={
                  ["password", "current"].includes(name)
                    ? "password"
                    : name === "email"
                      ? "email"
                      : "text"
                }
                defaultValue={name === "name" ? s?.restaurant : undefined}
                required={name !== "vat"}
                minLength={s && name === "password" ? 12 : 1}
              />
            </label>
          ))}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : s ? "Continue" : "Sign in"}
          </button>
        </form>
      ) : s.status !== "ACTIVE" ? (
        <section>
          <h1>Waiting for activation</h1>
          <button onClick={refresh}>Check status</button>
        </section>
      ) : (
        <Operations
          refresh={refresh}
          key={s.restaurantId + "-" + s.employee + "-" + s.branchId}
          s={s}
        />
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <Portal />
  </QueryClientProvider>,
);
