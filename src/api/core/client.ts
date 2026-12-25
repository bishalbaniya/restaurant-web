import type { Session } from "../../types/api";
export const origin =
  import.meta.env?.VITE_API_ORIGIN || globalThis.location?.origin || "";
let csrf = "";
function describe(value: unknown): string {
  if (value && typeof value === "object")
    return Object.entries(value)
      .map(
        ([key, v]) =>
          (Array.isArray(value) || key === "detail" ? "" : key + " • ") +
          describe(v),
      )
      .join(" ");
  return String(value);
}
export async function api<T = unknown>(
  path: string,
  body?: object,
): Promise<T> {
  const upload = body instanceof FormData;
  const res = await fetch(origin + "/api/v1/" + path, {
    credentials: "include",
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: body
      ? {
          "X-CSRFToken": csrf,
          ...(!upload ? { "Content-Type": "application/json" } : {}),
        }
      : {},
    body: upload ? body : JSON.stringify(body),
  });
  const data =
    res.status === 204
      ? null
      : await res.json().catch(() => {
          throw Error("Unexpected response (" + res.status + ")");
        });
  if (!res.ok) throw Error(describe(data));
  if (path === "browser/session/") csrf = (data as Session).csrf;
  return data;
}
export async function list<T>(resource: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const batch = await api<{ results: T[]; next: string | null }>(
      resource + "/?page=" + page,
    );
    rows.push(...batch.results);
    if (!batch.next) return rows;
  }
}
export function connect(
  channel: string,
  sync: (event?: string) => void,
  status: (online: boolean) => void,
) {
  let socket: WebSocket,
    closed = false,
    timer: number,
    delay = 1000;
  function start() {
    socket = new WebSocket(
      origin.replace(/^http/, "ws") + "/ws/" + channel + "/",
    );
    socket.onopen = () => {
      status(true);
      delay = 1000;
      sync();
    };
    socket.onmessage = (message) => sync(JSON.parse(message.data).event);
    socket.onclose = () => {
      if (!closed) {
        status(false);
        sync();
        timer = window.setTimeout(start, delay);
        delay = Math.min(30000, 2 * delay);
      }
    };
  }
  start();
  return () => {
    closed = true;
    clearTimeout(timer);
    socket.close();
  };
}
