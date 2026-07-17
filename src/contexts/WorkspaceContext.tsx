import { Avatar } from "@heroui/avatar";
import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { mcp } from "../api/managementClient";
import type { MeResponse, WorkspaceResponse } from "../api/types";
import { logout } from "@core/utils/utilsAuth";

const STALE_MS = 5 * 60 * 1000;

export type ScopeRef =
  | { type: "global" }
  | { type: "service"; id: string }
  | { type: "frontend_project"; id: string };

export interface WorkspaceContextValue {
  /** Dev row del caller (name/email/auth_provider/is_admin/is_enabled). */
  me: MeResponse["dev"];
  /** Payload completo de /me/workspace (teams, services, sprints, etc.). */
  workspace: WorkspaceResponse;
  isAdmin: boolean;
  /** Heurística de "renderizar UI completa del panel". */
  canManage: boolean;
  /** Chequeo de capability con scope opcional. Sin scope = global.
   *  Admin (sentinel) → siempre true. */
  has: (capability: string, scope?: ScopeRef) => boolean;
}

const Ctx = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const v = useContext(Ctx);
  if (!v) {
    throw new Error("useWorkspace debe usarse dentro de <WorkspaceProvider>");
  }
  return v;
}

/** Provider único de identidad + permisos del caller.
 *
 *  Hace 2 requests en paralelo: `/me` (dev row completo con name/email/
 *  auth_provider — necesario para sidebar y pantalla 'sin permisos') y
 *  `/me/workspace` (effective_capabilities por scope + teams + sprints).
 *  Idealmente sería 1 sola, pero el endpoint workspace hoy expone solo
 *  `{id, is_admin}` del dev. Las dos quedan cacheadas con staleTime 5min
 *  (matchea `ttl_seconds=300` del backend).
 *
 *  Bloquea el render hasta tener ambas. Si el dev no tiene `canManage`,
 *  renderiza la pantalla 'sin permisos' en lugar de los children. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const meQuery = useQuery({
    queryKey: ["getWhoami"],
    queryFn: async () => (await mcp.get<MeResponse>("/api/management/me")).data,
    staleTime: STALE_MS,
  });
  const wsQuery = useQuery({
    queryKey: ["getWorkspace"],
    queryFn: async () => (
      await mcp.get<WorkspaceResponse>("/api/management/me/workspace")
    ).data,
    staleTime: STALE_MS,
  });

  const me = meQuery.data;
  const ws = wsQuery.data;

  const value = useMemo<WorkspaceContextValue | null>(() => {
    if (!me || !ws) return null;
    const isAdmin = ws.me.is_admin;
    const has = (cap: string, scope?: ScopeRef): boolean => {
      if (isAdmin) return true;
      const globalCaps = ws.effective_capabilities["global:*"];
      if (Array.isArray(globalCaps) && globalCaps.includes(cap)) return true;
      if (!scope || scope.type === "global") return false;
      const caps = ws.effective_capabilities[`${scope.type}:${scope.id}`];
      return Array.isArray(caps) && caps.includes(cap);
    };
    const canManage = isAdmin
      || has("manage_devs")
      || has("manage_teams")
      || has("manage_grants");
    return { me: me.dev, workspace: ws, isAdmin, canManage, has };
  }, [me, ws]);

  if (meQuery.isLoading || wsQuery.isLoading || !value) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <Spinner size="sm" label="Cargando perfil…" />
      </div>
    );
  }

  if (!value.canManage) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 max-w-lg mx-auto px-6 text-center bg-background">
        <Avatar
          name={value.me.name ?? "?"}
          className="bg-primary text-white"
          size="lg"
        />
        <h1 className="text-2xl font-semibold text-foreground">
          Hola, {value.me.name ?? "—"}
        </h1>
        <p className="text-default-500">
          Tu cuenta está autenticada pero no tiene permisos para
          administrar el MCP. Si necesitás acceso, contactá a un admin.
        </p>
        <Chip size="sm" color="default" variant="flat">
          {value.me.email ?? "—"} · {value.me.auth_provider ?? "—"}
        </Chip>
        <Button
          size="sm"
          variant="bordered"
          onPress={() => logout()}
        >
          Cerrar sesión
        </Button>
      </div>
    );
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
