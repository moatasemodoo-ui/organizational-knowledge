import { api } from "./api";
import type { TipTapDoc } from "@/lib/format-assistant";

/**
 * Module 2 (Notes) + Module 3 (Files) API.
 *
 * User-facing language follows the approved wording: a note is either a
 * مسودة (draft) or an إصدار محفوظ (saved version); the storage format is
 * never named in the UI.
 */

export type Confidentiality = "public" | "internal" | "confidential";

export interface Project {
  id: number;
  name: string;
  description?: string | null;
  department_id: number;
  department_name?: string;
  owner_id: number;
  owner_name?: string;
  confidentiality_level?: Confidentiality;
  status?: "active" | "archived";
  notes_count?: number;
  files_count?: number;
  documents_count?: number;
  archived_at: string | null;
  created_at: string;
}

export interface ProjectDetail extends Project {
  notes: { id: number; title: string; confidentiality_level: Confidentiality; updated_at: string }[];
  files: { id: number; original_name: string; state: FileState; confidentiality_level: Confidentiality }[];
  documents: { id: number; title: string; status: string; confidentiality_level: Confidentiality }[];
}

export interface ProjectOwnerOption {
  id: number;
  username: string;
  full_name: string;
  department_id: number | null;
  department_name?: string | null;
  clearance: Confidentiality;
}

export interface TemplateField {
  name: string;
  label: string;
  type: "text" | "textarea" | "date" | "number" | "select";
  required: boolean;
  options?: string[];
}

export interface NoteTemplate {
  id: number;
  key: string;
  name: string;
  description: string | null;
  fields: TemplateField[];
  structure: TipTapDoc;
  version: number;
  status: "active" | "retired";
  created_at: string;
}

export interface TemplateSuggestion {
  id: number;
  name: string;
  description: string | null;
  fields: TemplateField[];
  status: string;
  user_name?: string;
  created_at: string;
}

export interface NoteSummary {
  id: number;
  title: string;
  department_id: number;
  department_name?: string;
  project_id: number | null;
  owner_id: number;
  owner_name?: string;
  confidentiality_level: Confidentiality;
  tags: string[];
  versions_count?: number;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AliasItem {
  id: number;
  title: string;
  created_at: string | null;
}

export interface BacklinkItem {
  id: number;
  title: string;
  department_id: number;
  department_name: string;
  preview: string;
  updated_at: string | null;
}

export interface NoteDetail extends NoteSummary {
  content: TipTapDoc;
  plain_text: string;
  aliases: string[];
  alias_items?: AliasItem[];
  backlinks?: BacklinkItem[];
  backlinks_count?: number;
  /** The signed-in user's own unsaved draft, when one exists. */
  draft: { content: TipTapDoc; plain_text: string; updated_at: string } | null;
}

export interface NoteVersion {
  id: number;
  version_number: number;
  change_note: string | null;
  created_by_name?: string;
  created_at: string;
  plain_text?: string;
  content?: TipTapDoc;
}

export interface NoteDraft {
  content: TipTapDoc;
  plain_text: string;
  updated_at: string;
}

export interface ContentError {
  code: string;
  message: string;
  suggested_title?: string;
  blockers?: string[];
}

/** Extract the API's structured error (code + plain message + extras). */
export function contentError(error: unknown): ContentError {
  const data = (error as { response?: { data?: ContentError } })?.response?.data;
  if (data?.code) return data;
  return { code: "unknown", message: "حدث خطأ غير متوقع، حاول مرة أخرى." };
}

// ---------------------------------------------------------------- templates

export async function fetchTemplates(): Promise<NoteTemplate[]> {
  const { data } = await api.get<{ data: NoteTemplate[] }>("/templates");
  return data.data;
}

export async function fetchAllTemplates(): Promise<NoteTemplate[]> {
  const { data } = await api.get<{ data: NoteTemplate[] }>("/templates", {
    params: { all: 1 },
  });
  return data.data;
}

export async function createTemplate(payload: {
  name: string;
  description?: string;
  fields: TemplateField[];
  structure: TipTapDoc;
}): Promise<NoteTemplate> {
  const { data } = await api.post<{ data: NoteTemplate }>("/templates", payload);
  return data.data;
}

export async function updateTemplate(
  id: number,
  payload: Partial<{ name: string; description: string; fields: TemplateField[]; structure: TipTapDoc }>,
): Promise<NoteTemplate> {
  const { data } = await api.put<{ data: NoteTemplate }>(`/templates/${id}`, payload);
  return data.data;
}

export async function retireTemplate(id: number): Promise<void> {
  await api.post(`/templates/${id}/retire`);
}

export async function fetchTemplateSuggestions(): Promise<TemplateSuggestion[]> {
  const { data } = await api.get<{ data: TemplateSuggestion[] }>("/template-suggestions");
  return data.data;
}

export async function suggestTemplate(payload: {
  name: string;
  description?: string;
  fields: TemplateField[];
}): Promise<void> {
  await api.post("/template-suggestions", payload);
}

// ------------------------------------------------------------------- notes

export async function fetchNotes(params: {
  search?: string;
  department_id?: number;
  project_id?: number;
  tag?: string;
  mine?: boolean;
  trashed?: boolean;
}): Promise<NoteSummary[]> {
  const { data } = await api.get<{ data: NoteSummary[] }>("/notes", { params });
  return data.data;
}

export async function fetchNote(id: number): Promise<NoteDetail> {
  const { data } = await api.get<{ data: NoteDetail }>(`/notes/${id}`);
  return data.data;
}

export async function createNote(payload: {
  title: string;
  department_id: number;
  project_id?: number | null;
  confidentiality_level?: Confidentiality;
  tags?: string[];
  content?: TipTapDoc;
}): Promise<NoteDetail> {
  const { data } = await api.post<{ data: NoteDetail }>("/notes", payload);
  return data.data;
}

export async function createNoteFromTemplate(payload: {
  template_id: number;
  title: string;
  department_id: number;
  project_id?: number | null;
  confidentiality_level?: Confidentiality;
  fields: Record<string, string>;
}): Promise<NoteDetail> {
  const { data } = await api.post<{ data: NoteDetail }>("/notes/from-template", payload);
  return data.data;
}

export async function updateNote(
  id: number,
  payload: Partial<{
    title: string;
    department_id: number;
    project_id: number | null;
    confidentiality_level: Confidentiality;
    tags: string[];
  }>,
): Promise<NoteDetail> {
  const { data } = await api.put<{ data: NoteDetail }>(`/notes/${id}`, payload);
  return data.data;
}

export async function renameNote(id: number, title: string): Promise<NoteDetail> {
  const { data } = await api.post<{ data: NoteDetail }>(`/notes/${id}/rename`, { title });
  return data.data;
}

export async function retireNoteAlias(noteId: number, aliasId: number): Promise<NoteDetail> {
  const { data } = await api.delete<{ data: NoteDetail }>(`/notes/${noteId}/aliases/${aliasId}`);
  return data.data;
}

export async function fetchNoteBacklinks(noteId: number): Promise<BacklinkItem[]> {
  const { data } = await api.get<{ data: BacklinkItem[] }>(`/notes/${noteId}/backlinks`);
  return data.data;
}

export async function fetchDraft(id: number): Promise<NoteDraft | null> {
  const { data } = await api.get<{ data: NoteDraft | null }>(`/notes/${id}/draft`);
  return data.data;
}

export async function saveDraft(id: number, content: TipTapDoc): Promise<void> {
  await api.put(`/notes/${id}/draft`, { content });
}

export async function saveVersion(id: number, changeNote?: string): Promise<NoteVersion> {
  const { data } = await api.post<{ data: NoteVersion }>(`/notes/${id}/versions`, {
    change_note: changeNote,
  });
  return data.data;
}

export async function fetchVersions(id: number): Promise<NoteVersion[]> {
  const { data } = await api.get<{ data: NoteVersion[] }>(`/notes/${id}/versions`);
  return data.data;
}

export async function compareVersions(
  id: number,
  a: number,
  b: number,
): Promise<{ from: NoteVersion; to: NoteVersion }> {
  const { data } = await api.get<{ data: { from: NoteVersion; to: NoteVersion } }>(
    `/notes/${id}/versions/compare`,
    { params: { from: a, to: b } },
  );
  return data.data;
}

export async function restoreVersion(id: number, versionId: number): Promise<NoteVersion> {
  const { data } = await api.post<{ data: NoteVersion }>(`/notes/${id}/versions/${versionId}/restore`);
  return data.data;
}

export async function trashNote(id: number): Promise<void> {
  await api.delete(`/notes/${id}`);
}

export async function restoreNote(id: number): Promise<void> {
  await api.post(`/notes/${id}/restore`);
}

export async function exportNote(id: number, format: "html" | "md" | "pdf"): Promise<Blob> {
  const { data } = await api.get(`/notes/${id}/export`, {
    params: { format },
    responseType: "blob",
  });
  return data as Blob;
}

// ---------------------------------------------------------------- projects

export async function fetchProjects(params?: {
  status?: "active" | "archived" | "all";
  archived?: boolean | "all";
  department_id?: number;
  search?: string;
}): Promise<Project[]> {
  const { data } = await api.get<{ data: Project[] }>("/projects", { params });
  return data.data;
}

export async function fetchProject(id: number): Promise<ProjectDetail> {
  const { data } = await api.get<{ data: ProjectDetail }>(`/projects/${id}`);
  return data.data;
}

export async function fetchProjectOwners(departmentId?: number): Promise<ProjectOwnerOption[]> {
  const { data } = await api.get<{ data: ProjectOwnerOption[] }>("/projects/owners", {
    params: departmentId ? { department_id: departmentId } : undefined,
  });
  return data.data;
}

export async function createProject(payload: {
  name: string;
  description?: string | null;
  department_id: number;
  owner_id?: number;
  confidentiality_level?: Confidentiality;
}): Promise<Project> {
  const { data } = await api.post<{ data: Project }>("/projects", payload);
  return data.data;
}

export async function updateProject(
  id: number,
  payload: {
    name?: string;
    description?: string | null;
    department_id?: number;
    owner_id?: number;
    confidentiality_level?: Confidentiality;
  },
): Promise<Project> {
  const { data } = await api.put<{ data: Project }>(`/projects/${id}`, payload);
  return data.data;
}

export async function archiveProject(id: number, reason?: string): Promise<void> {
  await api.post(`/projects/${id}/archive`, reason ? { reason } : undefined);
}

export async function deleteProject(id: number): Promise<void> {
  await api.delete(`/projects/${id}`);
}

// ------------------------------------------------------------------- files

export type FileState = "checking" | "available" | "archived" | "trashed" | "purged";
export type FileCategory = "report" | "contract" | "guide" | "form" | "image" | "code" | "other";
export type PreviewClass = "preview" | "download" | "blocked";

export interface StoredFile {
  id: number;
  original_name: string;
  folder_path: string;
  department_id: number;
  department_name?: string;
  project_id: number | null;
  owner_id: number;
  owner_name?: string;
  confidentiality_level: Confidentiality;
  category: FileCategory;
  state: FileState;
  preview_class: PreviewClass;
  size: number;
  mime_type: string | null;
  extension: string;
  versions_count?: number;
  trashed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function fetchFiles(params: {
  folder_path?: string;
  department_id?: number;
  project_id?: number;
  state?: string;
  search?: string;
}): Promise<StoredFile[]> {
  const { data } = await api.get<{ data: StoredFile[] }>("/files", { params });
  return data.data;
}

export async function fetchFile(id: number): Promise<StoredFile> {
  const { data } = await api.get<{ data: StoredFile }>(`/files/${id}`);
  return data.data;
}

export async function uploadFile(
  file: File,
  meta: {
    department_id: number;
    folder_path?: string;
    project_id?: number | null;
    confidentiality_level?: Confidentiality;
    category?: FileCategory;
    conflict?: "replace" | "keep_both";
  },
  onProgress?: (percent: number) => void,
): Promise<StoredFile> {
  const form = new FormData();
  form.append("file", file);
  form.append("department_id", String(meta.department_id));
  if (meta.folder_path) form.append("folder_path", meta.folder_path);
  if (meta.project_id) form.append("project_id", String(meta.project_id));
  if (meta.confidentiality_level) form.append("confidentiality_level", meta.confidentiality_level);
  if (meta.category) form.append("category", meta.category);
  if (meta.conflict) form.append("conflict", meta.conflict);
  const { data } = await api.post<{ data: StoredFile }>("/files", form, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
  return data.data;
}

export async function downloadFile(id: number): Promise<Blob> {
  const { data } = await api.get(`/files/${id}/download`, { responseType: "blob" });
  return data as Blob;
}

export async function previewFile(id: number): Promise<Blob> {
  const { data } = await api.get(`/files/${id}/preview`, { responseType: "blob" });
  return data as Blob;
}

export async function trashFile(id: number): Promise<void> {
  await api.post(`/files/${id}/trash`);
}

export async function restoreFile(id: number): Promise<void> {
  await api.post(`/files/${id}/restore`);
}

export async function purgeFile(id: number): Promise<void> {
  await api.post(`/files/${id}/purge`);
}

export async function setFolderArchived(
  folderPath: string,
  departmentId: number,
  archive: boolean,
): Promise<number> {
  const { data } = await api.post<{ data: { files_affected: number } }>("/files/archive-folder", {
    folder_path: folderPath,
    department_id: departmentId,
    archive,
  });
  return data.data.files_affected;
}
