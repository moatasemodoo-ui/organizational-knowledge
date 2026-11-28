import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuditFilters } from "@/services/platform";
import {
  createBackup,
  deleteBackup,
  fetchAuditLogs,
  fetchBackups,
  fetchHome,
  fetchNotificationPreferences,
  fetchOverview,
  fetchSettings,
  restoreBackup,
  updateNotificationPreferences,
  updateSettings,
  uploadLogo,
} from "@/services/platform";

/** React Query hooks for Phase 5 (Platform: home, audit, overview, settings, backups, preferences). */

export function useHome() {
  return useQuery({ queryKey: ["home"], queryFn: fetchHome });
}

export function useAuditLogs(filters: AuditFilters) {
  return useQuery({ queryKey: ["audit-logs", filters], queryFn: () => fetchAuditLogs(filters) });
}

export function useOverview() {
  return useQuery({ queryKey: ["overview"], queryFn: fetchOverview });
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: fetchSettings });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      section: "organization" | "content" | "security";
      values: Record<string, string | number>;
      reason: string;
    }) => updateSettings(args.section, args.values, args.reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
}

export function useUploadLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { file: File; reason: string }) => uploadLogo(args.file, args.reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
}

export function useBackups() {
  return useQuery({ queryKey: ["backups"], queryFn: fetchBackups });
}

export function useCreateBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createBackup,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups"] });
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

export function useRestoreBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { name: string; reason: string }) => restoreBackup(args.name, args.reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backups"] });
      qc.invalidateQueries();
    },
  });
}

export function useDeleteBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteBackup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backups"] }),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ["notification-preferences"],
    queryFn: fetchNotificationPreferences,
  });
}

export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notification-preferences"] }),
  });
}
