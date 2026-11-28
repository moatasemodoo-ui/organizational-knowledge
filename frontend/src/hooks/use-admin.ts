import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveClearanceRequest,
  approveResetRequest,
  archiveDepartment,
  blockAccount,
  createAccount,
  createDepartment,
  issueTempPassword,
  listAccountSessions,
  listClearanceRequests,
  listDepartments,
  listResetRequests,
  listUsers,
  rejectClearanceRequest,
  rejectResetRequest,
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
    mutationFn: (input: { name: string; parent_id: number | null }) => createDepartment(input.name, input.parent_id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useArchiveDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => archiveDepartment(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["departments"] }),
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
