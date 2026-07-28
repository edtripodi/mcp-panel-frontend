import { Avatar } from "@heroui/avatar";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import {
  BarChart3,
  Bug,
  ChevronDown,
  ClipboardList,
  GitBranch,
  KeyRound,
  Library,
  Lightbulb,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  ScrollText,
  Search,
  Server,
  Settings,
  Sparkles,
  StickyNote,
  Sun,
  Target,
  User,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { logout } from "../auth/session";
import {
  ChatPrefillProvider,
  useChatPrefill,
} from "../contexts/ChatPrefillContext";
import { useWorkspace, WorkspaceProvider } from "../contexts/WorkspaceContext";
import {
  useSidebarPendingCounts, type SidebarPendingCounts,
} from "./hooks/useSidebarPendingCounts";
import { useThemeMode } from "../lib/theme";
import { AppTooltip } from "./ChartTooltipCard";
import { ChatLauncher } from "./ChatLauncher";
import { ChatSidePanel } from "./ChatSidePanel";
import { SearchPalette } from "./SearchPalette";
import { ThemeSelector } from "./ThemeSelector";

type NavRequires = { adminOnly: true } | { capability: string };

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Si se omite: visible para cualquier dev con `canManage`. */
  requires?: NavRequires;
};

const NAV: NavItem[] = [
  {
    to: "/devs",
    label: "Desarrolladores",
    icon: User,
    requires: { capability: "manage_devs" },
  },
  {
    to: "/teams",
    label: "Equipos",
    icon: Users,
    requires: { capability: "manage_teams" },
  },
  {
    to: "/grants",
    label: "Permisos",
    icon: KeyRound,
    requires: { capability: "manage_grants" },
  },
  { to: "/plans", label: "Planes", icon: ClipboardList },
  { to: "/bugs", label: "Bugs", icon: Bug },
  {
    to: "/feature-requests",
    label: "Pedidos de features",
    icon: Lightbulb,
  },
  { to: "/pipeline", label: "Pipeline", icon: GitBranch },
  { to: "/directives", label: "Directivas", icon: Megaphone },
  { to: "/ideas", label: "Ideas", icon: Sparkles },
  { to: "/sprints", label: "Sprints", icon: Target },
  { to: "/notes", label: "Notas", icon: StickyNote },
  { to: "/catalog", label: "Catálogo", icon: Library },
  { to: "/infraestructura", label: "Infraestructura", icon: Server },
  { to: "/logs", label: "Logs", icon: ScrollText },
  { to: "/chat", label: "Chat IA", icon: MessageSquare },
  {
    to: "/audit",
    label: "Auditoría",
    icon: Search,
    requires: { adminOnly: true },
  },
  { to: "/metrics", label: "Métricas", icon: BarChart3 },
  {
    to: "/config",
    label: "Configuración",
    icon: Settings,
    requires: { capability: "manage_teams" },
  },
];

/** Debe matchear la duración del `transition-[width]` del wrapper del chat.
 *  Cuando el usuario cierra, mantenemos `ChatSidePanel` montado hasta que el
 *  ancho termine de animarse a 0 — de lo contrario el contenido desaparece
 *  instantáneamente y sólo veríamos el wrapper vacío colapsar. */
const CHAT_ANIM_MS = 300;

/** Mapea el path del NavLink a su count del hook `useSidebarPendingCounts`.
 *  Devuelve `undefined` cuando el path no tiene tracking asignado (no rendea
 *  dot). Los paths que sí trackean son las 4 secciones de plans. */
function pendingByPath(
  to: string,
  counts: SidebarPendingCounts,
): number | undefined {
  switch (to) {
    case "/plans": return counts.plans;
    case "/bugs": return counts.bugs;
    case "/feature-requests": return counts.featureRequests;
    case "/directives": return counts.directives;
    case "/pipeline": return counts.pipeline;
    default: return undefined;
  }
}

export function Layout() {
  return (
    <WorkspaceProvider>
      <ChatPrefillProvider>
        <LayoutInner />
      </ChatPrefillProvider>
    </WorkspaceProvider>
  );
}

function LayoutInner() {
  const { me, isAdmin, has } = useWorkspace();
  const { theme, toggle } = useThemeMode();
  const {
    isChatOpen, setChatOpen, toggleChat, clearJobContext,
  } = useChatPrefill();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [renderChat, setRenderChat] = useState(false);
  const navigate = useNavigate();

  const visibleNav = NAV.filter((n) => {
    if (!n.requires) return true;
    if ("adminOnly" in n.requires) return isAdmin;
    return has(n.requires.capability);
  });

  // Counts para dots del sidebar. 4 queries `summary_by_scope` con
  // `awaiting_human=true` (una por kind bucket) — cache 60s + dedup por
  // TanStack. Punto rojo cuando hay pendiente para ese kind. Client-side
  // hasta que cierre FR #1876 (aggregate cross-kind BE).
  const sidebarPending = useSidebarPendingCounts();

  // Mantener montado el panel de chat mientras el wrapper se anima a w-0.
  // Si el user reabre antes que termine el timeout, cancelamos el desmontaje.
  // También limpiamos la card de contexto del job cuando termina el cierre —
  // así abrir el chat de nuevo por Cmd+I o el FAB no arrastra el contexto de
  // una sesión de "contestar" ya cerrada.
  useEffect(() => {
    if (isChatOpen) {
      setRenderChat(true);
      return;
    }
    const t = window.setTimeout(() => {
      setRenderChat(false);
      clearJobContext();
    }, CHAT_ANIM_MS + 20);
    return () => window.clearTimeout(t);
  }, [isChatOpen, clearJobContext]);

  // Cmd/Ctrl+G abre el palette desde cualquier página. El listener vive a
  // nivel Layout (montado mientras el panel está autenticado). Capturamos
  // en fase capture + preventDefault + stopPropagation para suprimir
  // "Find Next" del navegador antes que tome control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "g" || e.key === "G")) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  // ESC del panel de chat vive dentro de `ChatSidePanel` (context-aware:
  // thread → volver al listado; list → cerrar el panel). Ver §Fase 3 del
  // plan #1870.

  const shortcutHint =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘G"
      : "Ctrl+G";

  return (
    <div className="relative flex h-screen bg-background text-foreground">
      {/* Placeholder — reserva el ancho del rail en el flex flow. El aside real
          es absolute y se expande al hover sin empujar el contenido. */}
      <div className="w-16 shrink-0" />

      {/* Sidebar hover-expandible.
          - `group` + `hover:w-60`: al hover se expande de 64px a 240px.
          - `overflow-hidden`: recorta los labels cuando está colapsado.
          - Las labels (`opacity-0 group-hover:opacity-100`) se retrasan
            para aparecer una vez la animación de ancho arrancó, y se
            desvanecen rápido al salir el hover. */}
      <aside className="group absolute left-0 top-0 bottom-0 z-30 w-16 hover:w-60 transition-[width] duration-200 delay-100 hover:delay-0 ease-out bg-content1 border-r border-divider hover:shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-center gap-2.5 px-3 py-4 shrink-0">
          <Link to="/home" aria-label="Inicio" className="shrink-0">
            {/* `BASE_URL` y no "/edt-logo.svg": Vite reescribe las rutas
                absolutas de index.html según `base`, pero NO los strings del
                TSX — con base "/mcp-panel-frontend/" un "/…" da 404 en Pages. */}
            <img
              src={`${import.meta.env.BASE_URL}edt-logo.svg`}
              alt=""
              className="h-11 w-11 dark:brightness-0 dark:invert"
            />
          </Link>
          <div className="min-w-0 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150">
            <h1 className="text-lg font-bold leading-tight">EDT</h1>
            <p className="text-xs text-default-500 leading-tight">
              Internal managment
            </p>
          </div>
        </div>
        <Divider />
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="mx-2 mt-2 flex items-center gap-3 pl-3.5 group-hover:pl-2.5 pr-2.5 py-1.5 rounded-md text-default-500 hover:text-foreground hover:bg-default-100 transition-all duration-150"
          aria-label={`Buscar catálogo (${shortcutHint})`}
        >
          <Search className="shrink-0 w-[18px] h-[18px] group-hover:w-3.5 group-hover:h-3.5 transition-[width,height] duration-150" />
          <span className="flex-1 min-w-0 text-left text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150">
            Buscar catálogo
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-divider bg-default-50 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150">
            {shortcutHint}
          </kbd>
        </button>
        <nav className="flex-1 p-2 space-y-1 overflow-y-auto overflow-x-hidden">
          {visibleNav.map((n) => {
            const Icon = n.icon;
            const pending = pendingByPath(n.to, sidebarPending);
            return (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 pl-3.5 group-hover:pl-3 pr-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                    isActive
                      ? "bg-primary-100 text-primary font-medium"
                      : "text-default-600 hover:bg-default-100"
                  }`
                }
              >
                <span className="relative shrink-0 inline-flex items-center justify-center">
                  <Icon className="shrink-0 w-5 h-5 group-hover:w-4 group-hover:h-4 transition-[width,height] duration-150" />
                  {pending != null && pending > 0 && (
                    <span
                      aria-label={`${pending} pendiente${pending === 1 ? "" : "s"}`}
                      title={`${pending} pendiente${pending === 1 ? "" : "s"} de respuesta / decisión`}
                      className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-danger ring-2 ring-content1"
                    />
                  )}
                </span>
                <span className="whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150">
                  {n.label}
                </span>
              </NavLink>
            );
          })}
        </nav>
        <Divider />
        <div className="p-2 flex items-center gap-2">
          <Popover
            placement="top-start"
            isOpen={userMenuOpen}
            onOpenChange={setUserMenuOpen}
          >
            <PopoverTrigger>
              <button
                type="button"
                aria-label="Abrir menú de usuario"
                className="flex-1 min-w-0 flex items-center gap-2 rounded-lg px-1.5 py-1.5 hover:bg-default-100 transition text-left"
              >
                <Avatar name={me.name} size="sm" className="shrink-0" />
                <div className="flex-1 min-w-0 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150">
                  <p className="text-sm font-medium truncate">{me.name}</p>
                  <p className="text-xs text-default-500 truncate">
                    {me.email}
                  </p>
                </div>
                {isAdmin && (
                  <Chip
                    size="sm"
                    color="warning"
                    variant="flat"
                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150"
                  >
                    admin
                  </Chip>
                )}
                <ChevronDown
                  size={14}
                  className="text-default-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150"
                />
              </button>
            </PopoverTrigger>
            <PopoverContent className="p-1 w-64">
              <div className="flex flex-col w-full">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate("/profile");
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-foreground hover:bg-default-100 transition text-left"
                >
                  <UserCircle size={16} />
                  Mi perfil
                </button>
                <div className="my-1 border-t border-divider" />
                <ThemeSelector />
                <div className="my-1 border-t border-divider" />
                <button
                  type="button"
                  onClick={() => logout()}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-danger hover:bg-danger-50 transition text-left"
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </div>
            </PopoverContent>
          </Popover>
          <AppTooltip
            variant="action"
            title={`Cambiar a modo ${theme === "dark" ? "claro" : "oscuro"}`}
          >
            <Button
              isIconOnly
              size="sm"
              variant="light"
              onPress={toggle}
              aria-label="toggle theme"
              className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 group-hover:delay-150"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </Button>
          </AppTooltip>
        </div>
      </aside>

      {/* Body: main + panel de chat dockeado a la derecha. El wrapper del chat
          anima su ancho de 0 → 380px (open) y de 380 → 0 (close). El contenido
          interior es `w-[380px]` fijo dentro de `flex justify-end`, así el borde
          derecho queda anclado al borde derecho del viewport y a medida que
          el wrapper crece el panel se revela deslizándose de derecha a izquierda. */}
      <div className="flex-1 flex min-w-0">
        <main className="flex-1 min-w-0 overflow-hidden bg-background">
          <Outlet />
        </main>
        <aside
          className={`shrink-0 overflow-hidden flex justify-end transition-[width] duration-300 ease-out ${
            isChatOpen
              ? "w-[380px] border-l border-divider"
              : "w-0 border-l-0"
          }`}
          aria-hidden={!isChatOpen}
        >
          {renderChat && (
            <div className="w-[380px] shrink-0 h-full">
              <ChatSidePanel onClose={() => setChatOpen(false)} />
            </div>
          )}
        </aside>
      </div>

      <SearchPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
      <ChatLauncher isOpen={isChatOpen} onToggle={toggleChat} />
    </div>
  );
}
