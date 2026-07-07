import { Avatar } from "@heroui/avatar";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Popover, PopoverContent, PopoverTrigger } from "@heroui/popover";
import { Tooltip } from "@heroui/tooltip";
import {
  BarChart3,
  Bug,
  ChevronDown,
  ClipboardList,
  KeyRound,
  Library,
  Lightbulb,
  LogOut,
  Megaphone,
  MessageSquare,
  Moon,
  Search,
  Server,
  Settings,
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
import { clearTokens, redirectToLogin } from "../auth/authClient";
import { useWorkspace, WorkspaceProvider } from "../contexts/WorkspaceContext";
import { useThemeMode } from "../lib/theme";
import { ChatLauncher } from "./ChatLauncher";
import { SearchPalette } from "./SearchPalette";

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
  { to: "/directives", label: "Directivas", icon: Megaphone },
  { to: "/sprints", label: "Sprints", icon: Target },
  { to: "/notes", label: "Notas", icon: StickyNote },
  { to: "/catalog", label: "Catálogo", icon: Library },
  { to: "/sandbox", label: "Sandbox", icon: Server },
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

export function Layout() {
  return (
    <WorkspaceProvider>
      <LayoutInner />
    </WorkspaceProvider>
  );
}

function LayoutInner() {
  const { me, isAdmin, has } = useWorkspace();
  const { theme, toggle } = useThemeMode();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();

  const visibleNav = NAV.filter((n) => {
    if (!n.requires) return true;
    if ("adminOnly" in n.requires) return isAdmin;
    return has(n.requires.capability);
  });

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

  const shortcutHint =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘G"
      : "Ctrl+G";

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="w-60 bg-content1 border-r border-divider flex flex-col">
        <div className="px-4 py-4">
          <Link to="/devs" className="flex items-center gap-2.5">
            <img
              src="/isulabs.svg"
              alt=""
              className="h-9 w-9 shrink-0 dark:brightness-0 dark:invert"
            />
            <div>
              <h1 className="text-lg font-bold leading-tight">IsuLabs </h1>
              <p className="text-xs text-default-500 leading-tight">
                Internal managment
              </p>
            </div>
          </Link>
        </div>
        <Divider />
        <div className="px-4 pt-2 flex items-center justify-between gap-2 text-default-500">
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Search size={12} />
            Buscar catálogo
          </span>
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-divider bg-default-50">
            {shortcutHint}
          </kbd>
        </div>
        <nav className="flex-1 p-2 space-y-1 overflow-auto">
          {visibleNav.map((n) => {
            const Icon = n.icon;
            return (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                    isActive
                      ? "bg-primary-100 text-primary font-medium"
                      : "text-default-600 hover:bg-default-100"
                  }`
                }
              >
                <Icon size={16} />
                {n.label}
              </NavLink>
            );
          })}
        </nav>
        <Divider />
        <div className="px-2 py-2 flex items-center gap-2">
          <Popover
            placement="top-start"
            isOpen={userMenuOpen}
            onOpenChange={setUserMenuOpen}
          >
            <PopoverTrigger>
              <button
                type="button"
                aria-label="Abrir menú de usuario"
                className="flex-1 min-w-0 flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-default-100 transition text-left"
              >
                <Avatar name={me.name} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{me.name}</p>
                  <p className="text-xs text-default-500 truncate">{me.email}</p>
                </div>
                {isAdmin && (
                  <Chip size="sm" color="warning" variant="flat">
                    admin
                  </Chip>
                )}
                <ChevronDown
                  size={14}
                  className="text-default-400 shrink-0"
                />
              </button>
            </PopoverTrigger>
            <PopoverContent className="p-1 w-56">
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
                <button
                  type="button"
                  onClick={() => {
                    clearTokens();
                    redirectToLogin(false);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-danger hover:bg-danger-50 transition text-left"
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              </div>
            </PopoverContent>
          </Popover>
          <Tooltip
            content={`Cambiar a modo ${theme === "dark" ? "claro" : "oscuro"}`}
          >
            <Button
              isIconOnly
              size="sm"
              variant="light"
              onPress={toggle}
              aria-label="toggle theme"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </Button>
          </Tooltip>
        </div>
      </aside>
      <main className="flex-1 overflow-hidden bg-background">
        <Outlet />
      </main>
      <SearchPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
      <ChatLauncher />
    </div>
  );
}
