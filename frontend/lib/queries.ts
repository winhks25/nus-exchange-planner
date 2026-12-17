"use client";

import { useQuery } from "@tanstack/react-query";
import { getCatalog, getMappings, getRecommendations } from "./api";

export function useCatalog() {
  return useQuery({
    queryKey: ["catalog"],
    queryFn: ({ signal }) => getCatalog(signal),
    staleTime: 30 * 60 * 1000,
  });
}

export function useRecommendations(degree: string | null) {
  return useQuery({
    queryKey: ["recommendations", degree],
    queryFn: ({ signal }) => {
      if (!degree) throw new Error("Degree is required");
      return getRecommendations(degree, signal);
    },
    enabled: Boolean(degree),
  });
}

export function useMappings(degree: string | null, university: string | null) {
  return useQuery({
    queryKey: ["mappings", degree, university],
    queryFn: ({ signal }) => {
      if (!degree || !university) throw new Error("Degree and university are required");
      return getMappings(degree, university, signal);
    },
    enabled: Boolean(degree && university),
  });
}
