import { api } from "./api";
import type { DisplayPreferences } from "@/lib/format";
import type { Confidentiality } from "./content";

/**
 * Phase 5 (Platform) API: Home, Audit (Module 7), Notifications centre
 * (Module 9), Overview (Module 10), Settings + Backups (Module 11),
 * and my preferences (Module 12).
 */

// ---------------------------------------------------------------- home

export interface HomeJourney {
  key: string;
  path: string;
  visible: boolean;
}

export interface HomeData {
  user_name: string;
  journeys: HomeJourney[];
  recent_notes: {
    id: number;
    title: string;
    department_id: number;
    department_name?: string | null;
    confidentiality_level: Confidentiality;
    updated_at: string;
  }[];
  counts: {
    review_queue: number;
    unread_notifications: number;
    my_rejected: number;
  };
}

export async function fetchHome(): Promise<HomeData> {
  const { data } = await api.get<{ data: HomeData }>("/home");
  return data.data;
}

// --------------------------------------------------------------- audit

export interface AuditLogEntry {
  id: number;
  actor_id: number | null;
  actor_name?: string | null;
  action: string;
  item_type: string | null;
  item_id: number | null;
  item_title: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface AuditFilters {
  actor_id?: number;
  action?: string;
  item_type?: string;
  item_id?: number;
  from?: string;
  to?: string;
  page?: number;
}

export async function fetchAuditLogs(
  filters: AuditFilters,
): Promise<{ items: AuditLogEntry[]; meta: { current_page: number; last_page: number; total: number } }> {
  const { data } = await api.get("/audit-logs", { params: filters });
  return { items: data.data, meta: data.meta };
}

export function auditExportUrl(filters: AuditFilters): string {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && key !== "page") params.set(key, String(value));
  });
  return `/audit-logs/export?${params.toString()}`;
}

// ----------------------------------------------------------- overview

export interface OverviewData {
  content_by_department: {
    department_id: number;
    department_name: string;
    notes: number;
    files: number;
    documents: number;
    total: number;
  }[];
  documents_in_review: {
    count: number;
    items: {
      id: number;
      title: string | null;
      title_hidden: boolean;
      department_id?: number;
      department_name?: string | null;
      author_name?: string | null;
      confidentiality_level: Confidentiality;
      submitted_at: string | null;
      days_waiting: number;
    }[];
  };
  ongoing_handovers: {
    transfers_last_30_days: number;
    count: number;
    items: {
      user_id: number;
      user_name: string;
      department_name?: string | null;
      transferred_items: number;
      remaining_items: number;
      last_transfer_at: string | null;
    }[];
  };
  most_active_tags_projects: {
    tags: { id: number; name: string; count: number }[];
    projects: { id: number; name: string; count: number }[];
  };
  most_active_users: { user_id: number; full_name: string; actions: number }[];
  files_archived_this_month: {
    count: number;
    items: {
      id: number;
      name: string | null;
      name_hidden: boolean;
      department_id?: number;
      department_name?: string | null;
      archived_at: string | null;
    }[];
  };
}

export async function fetchOverview(): Promise<OverviewData> {
  const { data } = await api.get<{ data: OverviewData }>("/overview");
  return data.data;
}

/** Download a binary export (PDF/XLSX report, audit CSV) with the auth header. */
export async function downloadExport(path: string, filename: string): Promise<void> {
  const response = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(response.data as Blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ----------------------------------------------------- settings/backup

export interface SettingsData {
  organization: { org_name: string; org_logo_path: string | null; default_language: string };
  departments: { total: number; active: number; archived: number };
  content: { files_max_mb: number; trash_days: number };
  security: {
    password_min_length: number;
    login_max_attempts: number;
    login_lock_minutes: number;
    reset_temp_block_attempts: number;
    reset_permanent_block_attempts: number;
    max_sessions: number;
  };
  security_fixed: {
    temp_password_validity_days: number;
    audit_retention_years: number;
  };
  backup: { count: number; total_size: number; latest_at: string | null };
}

export async function fetchSettings(): Promise<SettingsData> {
  const { data } = await api.get<{ data: SettingsData }>("/settings");
  return data.data;
}

export async function updateSettings(
  section: "organization" | "content" | "security",
  values: Record<string, string | number>,
  reason: string,
): Promise<Record<string, unknown>> {
  const { data } = await api.put<{ data: Record<string, unknown> }>("/settings", { section, values, reason });
  return data.data;
}

export async function uploadLogo(file: File, reason: string): Promise<{ path: string; url: string }> {
  const form = new FormData();
  form.append("logo", file);
  form.append("reason", reason);
  const { data } = await api.post<{ data: { path: string; url: string } }>("/settings/logo", form);
  return data.data;
}

export interface BackupInfo {
  name: string;
  size: number;
  created_at: string;
  manifest: Record<string, unknown> | null;
}

export async function fetchBackups(): Promise<BackupInfo[]> {
  const { data } = await api.get<{ data: BackupInfo[] }>("/settings/backups");
  return data.data;
}

export async function createBackup(): Promise<BackupInfo> {
  const { data } = await api.post<{ data: BackupInfo }>("/settings/backups");
  return data.data;
}

export async function restoreBackup(name: string, reason: string): Promise<void> {
  await api.post(`/settings/backups/${encodeURIComponent(name)}/restore`, { confirm: true, reason });
}

export async function deleteBackup(name: string): Promise<void> {
  await api.delete(`/settings/backups/${encodeURIComponent(name)}`);
}

// --------------------------------------------------------- preferences

export interface NotificationPreference {
  type: string;
  muted: boolean;
  mandatory: boolean;
}

export async function fetchNotificationPreferences(): Promise<NotificationPreference[]> {
  const { data } = await api.get<{ data: NotificationPreference[] }>("/me/notification-preferences");
  return data.data;
}

export async function updateNotificationPreferences(
  preferences: Record<string, boolean>,
): Promise<NotificationPreference[]> {
  const { data } = await api.put<{ data: NotificationPreference[] }>("/me/notification-preferences", {
    preferences,
  });
  return data.data;
}

export async function updateMyPreferences(
  next: Partial<DisplayPreferences>,
): Promise<DisplayPreferences> {
  const { data } = await api.put<{ data: DisplayPreferences }>("/me/preferences", next);
  return data.data;
}
