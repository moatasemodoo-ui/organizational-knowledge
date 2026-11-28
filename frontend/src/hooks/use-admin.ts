import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveClearanceRequest,
  approveResetRequest,
  archiveDepartment,
  blockAccount,
  createAccount,
  createDepartment,
  fetchDepartmentArchiveBlockers,
  issueTempPassword,
  listAccountSessions,
  listClearanceRequests,
  listDepartments,
  listResetRequests,
  listUsers,
  moveDepartment,
  rejectClearanceRequest,
  rejectResetRequest,
  renameDepartment,
  resolveDepartmentBlockers,
  revokeAccountSession,
  revokeAllAccountSessions,
  unblockAccount,
  updateAccount,
} from "@/services/auth";
import type { CreateAccountInput, UpdateAccountInput } from "@/services/auth";

/** React Query hooks for the admin pages (Phase 1). */

export function useUsersQuery() {
  return useQuery({ queryKey: ["users"], queryFn: listUsers });
}

export function useDepartmentsQuery() {
  return useQuery({ queryKey: ["departments"], queryFn: listDepartments });
}

export function useResetRequestsQuery() {
  return useQuery({ queryKey: ["reset-requests"], queryFn: listResetRequests });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAccountInput) => createAccount(input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useIssueTempPassword() {
  return useMutation({ mutationFn: (userId: number) => issueTempPassword(userId) });
}

export function useBlockAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => blockAccount(userId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useUnblockAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => unblockAccount(userId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useCreateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      description?: string | null;
      name_ar?: string | null;
      name_en?: string | null;
      parent_id: number | null;
      reason: string;
    }) => createDepartment(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

export function useRenameDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: number;
      name: string;
      description?: string | null;
      name_ar?: string | null;
      name_en?: string | null;
      reason: string;
    }) => renameDepartment(input.id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useMoveDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; parent_id: number | null; reason: string }) =>
      moveDepartment(input.id, input.parent_id, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useDepartmentArchiveBlockers(id: number | null) {
  return useQuery({
    queryKey: ["departments", "archive-check", id],
    queryFn: () => fetchDepartmentArchiveBlockers(id as number),
    enabled: id !== null,
  });
}

export function useResolveDepartmentBlockers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: number;
      action: "reassign_users" | "move_projects" | "archive_projects" | "return_documents_to_draft";
      target_department_id?: number | null;
      user_ids?: number[];
      project_ids?: number[];
      document_ids?: number[];
      reason: string;
    }) => resolveDepartmentBlockers(input.id, input),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["departments", "archive-check", vars.id] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}

export function useArchiveDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; reason: string }) => archiveDepartment(input.id, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
  });
}

export function useApproveResetRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => approveResetRequest(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["reset-requests"] }),
  });
}

export function useRejectResetRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => rejectResetRequest(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["reset-requests"] }),
  });
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: number; input: UpdateAccountInput }) =>
      updateAccount(userId, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useAccountSessions(userId: number | null) {
  return useQuery({
    queryKey: ["account-sessions", userId],
    queryFn: () => listAccountSessions(userId as number),
    enabled: userId !== null,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, tokenId }: { userId: number; tokenId: number }) =>
      revokeAccountSession(userId, tokenId),
    onSuccess: (_, vars) =>
      void queryClient.invalidateQueries({ queryKey: ["account-sessions", vars.userId] }),
  });
}

export function useRevokeAllSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => revokeAllAccountSessions(userId),
    onSuccess: (_, userId) =>
      void queryClient.invalidateQueries({ queryKey: ["account-sessions", userId] }),
  });
}

export function useClearanceRequests() {
  return useQuery({ queryKey: ["clearance-requests"], queryFn: listClearanceRequests });
}

export function useApproveClearanceRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => approveClearanceRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["clearance-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });
}

export function useRejectClearanceRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => rejectClearanceRequest(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["clearance-requests"] }),
  });
}
