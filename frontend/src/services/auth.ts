import { api } from "./api";

/** Shapes from docs/api/openapi.yaml (Phase 1). */

export type Role =
  | "system_administrator"
  | "knowledge_manager"
  | "contributor"
  | "viewer";

export type Capability = "manage_projects" | "review_approve";

export type Clearance = "public" | "internal" | "confidential";

export type UserStatus = "pending" | "active" | "locked" | "disabled" | "archived";

export interface User {
  id: number;
  username: string;
  full_name: string;
  phone: string;
  role: Role;
  capabilities: Capability[];
  department_id: number | null;
  department_name?: string | null;
  last_department_id: number | null;
  clearance: Clearance;
  status: UserStatus;
  /** Module 12 display preferences, carried by GET /auth/me. */
  preferences?: {
    date_calendar: "gregorian" | "hijri";
    numerals: "western" | "eastern";
    locale?: "ar" | "en";
    home_tour_completed?: boolean;
  };
  must_change_password: boolean;
}

export interface DepartmentNode {
  id: number;
  name: string;
  description?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
  parent_id: number | null;
  archived_at: string | null;
  active_children_count?: number;
  users_count?: number;
  active_projects_count?: number;
  in_review_documents_count?: number;
  children: DepartmentNode[];
}

export interface DepartmentMovePreview {
  current_parent_id: number | null;
  target_parent_id: number | null;
  current_parent_name: string | null;
  target_parent_name: string | null;
  moved_subtree_departments: Array<{ id: number; name: string; name_ar?: string | null; name_en?: string | null }>;
  losing_access_users: Array<{ id: number; username: string; full_name: string; department_id: number; department_name: string }>;
  gaining_access_users: Array<{ id: number; username: string; full_name: string; department_id: number; department_name: string }>;
}

export interface DepartmentArchiveBlockers {
  can_archive: boolean;
  active_children: Array<{ id: number; name: string; name_ar?: string | null; name_en?: string | null }>;
  users: Array<{ id: number; username: string; full_name: string; status: string; role: string }>;
  active_projects: Array<{ id: number; name: string; confidentiality_level: string }>;
  in_review_documents: Array<{ id: number; title: string; version_number: number }>;
  candidate_destinations: Array<{ id: number; name: string; name_ar?: string | null; name_en?: string | null }>;
}

export interface ResetRequest {
  id: number;
  username: string;
  full_name: string;
  phone: string;
  status: "pending" | "approved" | "rejected";
  user_id: number | null;
  created_at: string;
}

export interface ApiError {
  code: string;
  message: string;
  locked_until?: string;
  blockers?: string[];
}

export function apiErrorMessage(error: unknown): ApiError {
  const data = (error as { response?: { data?: ApiError } })?.response?.data;
  if (data?.code) {
    return data;
  }
  return { code: "unknown", message: "حدث خطأ غير متوقع، حاول مرة أخرى." };
}

export async function login(username: string, password: string) {
  const { data } = await api.post<{ token: string; user: User }>("/auth/login", {
    username,
    password,
  });
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<User>("/auth/me");
  return data;
}

export async function logout(): Promise<void> {
  await api.post("/auth/logout");
}

export async function changePassword(current_password: string, new_password: string): Promise<void> {
  await api.post("/auth/change-password", { current_password, new_password });
}

export async function submitResetRequest(username: string, full_name: string, phone: string): Promise<void> {
  await api.post("/auth/reset-requests", { username, full_name, phone });
}

export async function listUsers(): Promise<User[]> {
  const { data } = await api.get<{ data: User[] }>("/auth/accounts");
  return data.data;
}

export interface CreateAccountInput {
  username: string;
  full_name: string;
  phone: string;
  role: Role;
  capabilities: Capability[];
  department_id: number;
  clearance: Clearance;
}

export async function createAccount(input: CreateAccountInput): Promise<{ user: User; temporary_password: string }> {
  const { data } = await api.post<{ user: User; temporary_password: string }>("/auth/accounts", input);
  return data;
}

export async function issueTempPassword(userId: number): Promise<string> {
  const { data } = await api.post<{ temporary_password: string }>(`/auth/accounts/${userId}/temporary-password`);
  return data.temporary_password;
}

export async function blockAccount(userId: number): Promise<User> {
  const { data } = await api.post<{ data: User }>(`/auth/accounts/${userId}/block`);
  return data.data;
}

export async function unblockAccount(userId: number): Promise<{ user: User; temporary_password: string }> {
  const { data } = await api.post<{ user: User; temporary_password: string }>(`/auth/accounts/${userId}/unblock`);
  return data;
}

export async function listDepartments(): Promise<DepartmentNode[]> {
  const { data } = await api.get<{ data: DepartmentNode[] }>("/departments");
  return data.data;
}

export async function createDepartment(input: {
  name: string;
  description?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
  parent_id: number | null;
  reason: string;
}): Promise<DepartmentNode> {
  const { data } = await api.post<{ data: DepartmentNode }>("/departments", input);
  return data.data;
}

export async function renameDepartment(
  id: number,
  input: {
    name: string;
    description?: string | null;
    name_ar?: string | null;
    name_en?: string | null;
    reason: string;
  },
): Promise<DepartmentNode> {
  const { data } = await api.put<{ data: DepartmentNode }>(`/departments/${id}`, input);
  return data.data;
}

export async function previewMoveDepartment(id: number, parentId: number | null): Promise<DepartmentMovePreview> {
  const { data } = await api.get<{ data: DepartmentMovePreview }>(`/departments/${id}/move-preview`, {
    params: { parent_id: parentId === null ? "" : parentId },
  });
  return data.data;
}

export async function moveDepartment(id: number, parent_id: number | null, reason: string): Promise<DepartmentNode> {
  const { data } = await api.post<{ data: DepartmentNode }>(`/departments/${id}/move`, { parent_id, reason });
  return data.data;
}

export async function fetchDepartmentArchiveBlockers(id: number): Promise<DepartmentArchiveBlockers> {
  const { data } = await api.get<{ data: DepartmentArchiveBlockers }>(`/departments/${id}/archive-check`);
  return data.data;
}

export async function resolveDepartmentBlockers(
  id: number,
  input: {
    action: "reassign_users" | "move_projects" | "archive_projects" | "return_documents_to_draft";
    target_department_id?: number | null;
    user_ids?: number[];
    project_ids?: number[];
    document_ids?: number[];
    reason: string;
  },
): Promise<DepartmentArchiveBlockers> {
  const { data } = await api.post<{ data: DepartmentArchiveBlockers }>(`/departments/${id}/resolve-blockers`, input);
  return data.data;
}

export async function archiveDepartment(id: number, reason: string): Promise<DepartmentNode> {
  const { data } = await api.post<{ data: DepartmentNode }>(`/departments/${id}/archive`, { reason });
  return data.data;
}

export async function listResetRequests(): Promise<ResetRequest[]> {
  const { data } = await api.get<{ data: ResetRequest[] }>("/auth/reset-requests");
  return data.data;
}

export async function approveResetRequest(id: number): Promise<string> {
  const { data } = await api.post<{ temporary_password: string }>(`/auth/reset-requests/${id}/approve`);
  return data.temporary_password;
}

export async function rejectResetRequest(id: number): Promise<void> {
  await api.post(`/auth/reset-requests/${id}/reject`);
}

export interface UpdateAccountInput {
  role?: Role;
  capabilities?: Capability[];
  clearance?: Clearance;
}

export async function updateAccount(userId: number, input: UpdateAccountInput): Promise<User> {
  const { data } = await api.put<{ data: User }>(`/auth/accounts/${userId}`, input);
  return data.data;
}

export interface UserSession {
  id: number;
  name: string;
  device: string;
  ip_address: string;
  last_used_at: string | null;
  created_at: string | null;
  is_current: boolean;
}

export async function listAccountSessions(userId: number): Promise<UserSession[]> {
  const { data } = await api.get<{ data: UserSession[] }>(`/auth/accounts/${userId}/sessions`);
  return data.data;
}

export async function revokeAccountSession(userId: number, tokenId: number): Promise<void> {
  await api.delete(`/auth/accounts/${userId}/sessions/${tokenId}`);
}

export async function revokeAllAccountSessions(userId: number): Promise<number> {
  const { data } = await api.delete<{ revoked_count: number }>(`/auth/accounts/${userId}/sessions`);
  return data.revoked_count;
}

export interface ClearanceUpgradeRequest {
  id: number;
  departing_user_id: number | null;
  departing_user_name?: string | null;
  successor_id: number;
  successor_name?: string | null;
  successor_username?: string | null;
  successor_current_clearance?: Clearance | null;
  requested_by: number;
  requester_name?: string | null;
  item_type: string;
  item_id: number;
  item_title: string;
  required_clearance: Clearance;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  decided_by_name?: string | null;
  decided_at: string | null;
  created_at: string;
}

export async function listClearanceRequests(): Promise<ClearanceUpgradeRequest[]> {
  const { data } = await api.get<{ data: ClearanceUpgradeRequest[] }>("/auth/clearance-requests");
  return data.data;
}

export async function approveClearanceRequest(id: number): Promise<void> {
  await api.post(`/auth/clearance-requests/${id}/approve`);
}

export async function rejectClearanceRequest(id: number): Promise<void> {
  await api.post(`/auth/clearance-requests/${id}/reject`);
}
