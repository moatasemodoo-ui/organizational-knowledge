import AppLayout from "@/components/layout/app-layout";
import {
  FilesPage,
  HandoverPage,
  HomePage,
  MyTasksPage,
  NotesPage,
  OverviewPage,
  ReviewPage,
  SearchPage,
  SettingsPage,
} from "@/pages/app";
import { BlankPage, Error404Page } from "@/pages/main/pages";
import "flatpickr/dist/flatpickr.css";
import { Route, Routes } from "react-router";

/**
 * Phase 0 routes: the 9 app pages (Arabic-first placeholders) plus the
 * Blank page, kept reachable directly at /blank as a layout reference.
 * No auth routes yet — Phase 1 adds login.
 */
export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="/my-tasks" element={<MyTasksPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/files" element={<FilesPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/handover" element={<HandoverPage />} />
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/blank" element={<BlankPage />} />
      </Route>

      {/* Full-width / Error / Status Pages */}
      <Route path="/error-404" element={<Error404Page />} />

      {/* Fallback Route */}
      <Route path="*" element={<Error404Page />} />
    </Routes>
  );
}
