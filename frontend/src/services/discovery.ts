import { api } from "./api";
import type { Confidentiality } from "./content";

/**
 * Module 4 (Search) + Module 8 (Knowledge Graph) API.
 *
 * Search is authorized on the server for EVERY query (department scope
 * + clearance), so results only ever contain what the caller may open.
 * When the search engine is unreachable the API falls back to a basic
 * database search and flags the answer `degraded` — the UI shows a
 * small "basic search only" notice in that case.
 */

export type SearchItemType = "note" | "file" | "document";

export interface SearchResultItem {
  type: SearchItemType;
  id: number;
  title: string;
  /** Highlighted excerpt; <em> marks the matched words (Meilisearch). */
  snippet: string;
  department_id: number;
  project_id: number | null;
  author_id: number;
  confidentiality_level: Confidentiality;
  updated_at: string | null;
  /** Message key for files with no searchable text (scanned images). */
  extraction_note: string | null;
}

export interface SearchResponse {
  data: SearchResultItem[];
  total: number;
  page: number;
  per_page: number;
  degraded: boolean;
}

export interface SearchParams {
  q: string;
  type?: SearchItemType;
  department_id?: number;
  project_id?: number;
  tag?: string;
  author_id?: number;
  from?: string;
  to?: string;
  page?: number;
}

export async function fetchSearch(params: SearchParams): Promise<SearchResponse> {
  const { data } = await api.get<SearchResponse>("/search", { params });
  return data;
}

// ---------------------------------------------------------------------
// Knowledge graph
// ---------------------------------------------------------------------

export type GraphNodeKind = "link" | "document_of" | "project" | "tag";

export interface GraphNode {
  id: string; // "note:3" | "file:5" | "document:2"
  type: SearchItemType;
  title: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: GraphNodeKind;
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  truncated: boolean;
}

export async function fetchGraph(
  focusType: SearchItemType,
  focusId: number,
  depth: 1 | 2 = 1,
): Promise<GraphResponse> {
  const { data } = await api.get<{ data: GraphResponse }>("/graph", {
    params: { focus_type: focusType, focus_id: focusId, depth },
  });
  return data.data;
}

/** Where a search result / graph node opens in the app. */
export function itemPath(type: SearchItemType, id: number): string {
  switch (type) {
    case "note":
      return `/notes/${id}`;
    case "document":
      return `/documents/${id}`;
    case "file":
      return `/files`;
  }
}
