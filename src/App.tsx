import { HeroUIProvider } from "@heroui/system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@react-aria/i18n";
import { SnackbarProvider } from "notistack";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useHref,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { LoginProvider } from "./auth/LoginProvider";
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
import { LogsPage } from "./pages/Logs/LogsPage";
import { MetricsPage } from "./pages/Metrics/MetricsPage";
import { NotesPage } from "./pages/Notes/NotesPage";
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

// AppInner corre DENTRO de <HashRouter> para que useNavigate + useHref
// resuelvan. Se lo pasamos a HeroUIProvider (`navigate={navigate}`) —
// necesario para que Autocomplete/Dropdown/Link de HeroUI usen el router en
// vez de `window.location`, que remontaría la app entera y perdería el estado
// en memoria del mock.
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
                  <Route path="/pipeline" element={<PipelineRedirect />} />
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
                      <Navigate to="/infraestructura?stack=be" replace />
                    }
                  />
                  <Route
                    path="/deployments"
                    element={
                      <Navigate to="/infraestructura?stack=fe" replace />
                    }
                  />
                  <Route path="/logs" element={<LogsPage />} />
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

/** `/pipeline` se disolvió en una tab de `/feature-requests`. El redirect
 *  **arrastra el querystring** en vez de usar un `<Navigate to="...">` con
 *  destino fijo: los callers históricos entran como `/pipeline?id=<planId>`
 *  para saltar al job de un plan, y un destino fijo se comería ese `id`
 *  dejando al usuario en la bandeja sin explicación. */
function PipelineRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("tab", "pipeline");
  return <Navigate to={`/feature-requests?${params.toString()}`} replace />;
}

// HashRouter, no BrowserRouter. El panel se publica en GitHub Pages, que sirve
// archivos estáticos sin fallback SPA: con history API, entrar directo a
// /plans o recargar ahí devuelve el 404 de Pages en vez del index.html. El
// hash mantiene toda la navegación del lado del cliente sin tocar el server.
//
// Los query params de las vistas (?stack=be, ?group=team, ?view=tiempo) siguen
// funcionando igual — react-router los parsea después del hash — así que
// `useSearchParams` y el patrón `setSp` funcional de los filtros no cambian.
export function App() {
  return (
    <HashRouter>
      <QueryClientProvider client={qc}>
        <LoginProvider>
          <AppInner />
        </LoginProvider>
      </QueryClientProvider>
    </HashRouter>
  );
}
