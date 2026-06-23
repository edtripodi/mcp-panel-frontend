import { Avatar } from "@heroui/avatar";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import { Spinner } from "@heroui/spinner";
import { Tooltip } from "@heroui/tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  ClipboardList,
  KeyRound,
  Moon,
  ScrollText,
  StickyNote,
  Sun,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { mcp } from "../api/managementClient";
import { clearTokens, redirectToLogin } from "../auth/authClient";
import { useThemeMode } from "../lib/theme";

interface MeResponse {
  dev: {
    id: number;
    name: string;
    email: string;
    is_admin: boolean;
    is_enabled: boolean;
    auth_provider: string;
  };
  is_admin: boolean;
  can_manage: boolean;
  global_capabilities: string[];
  memberships_count: number;
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { to: "/devs", label: "Devs", icon: User },
  { to: "/teams", label: "Teams", icon: Users, adminOnly: true },
  { to: "/grants", label: "Grants", icon: KeyRound },
  { to: "/plans", label: "Plans", icon: ClipboardList },
  { to: "/notes", label: "Notes", icon: StickyNote },
  { to: "/audit", label: "Audit", icon: ScrollText },
  { to: "/metrics", label: "Metrics", icon: BarChart3 },
];

export function Layout() {
  // Regla 5: useQuery dentro del componente, no en hook custom.
  const { data: me, isLoading } = useQuery({
    queryKey: ["getWhoami"],
    queryFn: async () => (await mcp.get<MeResponse>("/api/management/me")).data,
    staleTime: 5 * 60 * 1000,
  });
  const { theme, toggle } = useThemeMode();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <Spinner size="sm" label="Cargando perfil…" />
      </div>
    );
  }

  // Si el dev no tiene capabilities de management, mostramos pantalla
  // "no tenés permisos" en vez de la UI completa.
  if (me && !me.can_manage) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 max-w-lg mx-auto px-6 text-center bg-background">
        <Avatar
          name={me.dev?.name ?? "?"}
          className="bg-primary text-white"
          size="lg"
        />
        <h1 className="text-2xl font-semibold text-foreground">
          Hola, {me.dev?.name ?? "—"}
        </h1>
        <p className="text-default-500">
          Tu cuenta está autenticada pero no tiene permisos para
          administrar el MCP. Si necesitás acceso, contactá a un admin.
        </p>
        <Chip size="sm" color="default" variant="flat">
          {me.dev?.email ?? "—"} · {me.dev?.auth_provider ?? "—"}
        </Chip>
        <Button
          size="sm"
          variant="bordered"
          onPress={() => { clearTokens(); redirectToLogin(false); }}
        >
          Cerrar sesión
        </Button>
      </div>
    );
  }

  const visibleNav = (me?.is_admin ? NAV : NAV.filter((n) => !n.adminOnly))
    .filter(Boolean);

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="w-60 bg-content1 border-r border-divider flex flex-col">
        <div className="px-4 py-4">
          <Link to="/devs" className="block">
            <h1 className="text-lg font-bold">MCP Admin</h1>
            <p className="text-xs text-default-500">Context Server</p>
          </Link>
        </div>
        <Divider />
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
        {me?.dev && (
          <div className="px-3 py-3 flex items-center gap-2">
            <Avatar name={me.dev.name} size="sm" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{me.dev.name}</p>
              <p className="text-xs text-default-500 truncate">
                {me.dev.email}
              </p>
            </div>
            {me.is_admin && (
              <Chip size="sm" color="warning" variant="flat">admin</Chip>
            )}
          </div>
        )}
        <div className="px-2 pb-2 flex gap-2">
          <Tooltip content={`Cambiar a modo ${theme === "dark" ? "claro" : "oscuro"}`}>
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
          <Button
            size="sm"
            variant="light"
            className="flex-1 justify-start"
            onPress={() => { clearTokens(); redirectToLogin(false); }}
          >
            Logout
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-hidden bg-background">
        <Outlet />
      </main>
    </div>
  );
}
