import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  archiveProject,
  compareVersions,
  createNote,
  createNoteFromTemplate,
  createProject,
  createTemplate,
  deleteProject,
  exportNote,
  fetchAllTemplates,
  fetchFiles,
  fetchNote,
  fetchNoteBacklinks,
  fetchNotes,
  fetchProject,
  fetchProjectOwners,
  fetchProjects,
  fetchTemplateSuggestions,
  fetchTemplates,
  fetchVersions,
  renameNote,
  restoreNote,
  restoreVersion,
  retireNoteAlias,
  retireTemplate,
  saveVersion,
  suggestTemplate,
  trashNote,
  updateNote,
  updateProject,
  updateTemplate,
} from "@/services/content";
import { listDepartments, type DepartmentNode } from "@/services/auth";

/** React Query hooks for Modules 2 + 3 (notes, templates, projects, files). */

export function useDepartments() {
  return useQuery({ queryKey: ["departments"], queryFn: listDepartments });
}

/** Flatten the department tree into an indented option list. */
export function flattenDepartments(nodes: DepartmentNode[], depth = 0): { id: number; label: string }[] {
  return nodes.flatMap((node) => [
    { id: node.id, label: "  ".repeat(depth) + node.name },
    ...flattenDepartments(node.children ?? [], depth + 1),
  ]);
}

export function useTemplates(all = false) {
  return useQuery({
    queryKey: ["templates", all ? "all" : "active"],
    queryFn: () => (all ? fetchAllTemplates() : fetchTemplates()),
  });
}

export function useProjects(params?: Parameters<typeof fetchProjects>[0]) {
  return useQuery({ queryKey: ["projects", params ?? {}], queryFn: () => fetchProjects(params) });
}

export function useProject(id: number | null) {
  return useQuery({
    queryKey: ["project", id],
    queryFn: () => fetchProject(id as number),
    enabled: id !== null,
  });
}

export function useProjectOwners(departmentId?: number, enabled = true) {
  return useQuery({
    queryKey: ["project-owners", departmentId ?? null],
    queryFn: () => fetchProjectOwners(departmentId),
    enabled,
  });
}

export function useNotes(params: Parameters<typeof fetchNotes>[0]) {
  return useQuery({
    queryKey: ["notes", params],
    queryFn: () => fetchNotes(params),
  });
}

export function useNote(id: number | null) {
  return useQuery({
    queryKey: ["note", id],
    queryFn: () => fetchNote(id as number),
    enabled: id !== null,
  });
}

export function useNoteVersions(id: number | null, enabled = true) {
  return useQuery({
    queryKey: ["note-versions", id],
    queryFn: () => fetchVersions(id as number),
    enabled: id !== null && enabled,
  });
}

export function useFiles(params: Parameters<typeof fetchFiles>[0]) {
  return useQuery({ queryKey: ["files", params], queryFn: () => fetchFiles(params) });
}

function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export function useCreateNote() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: createNote,
    onSuccess: () => invalidate("notes"),
  });
}

export function useCreateNoteFromTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: createNoteFromTemplate,
    onSuccess: () => invalidate("notes"),
  });
}

export function useUpdateNote(id: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (payload: Parameters<typeof updateNote>[1]) => updateNote(id, payload),
    onSuccess: () => {
      invalidate("notes");
      invalidate("note");
    },
  });
}

export function useRenameNote(id: number) {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (title: string) => renameNote(id, title),
    onSuccess: (updated) => {
      qc.setQueryData(["note", id], updated);
      invalidate("notes");
      invalidate("note");
      invalidate("note-backlinks");
    },
  });
}

export function useRetireNoteAlias(noteId: number) {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (aliasId: number) => retireNoteAlias(noteId, aliasId),
    onSuccess: (updated) => {
      qc.setQueryData(["note", noteId], updated);
      invalidate("notes");
      invalidate("note");
    },
  });
}

export function useNoteBacklinks(noteId: number | null) {
  return useQuery({
    queryKey: ["note-backlinks", noteId],
    queryFn: () => fetchNoteBacklinks(noteId as number),
    enabled: noteId !== null,
  });
}

export function useSaveVersion(id: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (changeNote?: string) => saveVersion(id, changeNote),
    onSuccess: () => {
      invalidate("note");
      invalidate("note-versions");
      invalidate("notes");
    },
  });
}

export function useRestoreVersion(id: number) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (versionId: number) => restoreVersion(id, versionId),
    onSuccess: () => {
      invalidate("note");
      invalidate("note-versions");
    },
  });
}

export function useCompareVersions(id: number) {
  return useMutation({
    mutationFn: ({ a, b }: { a: number; b: number }) => compareVersions(id, a, b),
  });
}

export function useTrashNote() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: trashNote, onSuccess: () => invalidate("notes") });
}

export function useRestoreNote() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: restoreNote, onSuccess: () => invalidate("notes") });
}

export function useExportNote() {
  return useMutation({
    mutationFn: ({ id, format }: { id: number; format: "html" | "md" | "pdf" }) => exportNote(id, format),
  });
}

export function useTemplateSuggestions(enabled: boolean) {
  return useQuery({
    queryKey: ["template-suggestions"],
    queryFn: fetchTemplateSuggestions,
    enabled,
  });
}

export function useCreateTemplate() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: createTemplate, onSuccess: () => invalidate("templates") });
}

export function useUpdateTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateTemplate>[1] }) =>
      updateTemplate(id, payload),
    onSuccess: () => invalidate("templates"),
  });
}

export function useRetireTemplate() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: retireTemplate, onSuccess: () => invalidate("templates") });
}

export function useSuggestTemplate() {
  return useMutation({ mutationFn: suggestTemplate });
}

export function useCreateProject() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: createProject, onSuccess: () => invalidate("projects") });
}

export function useUpdateProject() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateProject>[1] }) =>
      updateProject(id, payload),
    onSuccess: () => {
      invalidate("projects");
      invalidate("project");
    },
  });
}

export function useArchiveProject() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (arg: number | { id: number; reason?: string }) =>
      typeof arg === "number" ? archiveProject(arg) : archiveProject(arg.id, arg.reason),
    onSuccess: () => {
      invalidate("projects");
      invalidate("project");
    },
  });
}

export function useDeleteProject() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      invalidate("projects");
      invalidate("project");
    },
  });
}
