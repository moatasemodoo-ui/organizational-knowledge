import { useQuery } from "@tanstack/react-query";
import {
  fetchGraph,
  fetchSearch,
  type SearchItemType,
  type SearchParams,
} from "@/services/discovery";

/** React Query hooks for Modules 4 + 8 (search + knowledge graph). */

export function useSearch(params: SearchParams) {
  return useQuery({
    queryKey: ["search", params],
    queryFn: () => fetchSearch(params),
    enabled: params.q.trim().length > 0,
  });
}

export function useGraph(
  focusType: SearchItemType,
  focusId: number,
  depth: 1 | 2,
  enabled = true,
) {
  return useQuery({
    queryKey: ["graph", focusType, focusId, depth],
    queryFn: () => fetchGraph(focusType, focusId, depth),
    enabled: enabled && focusId > 0,
  });
}
