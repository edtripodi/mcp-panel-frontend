import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type {
  LlmUsageGlobal, MeResponse, WorkspaceResponse,
} from "../../../api/types";
import { ApiErrorMessage } from "../../../components/ApiErrorMessage";
import { WorkloadCard } from "../../Devs/components/cards/WorkloadCard";
import { formatUsd } from "../utils/formatDuration";
import { StatCard } from "./StatCard";

/** Vista landing del panel Metrics: workspace personal (assignments,
 *  sprints, teams, services), workload propio y, si el caller es
 *  admin/can_manage, el gasto global del gateway LLM. Para drill-downs
 *  específicos (por dev / por team / detalle LLM) están las otras tabs. */
export function GeneralMetricsView() {
  const { data: me } = useQuery({
    queryKey: ["getWhoami"],
    queryFn: async () => (
      await mcp.get<MeResponse>("/api/management/me")
    ).data,
    staleTime: 60_000,
  });

  const {
    data: ws, isLoading: wsLoading, error: wsError,
  } = useQuery({
    queryKey: ["getMeWorkspace"],
    queryFn: async () => (
      await mcp.get<WorkspaceResponse>("/api/management/me/workspace")
    ).data,
    // El back marca ttl_seconds=300; cacheamos acorde.
    staleTime: 5 * 60 * 1000,
  });

  const canSeeGlobalLlm = Boolean(me?.is_admin || me?.can_manage);
  const { data: llm } = useQuery({
    queryKey: ["getLlmUsageGlobal"],
    queryFn: async () => (
      await mcp.get<LlmUsageGlobal>("/api/management/llm/usage")
    ).data,
    enabled: canSeeGlobalLlm,
  });

  if (wsLoading) return <Spinner size="sm" label="Cargando workspace…" />;
  if (wsError) return <ApiErrorMessage error={wsError} />;
  if (!ws) {
    return (
      <p className="text-default-500 text-sm">
        No se pudo armar el workspace.
      </p>
    );
  }

  const teamsCount = (ws.teams ?? []).length;
  const activeSprints = (ws.active_sprints ?? []).filter(Boolean);
  const servicesCount = (ws.services ?? []).length;
  const capsBuckets = Object.keys(ws.effective_capabilities ?? {}).length;
  const llmRows = (llm?.by_dev ?? []).filter(Boolean);

  return (
    <div className="space-y-4">
      {/* Workspace personal del caller */}
      <Card shadow="sm">
        <CardHeader className="text-sm font-semibold text-foreground">
          Mi workspace
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Assignments"
                value={ws.assignments?.plans_count ?? 0}
                description="Plans abiertos asignados a mí."
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Sprints activos"
                value={activeSprints.length}
                description="Sprints donde soy miembro y están en curso."
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Teams"
                value={teamsCount}
                description="Memberships totales."
              />
            </div>
            <div className="col-span-4 md:col-span-4 xl:col-span-3">
              <StatCard
                label="Services accesibles"
                value={servicesCount}
                description="Backends que puedo leer del catálogo."
              />
            </div>
            <div className="col-span-4 md:col-span-8 xl:col-span-12">
              <StatCard
                label="Scopes con capabilities"
                value={capsBuckets}
                description="Cantidad de (scope_type, scope_id) con caps resueltas."
              />
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Workload propio (mismo card que en Devs) */}
      {me?.dev?.id ? (
        <WorkloadCard devId={me.dev.id} />
      ) : null}

      {/* LLM global — gating por admin/can_manage para evitar 403 ruidoso */}
      {canSeeGlobalLlm && (
        <Card shadow="sm">
          <CardHeader className="text-sm font-semibold text-foreground">
            Gasto LLM global
          </CardHeader>
          <CardBody>
            {!llm ? (
              <Spinner size="sm" label="Cargando uso LLM…" />
            ) : (
              <div className="grid grid-cols-4 md:grid-cols-8 xl:grid-cols-12 gap-4">
                <div className="col-span-4 md:col-span-4 xl:col-span-6">
                  <StatCard
                    label="Gasto total"
                    value={formatUsd(llm.total_spend)}
                    description="Suma de spend de todas las virtual-keys (LiteLLM)."
                  />
                </div>
                <div className="col-span-4 md:col-span-4 xl:col-span-6">
                  <StatCard
                    label="Devs con key"
                    value={llmRows.filter((r) => r.has_key).length}
                    description={`De ${llmRows.length} dev(s).`}
                  />
                </div>
              </div>
            )}
            <p className="text-xs text-default-400 italic mt-2">
              Drill-down completo en la tab "LLM usage".
            </p>
          </CardBody>
        </Card>
      )}

      {/* Lista corta de sprints activos del caller */}
      {activeSprints.length > 0 && (
        <Card shadow="sm">
          <CardHeader className="text-sm font-semibold text-foreground">
            Mis sprints activos
          </CardHeader>
          <CardBody className="space-y-2">
            {activeSprints.slice(0, 5).map((s) => (
              <div
                key={s.id}
                className="border border-default-200 rounded-md p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {s.title ?? "Sprint sin título"}
                  </span>
                  <code className="text-xs text-default-500">{s.slug}</code>
                  <Chip size="sm" variant="flat" color="success">
                    {s.status}
                  </Chip>
                </div>
                <p className="text-xs text-default-600 mt-1">
                  Scope: <code className="text-xs">
                    {s.scope_type}:{s.scope_id}
                  </code>
                  {" · "}
                  Owner team: <code className="text-xs">
                    {s.owner_team_role_slug}
                  </code>
                </p>
              </div>
            ))}
            {activeSprints.length > 5 && (
              <p className="text-xs text-default-400 italic">
                Mostrando 5 de {activeSprints.length}.
              </p>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
