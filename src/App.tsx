import { HeroUIProvider } from "@heroui/system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@react-aria/i18n";
import { SnackbarProvider } from "notistack";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useHref,
  useNavigate,
} from "react-router-dom";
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
import { HomePage } from "./pages/Home/HomePage";
import { IdeasPage } from "./pages/Ideas/IdeasPage";
import { InfraestructuraPage } from "./pages/Infraestructura/InfraestructuraPage";
import { MetricsPage } from "./pages/Metrics/MetricsPage";
import { NotesPage } from "./pages/Notes/NotesPage";
import { PipelinePage } from "./pages/Pipeline/PipelinePage";
import { PlansPage } from "./pages/Plans/PlansPage";
import { ProfilePage } from "./pages/Profile/ProfilePage";
import { SprintsPage } from "./pages/Sprints/SprintsPage";
import { TeamsPage } from "./pages/Teams/TeamsPage";
import { ThemeProvider } from "./lib/theme";

const qc = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

// AppInner corre DENTRO de <BrowserRouter> para que useNavigate + useHref
// resuelvan. Se lo pasamos a HeroUIProvider (`navigate={navigate}`) —
// necesario para que Autocomplete/Dropdown/Link de HeroUI usen el router
// en vez de `window.location`, que reinicia LoginProvider y dispara loops
// SSO. Mismo patrón que `@core/context/provider.tsx` en MiSoderia.
function AppInner() {
  const navigate = useNavigate();
  return (
    <HeroUIProvider navigate={navigate} useHref={useHref}>
      <SnackbarProvider>
        <I18nProvider locale="es-AR">
          <ThemeProvider>
            <RequireAuth>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Navigate to="/home" replace />} />
                  <Route path="/home" element={<HomePage />} />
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
                  <Route path="/ideas" element={<IdeasPage />} />
                  <Route path="/pipeline" element={<PipelinePage />} />
                  <Route path="/sprints" element={<SprintsPage />} />
                  <Route path="/notes" element={<NotesPage />} />
                  <Route path="/catalog" element={<CatalogPage />} />
                  <Route
                    path="/infraestructura"
                    element={<InfraestructuraPage />}
                  />
                  <Route
                    path="/sandbox"
                    element={
                      <Navigate
                        to="/infraestructura?env=sandbox&stack=be"
                        replace
                      />
                    }
                  />
                  <Route
                    path="/deployments"
                    element={
                      <Navigate
                        to="/infraestructura?env=prod&stack=fe"
                        replace
                      />
                    }
                  />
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
          </ThemeProvider>
        </I18nProvider>
      </SnackbarProvider>
    </HeroUIProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <QueryClientProvider client={qc}>
        <LoginProvider>
          <AppInner />
        </LoginProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
}
