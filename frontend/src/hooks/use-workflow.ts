import { useLocale } from "@/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveDocument,
  archiveDocument,
  claimDocument,
  createNewVersion,
  executeHandover,
  fetchDocument,
  fetchDocuments,
  fetchHandoverDirectory,
  fetchHandoverItems,
  fetchHandoverSuggestions,
  fetchMyTasks,
  fetchNotifications,
  fetchReviewQueue,
  fetchTemporaryCustody,
  keepHandoverTemporarily,
  markAllNotificationsRead,
  markNotificationRead,
  previewHandover,
  promoteNote,
  rejectDocument,
  requestHandoverClearanceUpgrade,
  returnDocumentToQueue,
  submitDocument,
  updateDocument,
} from "@/services/workflow";

/** React Query hooks for Modules 6 + 5 (documents, review, handover). */

function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export function useDocuments(params: Parameters<typeof fetchDocuments>[0]) {
  return useQuery({ queryKey: ["documents", params], queryFn: () => fetchDocuments(params) });
}

export function useDocument(id: number | null) {
  const locale = useLocale();
  return useQuery({
    queryKey: ["document", id, locale],
    queryFn: () => fetchDocument(id as number),
    enabled: id !== null,
  });
}

export function useReviewQueue() {
  return useQuery({ queryKey: ["review-queue"], queryFn: fetchReviewQueue });
}

export function useMyTasks() {
  return useQuery({ queryKey: ["my-tasks"], queryFn: fetchMyTasks });
}

export function useNotifications() {
  return useQuery({ queryKey: ["notifications"], queryFn: fetchNotifications });
}

export function usePromoteNote() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: promoteNote,
    onSuccess: () => invalidate("documents", "my-tasks", "review-queue"),
  });
}

export function useUpdateDocument(id: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updateDocument>[1]) => updateDocument(id, payload),
    onSuccess: () => invalidate("document", "documents"),
  });
}

function useDocumentAction<TArg>(
  fn: (id: number, arg: TArg) => Promise<unknown>,
) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, arg }: { id: number; arg: TArg }) => fn(id, arg),
    onSuccess: () => invalidate("document", "documents", "review-queue", "my-tasks", "notifications"),
  });
}

export function useSubmitDocument() {
  return useDocumentAction((id: number) => submitDocument(id));
}

export function useClaimDocument() {
  return useDocumentAction((id: number) => claimDocument(id));
}

export function useApproveDocument() {
  return useDocumentAction((id: number) => approveDocument(id));
}

export function useRejectDocument() {
  return useDocumentAction((id: number, reason: string) => rejectDocument(id, reason));
}

export function useReturnToQueue() {
  return useDocumentAction((id: number) => returnDocumentToQueue(id));
}

export function useArchiveDocument() {
  return useDocumentAction((id: number) => archiveDocument(id));
}

export function useNewVersion() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: number) => createNewVersion(id),
    onSuccess: () => invalidate("document", "documents"),
  });
}

export function useMarkNotificationRead() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: markNotificationRead, onSuccess: () => invalidate("notifications") });
}

export function useMarkAllNotificationsRead() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => invalidate("notifications"),
  });
}

// -------------------------------------------------------------- handover

export function useHandoverDirectory() {
  return useQuery({ queryKey: ["handover-directory"], queryFn: fetchHandoverDirectory });
}

export function useHandoverItems(userId: number | null) {
  return useQuery({
    queryKey: ["handover-items", userId],
    queryFn: () => fetchHandoverItems(userId as number),
    enabled: userId !== null,
  });
}

export function useHandoverSuggestions(userId: number | null) {
  return useQuery({
    queryKey: ["handover-suggestions", userId],
    queryFn: () => fetchHandoverSuggestions(userId as number),
    enabled: userId !== null,
  });
}

export function usePreviewHandover() {
  return useMutation({ mutationFn: previewHandover });
}

export function useExecuteHandover() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: executeHandover,
    onSuccess: () =>
      invalidate("handover-items", "handover-suggestions", "temporary-custody", "notes", "files", "documents", "projects", "my-tasks", "users"),
  });
}

export function useTemporaryCustody() {
  return useQuery({ queryKey: ["temporary-custody"], queryFn: fetchTemporaryCustody });
}

export function useRequestClearanceUpgrade() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: requestHandoverClearanceUpgrade,
    onSuccess: () => invalidate("handover-items", "clearance-requests"),
  });
}

export function useKeepTemporarily() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: keepHandoverTemporarily,
    onSuccess: () =>
      invalidate("handover-items", "handover-suggestions", "temporary-custody", "notes", "files", "documents", "projects"),
  });
}
