import { HeroUIProvider } from "@heroui/system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoginProvider } from "@auth/context/LoginProvider";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { AuditPage } from "./pages/Audit/AuditPage";
import { BugsPage } from "./pages/Bugs/BugsPage";
import { CatalogPage } from "./pages/Catalog/CatalogPage";
import { ChatPage } from "./pages/Chat/ChatPage";
import { ConfigPage } from "./pages/Config/ConfigPage";
import { DevsPage } from "./pages/Devs/DevsPage";
import { DirectivesPage } from "./pages/Directives/DirectivesPage";
import { FeatureRequestsPage } from "./pages/FeatureRequests/FeatureRequestsPage";
import { GrantsPage } from "./pages/Grants/GrantsPage";
import { MetricsPage } from "./pages/Metrics/MetricsPage";
import { NotesPage } from "./pages/Notes/NotesPage";
import { PipelinePage } from "./pages/Pipeline/PipelinePage";
import { PlansPage } from "./pages/Plans/PlansPage";
import { ProfilePage } from "./pages/Profile/ProfilePage";
import { SandboxPage } from "./pages/Sandbox/SandboxPage";
import { SprintsPage } from "./pages/Sprints/SprintsPage";
import { TeamsPage } from "./pages/Teams/TeamsPage";
import { ThemeProvider } from "./lib/theme";

const qc = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

export function App() {
  return (
    <ThemeProvider>
      <HeroUIProvider>
        <QueryClientProvider client={qc}>
          <BrowserRouter>
            <LoginProvider>
              <RequireAuth>
                <Routes>
                  <Route element={<Layout />}>
                    <Route index element={<Navigate to="/devs" replace />} />
                    <Route path="/devs" element={<DevsPage />} />
                    <Route path="/teams" element={<TeamsPage />} />
                    <Route path="/grants" element={<GrantsPage />} />
                    <Route path="/plans" element={<PlansPage />} />
                    <Route path="/bugs" element={<BugsPage />} />
                    <Route
                      path="/feature-requests"
                      element={<FeatureRequestsPage />}
                    />
                    <Route path="/directives" element={<DirectivesPage />} />
                    <Route path="/pipeline" element={<PipelinePage />} />
                    <Route path="/sprints" element={<SprintsPage />} />
                    <Route path="/notes" element={<NotesPage />} />
                    <Route path="/catalog" element={<CatalogPage />} />
                    <Route path="/sandbox" element={<SandboxPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/audit" element={<AuditPage />} />
                    <Route path="/metrics" element={<MetricsPage />} />
                    <Route
                      path="/time"
                      element={<Navigate to="/profile?view=tiempo" replace />}
                    />
                    <Route path="/config" element={<ConfigPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                  </Route>
                </Routes>
              </RequireAuth>
            </LoginProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </HeroUIProvider>
    </ThemeProvider>
  );
}
