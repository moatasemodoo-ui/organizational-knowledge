import AppLayout from "@/components/layout/app-layout";
import { useAuth } from "@/contexts/auth-context";
import {
  FilesPage,
  HandoverPage,
  HomePage,
  MyTasksPage,
  NotesPage,
  NotificationsPage,
  OverviewPage,
  ProjectsPage,
  ReviewPage,
  SearchPage,
  SettingsPage,
} from "@/pages/app";
import AuditPage from "@/pages/app/admin/audit";
import DepartmentsPage from "@/pages/app/admin/departments";
import TemplatesPage from "@/pages/app/admin/templates";
import DocumentDetailPage from "@/pages/app/document-detail";
import DocumentsPage from "@/pages/app/documents";
import GraphPage from "@/pages/app/graph";
import NoteEditorPage, { NoteCreatePage } from "@/pages/app/note-editor";
import ResetRequestsPage from "@/pages/app/admin/reset-requests";
import UsersPage from "@/pages/app/admin/users";
import ForbiddenPage from "@/pages/app/forbidden";
import ChangePasswordPage from "@/pages/auth/change-password";
import LoginPage from "@/pages/auth/login";
import { BlankPage, Error404Page } from "@/pages/main/pages";
import type { Role } from "@/services/auth";
import "flatpickr/dist/flatpickr.css";
import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";

/**
 * Phase 1 routes: login + forced password change are public; everything
 * else needs a token, and a user still on a temporary password sees
 * only the change-password screen. Admin pages check the role.
 */
function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return null;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function RequireFreshPassword({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.must_change_password) {
    return <Navigate to="/change-password" replace />;
  }
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/change-password"
        element={
          <RequireAuth>
            <ChangePasswordPage />
          </RequireAuth>
        }
      />

      <Route
        element={
          <RequireAuth>
            <RequireFreshPassword>
              <AppLayout />
            </RequireFreshPassword>
          </RequireAuth>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="/my-tasks" element={<MyTasksPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/notes/new" element={<NoteCreatePage />} />
        <Route path="/notes/:id" element={<NoteEditorPage />} />
        <Route path="/admin/templates" element={<TemplatesPage />} />
        <Route path="/files" element={<FilesPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/graph" element={<GraphPage />} />
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="/documents/:id" element={<DocumentDetailPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:id" element={<ProjectsPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route
          path="/handover"
          element={
            <RequireRole roles={["system_administrator", "knowledge_manager"]}>
              <HandoverPage />
            </RequireRole>
          }
        />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route
          path="/overview"
          element={
            <RequireRole roles={["system_administrator", "knowledge_manager"]}>
              <OverviewPage />
            </RequireRole>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireRole roles={["system_administrator"]}>
              <SettingsPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/audit"
          element={
            <RequireRole roles={["system_administrator", "knowledge_manager"]}>
              <AuditPage />
            </RequireRole>
          }
        />
        <Route path="/blank" element={<BlankPage />} />
        <Route
          path="/admin/users"
          element={
            <RequireRole roles={["system_administrator"]}>
              <UsersPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <RequireRole roles={["system_administrator", "knowledge_manager"]}>
              <DepartmentsPage />
            </RequireRole>
          }
        />
        <Route
          path="/admin/reset-requests"
          element={
            <RequireRole roles={["system_administrator"]}>
              <ResetRequestsPage />
            </RequireRole>
          }
        />
      </Route>

      {/* Full-width / Error / Status Pages */}
      <Route path="/error-404" element={<Error404Page />} />

      {/* Fallback Route */}
      <Route path="*" element={<Error404Page />} />
    </Routes>
  );
}
