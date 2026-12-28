import { PasswordInput } from "./PasswordInput";
import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { cache, Failure, request, update, type Session } from "./api";
import Operations from "./Operations";
import "./style.css";
function Portal() {
  const [restaurant, remember] = useState(
    () => localStorage.getItem("restaurantName") || "",
  );
  const [s, set] = useState<Session | null>(null),
    [busy, wait] = useState(true),
    [error, show] = useState("");
  useEffect(() => {
    document.title = s?.restaurant || "Restaurant Manager";
    const color = s?.color && s.color !== "#17634e" ? s.color : "#ab4526";
    document.documentElement.style.setProperty("--green", color);
    if (s) {
      remember(s.restaurant);
      localStorage.setItem("restaurantName", s.restaurant);
    }
  }, [s]);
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
        show("Account changed. Reload to continue.");
        return;
      }
      set(next);
      show("");
    } catch (e) {
      if (e instanceof Failure && e.status === 401) replace(null);
      else show("Can’t reconnect. Reload to try again.");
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
  async function exit() {
    wait(true);
    try {
      await request("browser/session", undefined, undefined, "DELETE");
      replace(null);
      show("");
    } catch {
      show("Can’t sign out.");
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
      if (!s && e instanceof Failure && e.status === 401) {
        show("Incorrect sign-in details.");
      } else if (s?.temporary && e instanceof Failure && e.status === 401) {
        show("Check your current password.");
      } else if (e instanceof Failure) {
        show(e.message);
      } else {
        show(!s ? "Can’t sign in." : "Can’t save changes.");
      }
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
  const needsForm = !s || s.temporary || !s.setup;
  return (
    <>
      {s && (
        <header className="workspace-header">
          <div className="shell workspace-header-inner">
            {s.logo && <img className="brand-logo" src={s.logo} alt="" />}
            <div className="workspace-identity">
              <strong>{s.restaurant}</strong>
              <small>
                {[s.branch, s.username, s.pan && "PAN " + s.pan]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            {s.qr && (
              <details className="payment-code">
                <summary>QR</summary>
                <img alt="Payment QR" src={s.qr} />
              </details>
            )}
            <button disabled={busy} onClick={exit}>
              Sign out
            </button>
          </div>
        </header>
      )}
      <main className={s ? "shell workspace" : "shell login"}>
        {error && !needsForm && <p role="alert">{error}</p>}
        {needsForm ? (
          <form onSubmit={submit} className="identity">
            <h1>
              {!s
                ? "Sign in"
                : s.temporary
                  ? "Change password"
                  : "Set up your restaurant"}
            </h1>
            {!s && (
              <label>
                Restaurant name
                <input
                  name="restaurant"
                  required
                  maxLength={200}
                  autoComplete="organization"
                  value={restaurant}
                  onChange={(e) => remember(e.target.value)}
                />
              </label>
            )}
            {fields.map((name) => (
              <label key={name}>
                {labels[name]}
                <PasswordInput
                  name={name}
                  type={
                    ["password", "current"].includes(name)
                      ? "password"
                      : name === "email"
                        ? "email"
                        : "text"
                  }
                  defaultValue={name === "name" ? s?.restaurant : undefined}
                  autoComplete={
                    name === "username"
                      ? "username"
                      : name === "password"
                        ? s
                          ? "new-password"
                          : "current-password"
                        : name === "current"
                          ? "current-password"
                          : undefined
                  }
                  required={name !== "vat"}
                  minLength={s && name === "password" ? 12 : 1}
                />
              </label>
            ))}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Please wait…" : s ? "Continue" : "Sign in"}
            </button>
          </form>
        ) : s.status !== "ACTIVE" ? (
          <section className="identity">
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
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <Portal />
  </QueryClientProvider>,
);
