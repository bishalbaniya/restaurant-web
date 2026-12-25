import { useQuery } from "@tanstack/react-query";
import { api, list } from "./api/core/client";
export function useResource<T>(path: string) {
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path) });
}
export function useRows<T>(path: string) {
  return useQuery({ queryKey: [path], queryFn: () => list<T>(path) });
}
