import { Card, CardBody, CardHeader } from "@heroui/card";
import { Chip } from "@heroui/chip";
import { Spinner } from "@heroui/spinner";
import { useQuery } from "@tanstack/react-query";
import { mcp } from "../../../api/managementClient";
import type { LlmUsageGlobal, SprintLite } from "../../../api/types";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import { WorkloadCard } from "../../Devs/components/cards/WorkloadCard";
import { formatUsd } from "../utils/formatDuration";
import { chartColors, spendPctColor } from "../utils/chartColors";
import { MiniDonut } from "./charts/MiniDonut";
import { ProgressBar } from "./charts/ProgressBar";
import { ProgressRing } from "./charts/ProgressRing";
import { StatCard } from "./StatCard";

/** Vista landing del panel Metrics: workspace personal (assignments,
 *  sprints, teams, services), workload propio y, si el caller es
 *  admin/can_manage, el gasto global del gateway LLM. Para drill-downs
 *  específicos (por dev / por team / detalle LLM) están las otras tabs. */
export function GeneralMetricsView() {
  const { me, workspace: ws, has } = useWorkspace();

  const canSeeGlobalLlm = has("manage_devs") || has("manage_teams");
  const { data: llm } = useQuery({
    queryKey: ["getLlmUsageGlobal"],
    queryFn: async () => (
      await mcp.get<LlmUsageGlobal>("/api/management/llm/usage")
    ).data,
    enabled: canSeeGlobalLlm,
  });

  const teamsCount = (ws.teams ?? []).length;
  const activeSprints = (ws.active_sprints ?? []).filter(Boolean);
  const servicesCount = (ws.services ?? []).length;
  const capsBuckets = Object.keys(ws.effective_capabilities ?? {}).length;
  const llmRows = (llm?.by_dev ?? []).filter(Boolean);

  const soonestSprint = pickSoonestByEnd(activeSprints);
  const soonestProgress = soonestSprint
    ? sprintProgress(soonestSprint, Date.now())
    : null;

  const capsSum = llmRows.reduce(
    (acc, r) => acc + (r?.max_budget ?? 0),
    0,
  );
  const spendTotal = llm?.total_spend ?? 0;
  const spendPct = capsSum > 0 ? (spendTotal / capsSum) * 100 : null;
  const withKey = llmRows.filter((r) => r.has_key).length;
  const withoutKey = llmRows.length - withKey;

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
                description={
                  soonestSprint
                    ? `Próximo a cerrar: ${soonestSprint.slug}`
                    : "Sprints donde soy miembro y están en curso."
                }
                chart={
                  soonestSprint && soonestProgress != null ? (
                    <div className="flex items-center gap-3">
                      <ProgressRing
                        progress={soonestProgress}
                        color={
                          soonestProgress > 0.95 ? chartColors.danger
                          : soonestProgress > 0.8 ? chartColors.warning
                          : chartColors.primary
                        }
                        centerText={`${Math.round(soonestProgress * 100)}%`}
                        ariaLabel="Progreso del sprint próximo a cerrar"
                      />
                      <span className="text-xs text-default-500">
                        transcurrido
                      </span>
                    </div>
                  ) : undefined
                }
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
      <WorkloadCard devId={me.id} />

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
                    value={formatUsd(spendTotal)}
                    description={
                      capsSum > 0
                        ? `De ${formatUsd(capsSum)} en caps declarados.`
                        : "Suma de spend de todas las virtual-keys (LiteLLM)."
                    }
                    chart={
                      capsSum > 0 ? (
                        <ProgressBar
                          value={spendTotal}
                          max={capsSum}
                          color={spendPctColor(spendPct)}
                          hint={
                            spendPct != null
                              ? `${spendPct.toFixed(0)}% del budget`
                              : undefined
                          }
                          ariaLabel="Gasto LLM total vs suma de caps"
                        />
                      ) : undefined
                    }
                  />
                </div>
                <div className="col-span-4 md:col-span-4 xl:col-span-6">
                  <StatCard
                    label="Devs con key"
                    value={withKey}
                    description={`De ${llmRows.length} dev(s).`}
                    chart={
                      llmRows.length > 0 ? (
                        <div className="flex items-center gap-3">
                          <MiniDonut
                            size={56}
                            slices={[
                              {
                                key: "con",
                                label: "Con key",
                                value: withKey,
                                color: chartColors.primary,
                              },
                              {
                                key: "sin",
                                label: "Sin key",
                                value: withoutKey,
                                color: chartColors.subtle,
                              },
                            ]}
                            ariaLabel="Proporción de devs con virtual-key"
                          />
                          <div className="text-xs text-default-500 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block w-2 h-2 rounded-full"
                                style={{
                                  backgroundColor: chartColors.primary,
                                }}
                              />
                              <span>Con key ({withKey})</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block w-2 h-2 rounded-full"
                                style={{
                                  backgroundColor: chartColors.subtle,
                                }}
                              />
                              <span>Sin key ({withoutKey})</span>
                            </div>
                          </div>
                        </div>
                      ) : undefined
                    }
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
            {activeSprints.slice(0, 5).map((s) => {
              const pct = sprintProgress(s, Date.now());
              const daysLeft = daysUntil(s.ends_at, Date.now());
              const color =
                pct != null && pct > 0.95 ? chartColors.danger
                : pct != null && pct > 0.8 ? chartColors.warning
                : chartColors.primary;
              return (
                <div
                  key={s.id}
                  className="border border-default-200 rounded-md p-3 space-y-2"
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
                  <p className="text-xs text-default-600">
                    Scope: <code className="text-xs">
                      {s.scope_type}:{s.scope_id}
                    </code>
                    {" · "}
                    Owner team: <code className="text-xs">
                      {s.owner_team_role_slug}
                    </code>
                  </p>
                  {pct != null && (
                    <ProgressBar
                      value={Math.round(pct * 100)}
                      max={100}
                      color={color}
                      hint={
                        daysLeft != null
                          ? daysLeft > 0
                            ? `${Math.round(pct * 100)}% · faltan ${daysLeft} día(s)`
                            : `${Math.round(pct * 100)}% · vence hoy`
                          : `${Math.round(pct * 100)}%`
                      }
                      ariaLabel={`Progreso del sprint ${s.slug}`}
                      showRatio={false}
                    />
                  )}
                </div>
              );
            })}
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

function pickSoonestByEnd(sprints: SprintLite[]): SprintLite | null {
  let best: SprintLite | null = null;
  for (const s of sprints) {
    if (!s) continue;
    if (!best || s.ends_at < best.ends_at) best = s;
  }
  return best;
}

function sprintProgress(s: SprintLite, now: number): number | null {
  const start = Date.parse(s.starts_at);
  const end = Date.parse(s.ends_at);
  if (!isFinite(start) || !isFinite(end) || end <= start) return null;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

function daysUntil(iso: string, now: number): number | null {
  const t = Date.parse(iso);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - now) / (1000 * 60 * 60 * 24)));
}
