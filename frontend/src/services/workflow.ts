import { api } from "./api";
import type { TipTapDoc } from "@/lib/format-assistant";
import type { Confidentiality } from "./content";

/**
 * Module 6 (Documents + reviewer pool) + Module 5 (Handover) API.
 *
 * User-facing language follows the approved wording: states are
 * مسودة / قيد المراجعة / معتمدة / مؤرشفة, and the status banner text
 * comes from the server so every client shows the same plain words.
 */

export type DocumentStatus = "draft" | "in_review" | "approved" | "archived";

export interface StatusBanner {
  state: DocumentStatus;
  summary: string;
  next_step: string;
  actor: "author" | "reviewers" | "reviewer" | "none";
  actor_name: string | null;
}

export interface DocumentSummary {
  id: number;
  title: string;
  note_id: number | null;
  author_id: number;
  author_name?: string;
  department_id: number;
  department_name?: string;
  project_id: number | null;
  confidentiality_level: Confidentiality;
  status: DocumentStatus;
  version_number: number;
  supersedes_id: number | null;
  successor_id?: number | null;
  claimed_by: number | null;
  claimed_by_name?: string | null;
  claimed_at: string | null;
  submitted_at: string | null;
  decided_by: number | null;
  decided_by_name?: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
  days_waiting: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  content: TipTapDoc;
  plain_text: string;
  status_banner: StatusBanner;
  lineage: { id: number; version_number: number; status: DocumentStatus; title: string }[];
}

export interface WorkflowError {
  code: string;
  message: string;
  solutions?: string[];
  count?: number;
  existing_document_id?: number;
}

/** Extract the API's structured workflow error (code + plain message). */
export function workflowError(error: unknown): WorkflowError {
  const data = (error as { response?: { data?: WorkflowError & { errors?: Record<string, string[]> } } })
    ?.response?.data;
  if (data?.code) return data;
  // Laravel validation errors (e.g. reject without a reason).
  const errors = (data as { errors?: Record<string, string[]> } | undefined)?.errors;
  if (errors) {
    const first = Object.values(errors)[0]?.[0];
    if (first) return { code: "validation", message: first };
  }
  return { code: "unknown", message: "حدث خطأ غير متوقع، حاول مرة أخرى." };
}

// ------------------------------------------------------------- documents

export async function fetchDocuments(params: {
  status?: DocumentStatus;
  department_id?: number;
  project_id?: number;
  mine?: boolean;
  search?: string;
}): Promise<DocumentSummary[]> {
  const { data } = await api.get<{ data: DocumentSummary[] }>("/documents", { params });
  return data.data;
}

export async function fetchDocument(id: number): Promise<DocumentDetail> {
  const { data } = await api.get<{ data: DocumentDetail }>(`/documents/${id}`);
  return data.data;
}

/** The one button: create the official document from the note's saved
 *  version AND send it for review, in a single action. */
export async function promoteNote(noteId: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/notes/${noteId}/promote`);
  return data.data;
}

export async function updateDocument(
  id: number,
  payload: { title?: string; content?: TipTapDoc },
): Promise<DocumentDetail> {
  const { data } = await api.put<{ data: DocumentDetail }>(`/documents/${id}`, payload);
  return data.data;
}

export async function submitDocument(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/submit`);
  return data.data;
}

export async function claimDocument(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/claim`);
  return data.data;
}

export async function approveDocument(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/approve`);
  return data.data;
}

export async function rejectDocument(id: number, reason: string): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/reject`, { reason });
  return data.data;
}

export async function returnDocumentToQueue(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/return-to-queue`);
  return data.data;
}

export async function createNewVersion(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/new-version`);
  return data.data;
}

export async function archiveDocument(id: number): Promise<DocumentDetail> {
  const { data } = await api.post<{ data: DocumentDetail }>(`/documents/${id}/archive`);
  return data.data;
}

export async function fetchReviewQueue(): Promise<DocumentSummary[]> {
  const { data } = await api.get<{ data: DocumentSummary[] }>("/review-queue");
  return data.data;
}

// ------------------------------------------------------------- my tasks

export interface ReviewQueueTask {
  document_id: number;
  title: string;
  department_id: number;
  department_name?: string;
  confidentiality_level: Confidentiality;
  author_id: number;
  author_name?: string;
  version_number: number;
  submitted_at: string | null;
  days_waiting: number;
  claimed_by_me: boolean;
}

export interface HandoverReceivedTask {
  id: number;
  item_type: "note" | "file" | "document" | "project";
  item_id: number;
  item_title: string;
  from_user_id: number;
  from_user_name?: string;
  created_at: string;
}

export interface RejectedTask {
  document_id: number;
  title: string;
  department_id: number;
  version_number: number;
  rejection_reason: string;
  decided_by: number | null;
  decided_by_name?: string | null;
  decided_at: string | null;
}

export interface MyTasks {
  review_queue: ReviewQueueTask[];
  handovers_received: HandoverReceivedTask[];
  my_rejected: RejectedTask[];
}

export async function fetchMyTasks(): Promise<MyTasks> {
  const { data } = await api.get<{ data: MyTasks }>("/my-tasks");
  return data.data;
}

// ---------------------------------------------------------- notifications

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export async function fetchNotifications(): Promise<{ items: AppNotification[]; unread: number }> {
  const { data } = await api.get<{ data: AppNotification[]; unread_count: number }>("/notifications");
  return { items: data.data, unread: data.unread_count };
}

export async function markNotificationRead(id: number): Promise<void> {
  await api.post(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post("/notifications/read-all");
}

// -------------------------------------------------------------- handover

export interface DirectoryUser {
  id: number;
  username: string;
  full_name: string;
  role: string;
  clearance: Confidentiality;
  department_id: number | null;
  department_name?: string | null;
}

export type HandoverItemType = "note" | "file" | "document" | "project";

export interface HandoverItem {
  item_type: HandoverItemType;
  item_id: number;
  title: string;
  department_id: number;
  department_name?: string | null;
  confidentiality_level: Confidentiality | null;
  meta: Record<string, unknown>;
}

export interface HandoverPlanEntry extends HandoverItem {
  successor_id: number;
  successor_name?: string | null;
}

export interface HandoverBlockedEntry extends HandoverPlanEntry {
  reason: string;
  reason_code?: "self" | "inactive" | "department" | "clearance" | "not_found";
}

export interface HandoverClearanceRequest {
  id: number;
  successor_id: number;
  successor_name?: string | null;
  item_type: HandoverItemType;
  item_id: number;
  item_title: string;
  required_clearance: Confidentiality;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface HandoverPlan {
  transferred: HandoverPlanEntry[];
  blocked: HandoverBlockedEntry[];
}

export interface HandoverOverride {
  item_type: HandoverItemType;
  item_id: number;
  successor_id: number;
}

export interface SuccessorSuggestion {
  user_id: number;
  full_name: string;
  username: string;
  role: string;
  clearance: Confidentiality;
  department_id: number | null;
  department_name?: string | null;
  same_department: boolean;
  transferable_count: number;
  blocked_count: number;
  collaborator_actions: number;
}

export async function fetchHandoverDirectory(): Promise<DirectoryUser[]> {
  const { data } = await api.get<{ data: DirectoryUser[] }>("/handovers/directory");
  return data.data;
}

export async function fetchHandoverItems(
  userId: number,
): Promise<{
  user: { id: number; full_name: string; username: string };
  items: HandoverItem[];
  clearance_requests?: HandoverClearanceRequest[];
}> {
  const { data } = await api.get(`/handovers/${userId}/items`);
  return data.data;
}

export async function fetchTemporaryCustody(): Promise<HandoverItem[]> {
  const { data } = await api.get<{ data: HandoverItem[] }>("/handovers/temporary-custody");
  return data.data;
}

export async function requestHandoverClearanceUpgrade(payload: {
  from_user_id: number;
  successor_id: number;
  item_type: HandoverItemType;
  item_id: number;
  reason?: string;
}): Promise<HandoverClearanceRequest> {
  const { data } = await api.post<{ data: HandoverClearanceRequest }>("/handovers/clearance-requests", payload);
  return data.data;
}

export async function keepHandoverTemporarily(payload: {
  from_user_id: number;
  items: { item_type: HandoverItemType; item_id: number }[];
}): Promise<HandoverPlan> {
  const { data } = await api.post<{ data: HandoverPlan }>("/handovers/keep-temporarily", payload);
  return data.data;
}

export async function fetchHandoverSuggestions(userId: number): Promise<SuccessorSuggestion[]> {
  const { data } = await api.get<{ data: SuccessorSuggestion[] }>(`/handovers/${userId}/suggest`);
  return data.data;
}

export async function previewHandover(payload: {
  from_user_id: number;
  successor_id: number;
  overrides?: HandoverOverride[];
}): Promise<HandoverPlan> {
  const { data } = await api.post<{ data: HandoverPlan }>("/handovers/preview", payload);
  return data.data;
}

export async function executeHandover(payload: {
  from_user_id: number;
  successor_id: number;
  overrides?: HandoverOverride[];
}): Promise<HandoverPlan> {
  const { data } = await api.post<{ data: HandoverPlan }>("/handovers", payload);
  return data.data;
}
