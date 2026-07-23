import { Chip } from "@heroui/chip";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getListarFuentesLogs } from "../../../api/logsClient";
import type { LogSourceTreeSlug } from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import {
  LogsWorkspace, type LogsPaneState,
} from "../../Logs/components/LogsWorkspace";
import {
  DEFAULT_LOGS_VIEW,
  EMPTY_LOGS_FILTERS,
  type LogsFiltersState,
  type LogsViewState,
} from "../../Logs/types/filters";
import { logsStateToUrl } from "../../Logs/utils/paneState";

/** Key del drawer: `logs:<slug>` o `logs:<slug>:<component>`. */
export function parseLogsDrawerKey(
  drawerKey: string,
): { slug: string; component: string | null } | null {
  if (!drawerKey.startsWith("logs:")) return null;
  const rest = drawerKey.slice("logs:".length);
  if (!rest) return null;
  const sep = rest.indexOf(":");
  if (sep < 0) return { slug: rest, component: null };
  return { slug: rest.slice(0, sep), component: rest.slice(sep + 1) || null };
}

export interface InfraLogsDrawerBodyProps {
  slug: string;
  /** Componente puntual cuando el key lo trae; `null` = todo el proyecto. */
  component: string | null;
  onChangeComponent: (component: string | null) => void;
}

/** Cuerpo del drawer `logs:` de `/infraestructura`. Mira **sandbox**: la
 *  pregunta que responde es "qué está logueando lo que corre ahora".
 *
 *  No rendea chrome propio — el `InfraDetailDrawer` ya trae header y X. */
export function InfraLogsDrawerBody({
  slug, component, onChangeComponent,
}: InfraLogsDrawerBodyProps) {
  const navigate = useNavigate();

  const [filters, setFilters] = useState<LogsFiltersState>({
    ...EMPTY_LOGS_FILTERS,
    env: "sandbox",
  });
  const [view, setView] = useState<LogsViewState>({
    ...DEFAULT_LOGS_VIEW,
    preset: "15m",
    live: true,
  });

  // Misma key que la página `/logs` — TanStack dedupea el catálogo.
  const sourcesQuery = useQuery({
    queryKey: ["getListarFuentesLogs", "sandbox"],
    queryFn: () => getListarFuentesLogs({ env: "sandbox" }),
    staleTime: 60_000,
  });

  /** El slug puede estar bajo cualquier kind (`be`, `fe`, `unknown`): el
   *  catálogo lo deriva cruzando contra service/frontend_project y no es
   *  asunto del drawer adivinarlo. */
  const node = useMemo<LogSourceTreeSlug | null>(() => {
    const byKind = sourcesQuery.data?.tree?.sandbox;
    if (!byKind) return null;
    for (const kind of Object.keys(byKind)) {
      const found = byKind[kind]?.[slug];
      if (found) return found;
    }
    return null;
  }, [sourcesQuery.data, slug]);

  const selection = useMemo<string[]>(() => {
    if (!node) return [];
    if (!component) return [node.log_key_pattern];
    const comp = node.components.find((c) => c.component === component);
    return comp ? [comp.log_key] : [node.log_key_pattern];
  }, [node, component]);

  const panes = useMemo<LogsPaneState[]>(
    () => [{ id: 1, selection, filters }],
    [selection, filters],
  );

  /** Abre `/logs` reproduciendo exactamente lo que se está mirando en el
   *  drawer, como UN terminal. El estado de la página está partido en
   *  global + terminales, así que el drawer lo arma explícito en vez de
   *  serializar su `LogsFiltersState` plano. */
  const handleOpenFull = () => {
    const sp = logsStateToUrl({
      global: { env: filters.env, since: filters.since, until: filters.until },
      panes: [
        {
          sources: selection,
          levels: filters.levels,
          logger: filters.logger,
          q: filters.q,
          regex: filters.regex,
        },
      ],
      view: { ...DEFAULT_LOGS_VIEW, preset: view.preset, live: view.live },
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
          en sandbox. El catálogo se llena solo desde la ingesta: un proyecto
          recién deployado aparece cuando alguien le pegue.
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
          onPatchPaneFilters={(_paneId, p) =>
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
