import { QueryClient, useQuery } from "@tanstack/react-query";
import type { paths } from "../types/api/v2";
export type Result<T extends keyof paths> = paths[T] extends {
  get: { responses: { 200: { content: { "application/json": infer R } } } };
}
  ? R
  : never;
export type Body<T extends keyof paths> = paths[T] extends {
  post: { requestBody: { content: { "application/json": infer R } } };
}
  ? R
  : never;
export type Session =
  paths["/api/v2/browser/session"]["post"]["responses"][200]["content"]["application/json"];
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  token?: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  const response = await fetch("/api/v2/" + path, {
    method,
    signal: AbortSignal.timeout(15000),
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Failure(
      response.status,
      response.status === 409
        ? await response.text()
        : response.status === 401
          ? "Check your credentials or sign in again."
          : response.status === 429
            ? "Too many attempts. Try again in a minute."
            : response.status === 403
              ? "Access denied."
              : response.status === 400
                ? "Check your entries."
                : "Request failed.",
    );
  return response.json();
}
export function useData<P extends keyof paths & `/api/v2/${string}`>(
  s: Session,
  path: P,
  query = "",
  enabled = true,
) {
  return useQuery({
    enabled,
    queryKey: [path, s.restaurantId, s.employee, s.branchId, query],
    queryFn: () => request<Result<P>>(path.slice(8) + query, s.token),
    refetchInterval: 30000,
  });
}
export function update(topic: string) {
  const keys: Record<string, string[]> = {
    menu: ["menu", "catalog"],
    layout: ["layout", "tables"],
    orders: ["kitchen", "orders", "tables", "layout"],
    kitchen: ["kitchen", "orders"],
    service: ["orders", "tables"],
    checkout: ["orders", "bills", "tables"],
    payments: ["orders", "bills", "tables"],
    team: ["team"],
  };
  if (keys[topic])
    void cache.invalidateQueries({ queryKey: ["/api/v2/notices"] });
  if (topic === "connected") void cache.invalidateQueries();
  else
    for (const key of keys[topic] ?? [])
      void cache.invalidateQueries({ queryKey: ["/api/v2/" + key] });
}
