import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveResetRequest,
  archiveDepartment,
  blockAccount,
  createAccount,
  createDepartment,
  issueTempPassword,
  listDepartments,
  listResetRequests,
  listUsers,
  rejectResetRequest,
  unblockAccount,
} from "@/services/auth";
import type { CreateAccountInput } from "@/services/auth";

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
