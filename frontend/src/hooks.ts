import { useQuery } from "@tanstack/react-query";

import { api } from "@/src/api";
import type { Service } from "@/src/format";

export function useServices() {
  return useQuery({
    queryKey: ["services"],
    queryFn: () => api<{ services: Service[] }>("/services").then((r) => r.services),
    staleTime: 5 * 60 * 1000,
    retry: (count, err: any) => err?.status !== 503 && count < 2,
  });
}

export function useFavorites() {
  return useQuery({ queryKey: ["favorites"], queryFn: () => api<{ favorites: number[] }>("/favorites").then((r) => r.favorites) });
}
