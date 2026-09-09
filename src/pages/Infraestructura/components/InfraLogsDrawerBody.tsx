import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getListarFuentesLogs } from "../../../api/logsClient";
import type { LogEnv, LogSourceTreeSlug } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import {
  LogsWorkspace,
} from "../../Logs/components/LogsWorkspace";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_LOGS_FILTERS,
  type LogsFiltersState,
  type LogsViewState,
} from "../../Logs/types/filters";
import type { TerminalIdentity } from "../../Logs/types/terminal";
import { logsStateToUrl } from "../../Logs/utils/paneState";

export interface ParsedLogsDrawerKey {
  env: LogEnv;
  slug: string;
  component: string | null;
}

const LOG_ENVS: readonly string[] = ["sandbox", "prod"];

/** Key del drawer: `logs:<env>:<slug>` o `logs:<env>:<slug>:<component>`.
 *
 *  **Fallback legacy** (#2387): las keys de 2 segmentos (`logs:<slug>`,
 *  `logs:<slug>:<comp>`) siguen resolviendo a `env="sandbox"` — así los
 *  bookmarks y los links viejos no se rompen. La desambiguación entre
 *  `logs:a:b` legacy (slug + componente) y nuevo (env + slug) se hace
 *  mirando si el primer segmento es un `LogEnv` conocido; ningún service ni
 *  frontend_project del catálogo se llama `sandbox` ni `prod`. */
export function parseLogsDrawerKey(
  drawerKey: string,
): ParsedLogsDrawerKey | null {
  if (!drawerKey.startsWith("logs:")) return null;
  const parts = drawerKey.slice("logs:".length).split(":").filter(Boolean);
  if (parts.length === 0) return null;
  if (LOG_ENVS.includes(parts[0])) {
    if (parts.length < 2) return null;
    return {
      env: parts[0] as LogEnv,
      slug: parts[1],
      component: parts.slice(2).join(":") || null,
    };
  }
  return {
    env: "sandbox",
    slug: parts[0],
    component: parts.slice(1).join(":") || null,
  };
}

/** Serializa la key canónica. Usar siempre esto en vez de interpolar a mano
 *  — el formato cambió una vez y los callers quedaron desincronizados. */
export function logsDrawerKey(
  env: LogEnv,
  slug: string,
  component?: string | null,
): string {
  return component
    ? `logs:${env}:${slug}:${component}`
    : `logs:${env}:${slug}`;
}

export interface InfraLogsDrawerBodyProps {
  slug: string;
  /** Entorno que mira el drawer. `sandbox` responde "qué está logueando lo
   *  que corre en el sandbox"; `prod` lo mismo para producción (el banner de
   *  Producción de la matriz BE tiene su propio botón).
   *
   *  Siembra el estado inicial; después manda la `LogsFilterBar` del pane. Si
   *  el caller puede cambiar de `env` con el drawer **abierto**, montarlo con
   *  `key={env}` para forzar el remount (no hay `useEffect` de sync). */
  env: LogEnv;
  /** Componente puntual cuando el key lo trae; `null` = todo el proyecto. */
  component: string | null;
  onChangeComponent: (component: string | null) => void;
}

/** Cuerpo del drawer `logs:` de `/infraestructura`. Responde "qué está
 *  logueando lo que corre ahora" en el `env` que le pasen — el eje entorno
 *  lo fija la key del drawer, no el componente.
 *
 *  No rendea chrome propio — el `InfraDetailDrawer` ya trae header y X. */
export function InfraLogsDrawerBody({
  slug, env, component, onChangeComponent,
}: InfraLogsDrawerBodyProps) {
  const navigate = useNavigate();

  const [filters, setFilters] = useState<LogsFiltersState>({
    ...EMPTY_LOGS_FILTERS,
    env,
    // El drawer mira "qué está logueando esto ahora": ventana corta y vivo.
    preset: "15m",
  });
  const [view, setView] = useState<LogsViewState>({
    ...DEFAULT_LOGS_VIEW,
    live: true,
  });

  // El env efectivo sale de los filtros vivos, no del prop: la `LogsFilterBar`
  // del pane embebido deja cambiar de entorno, y el catálogo de fuentes tiene
  // que seguir a lo que se está mirando (antes se fetcheaba siempre sandbox y
  // quedaba desalineado al cambiar). El prop sólo siembra el inicial.
  const activeEnv: LogEnv = filters.env === "prod" ? "prod" : "sandbox";

  // Misma key que la página `/logs` — TanStack dedupea el catálogo por env.
  const sourcesQuery = useQuery({
    queryKey: ["getListarFuentesLogs", activeEnv],
    queryFn: () => getListarFuentesLogs({ env: activeEnv }),
    staleTime: 60_000,
  });

  /** El slug puede estar bajo cualquier kind (`be`, `fe`, `unknown`): el
   *  catálogo lo deriva cruzando contra service/frontend_project y no es
   *  asunto del drawer adivinarlo. */
  const node = useMemo<LogSourceTreeSlug | null>(() => {
    const byKind = sourcesQuery.data?.tree?.[activeEnv];
    if (!byKind) return null;
    for (const kind of Object.keys(byKind)) {
      const found = byKind[kind]?.[slug];
      if (found) return found;
    }
    return null;
  }, [sourcesQuery.data, slug, activeEnv]);

  const selection = useMemo<string[]>(() => {
    if (!node) return [];
    if (!component) return [node.log_key_pattern];
    const comp = node.components.find((c) => c.component === component);
    return comp ? [comp.log_key] : [node.log_key_pattern];
  }, [node, component]);

  // El drawer fija las fuentes desde el slug (y el chip de componente), así
  // que el menú de contenedores del terminal muestra esa selección y el user
  // la puede ampliar sin salir del drawer. Un solo terminal fijo con id
  // literal `"a"`: no necesitamos generar IDs porque no hay reorden ni
  // agregar/quitar en el embed.
  const panes = useMemo<TerminalIdentity[]>(
    () => [
      {
        id: "a",
        name: "",
        minimized: false,
        filters: { ...filters, sources: selection },
      },
    ],
    [filters, selection],
  );

  /** Abre `/logs` reproduciendo exactamente lo que se está mirando en el
   *  drawer, como UN terminal. El estado de la página está partido en
   *  global + terminales, así que el drawer lo arma explícito en vez de
   *  serializar su `LogsFiltersState` plano. */
  const handleOpenFull = () => {
    const sp = logsStateToUrl({
      panes: [
        {
          id: "a",
          name: "",
          filters: { ...filters, sources: selection },
        },
      ],
      view: { ...DEFAULT_LOGS_VIEW, live: view.live },
    });
    navigate(`/logs?${sp.toString()}`);
  };

  if (sourcesQuery.isError) {
    return (
      <div className="p-4">
        <ApiErrorMessage error={sourcesQuery.error} />
      </div>
    );
  }

  if (!sourcesQuery.isLoading && !node) {
    return (
      <div className="p-4 space-y-2">
        <p className="text-sm text-default-500">
          Todavía no llegó ningún log de <code className="font-mono">{slug}</code>{" "}
          en {activeEnv === "prod" ? "producción" : "sandbox"}. El catálogo se
          llena solo desde la ingesta: un proyecto recién deployado aparece
          cuando alguien le pegue.
        </p>
        <button
          type="button"
          onClick={handleOpenFull}
          className="text-sm text-primary underline rounded outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Abrir la consola completa igual
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 p-4 gap-3">
      {node && node.components.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
          <ComponentChip
            label="Todos"
            isActive={component === null}
            onPress={() => onChangeComponent(null)}
          />
          {node.components.map((c) => (
            <ComponentChip
              key={c.log_key}
              label={c.component}
              isStale={c.stale}
              isActive={component === c.component}
              onPress={() => onChangeComponent(c.component)}
            />
          ))}
        </div>
      )}

      <div className="flex-1 min-h-0">
        <LogsWorkspace
          panes={panes}
          onPatchPane={(_id, p) =>
            setFilters((prev) => ({ ...prev, ...p }))
          }
          view={view}
          onPatchView={(p) => setView((prev) => ({ ...prev, ...p }))}
          variant="embedded"
          onOpenFullConsole={handleOpenFull}
        />
      </div>
    </div>
  );
}

interface ComponentChipProps {
  label: string;
  isActive: boolean;
  isStale?: boolean;
  onPress: () => void;
}

function ComponentChip({
  label, isActive, isStale = false, onPress,
}: ComponentChipProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={isActive}
      className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Chip
        size="sm"
        variant={isActive ? "solid" : "flat"}
        color={isActive ? "primary" : isStale ? "warning" : "default"}
      >
        {label}
      </Chip>
    </button>
  );
}
