import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppShell } from "@/components/layout/AppShell";
import { applyThemeToDocument, useAppStore } from "@/store/useAppStore";
import { LoginPage } from "@/pages/LoginPage";
import { ChatPage } from "@/pages/ChatPage";
import { StudentDashboardPage } from "@/pages/StudentDashboardPage";
import { StudentAcademicsPage } from "@/pages/StudentAcademicsPage";
import { StudentProfilePage } from "@/pages/StudentProfilePage";
import { FacultyDashboardPage } from "@/pages/FacultyDashboardPage";
import { HodDashboardPage } from "@/pages/HodDashboardPage";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";
import { EventsPage } from "@/pages/EventsPage";
import { GlobalSearchPage } from "@/pages/GlobalSearchPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { PlacementPage } from "@/pages/PlacementPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

function ProtectedRoutes() {
  const { user, theme, language } = useAppStore();

  useEffect(() => {
    applyThemeToDocument(theme);
    document.documentElement.lang = language;
  }, [theme, language]);

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<ChatPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/student" element={<StudentDashboardPage />} />
        <Route path="/academics" element={<StudentAcademicsPage />} />
        <Route path="/profile" element={<StudentProfilePage />} />
        <Route path="/faculty" element={<FacultyDashboardPage />} />
        <Route path="/hod" element={<HodDashboardPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/search" element={<GlobalSearchPage />} />
        <Route path="/placement" element={<PlacementPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <ProtectedRoutes />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
